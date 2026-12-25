"""Recipe suggestions from the user's inventory.

The LLM only writes recipes. Everything that must hold is decided here, in code: which
items it may see (not expired, not against the user's diet) and which of its recipes
are returned (real refs only, mode rules kept).
"""

import logging
from dataclasses import dataclass
from datetime import date
from uuid import UUID

from sqlmodel import Session

from app.models.dietary_profile import DietaryProfile
from app.models.item import Item
from app.providers.llm import LLMOutputError, LLMProvider, LLMUnavailableError
from app.repositories import dietary_profiles as profiles_repo
from app.repositories import items as items_repo
from app.schemas.item import ItemListParams, ItemSort
from app.schemas.recipe import (
    LLMIngredientUse,
    LLMRecipe,
    LLMRecipeList,
    MissingIngredient,
    RecipeItemUse,
    RecipeMode,
    RecipeRequest,
    RecipeSuggestion,
    RecipeSuggestions,
)
from app.services.dietary_rules import DietCheck, Verdict, check_item
from app.services.errors import InvalidInputError, ServiceUnavailableError
from app.services.recipe_limits import RecipeLimits, take_slot
from app.services.recipe_prompt import SYSTEM_PROMPT, PromptItem, build_prompt, item_ref
from app.services.units import convert

logger = logging.getLogger(__name__)

MAX_PROMPT_ITEMS = 40  # soonest-expiring first; bounds input tokens for big inventories
MAX_TOKENS = 1500  # 3 short recipes need about 1000
MAX_RECIPES = 3
MAX_MISSING = 3  # "Need 1-3 items" mode
# Slack before capping an amount at the quantity on hand: absorbs rounding such as
# 3 x 0.33 lb for a 1 lb pack.
CAP_TOLERANCE = 1.02


@dataclass(frozen=True)
class _Candidate:
    item: Item
    check: DietCheck


def suggest_recipes(
    session: Session, llm: LLMProvider, user_id: UUID, limits: RecipeLimits, req: RecipeRequest
) -> RecipeSuggestions:
    # EXPIRING sorts by the early end of the range, so the cap keeps the most urgent items.
    items = items_repo.list_for_user(session, user_id, ItemListParams(sort=ItemSort.EXPIRING))
    profile = profiles_repo.get(session, user_id)
    candidates = _usable(items, profile, req.today)[:MAX_PROMPT_ITEMS]
    if not candidates:
        # Checked before taking a slot, so an empty kitchen doesn't use up the user's limit.
        raise InvalidInputError("No food to cook with: add some items first")

    by_ref = {item_ref(i): c for i, c in enumerate(candidates)}
    prompt_items = [_prompt_item(c, req.today) for c in candidates]
    prompt = build_prompt(prompt_items, profile, req.mode, req.request, req.servings, req.units)

    # Taken before the call and never given back: a 503 counts too, so an app retrying
    # through an outage can't run up a bill. The commit inside also returns the database
    # connection to the pool. The LLM can take a minute, and 15 waiting requests holding
    # one each would block the whole API. Detaching the items first keeps them readable.
    session.expunge_all()
    take_slot(session, user_id, limits)
    try:
        result = llm.generate(
            system=SYSTEM_PROMPT, prompt=prompt, output_type=LLMRecipeList, max_tokens=MAX_TOKENS
        )
    except (LLMUnavailableError, LLMOutputError) as exc:
        logger.warning("Recipe suggestions failed: %s", exc)
        raise ServiceUnavailableError("Recipe suggestions are unavailable, try again") from exc

    recipes = [
        recipe
        for raw in result.output.recipes
        if (recipe := _to_suggestion(raw, by_ref, req)) is not None
    ]
    if len(recipes) < len(result.output.recipes):
        logger.info("Dropped %d invalid recipes", len(result.output.recipes) - len(recipes))
    return RecipeSuggestions(recipes=recipes[:MAX_RECIPES])


def _usable(items: list[Item], profile: DietaryProfile | None, today: date) -> list[_Candidate]:
    candidates = []
    for item in items:
        # Same rule as the app's "Expired" label: past the late end of the range.
        late = item.expires_on_latest or item.expires_on
        if late is not None and late < today:
            continue
        check = check_item(item, profile)
        if check.status is not Verdict.BLOCKED:
            candidates.append(_Candidate(item, check))
    return candidates


def _prompt_item(candidate: _Candidate, today: date) -> PromptItem:
    item = candidate.item
    return PromptItem(
        name=item.name,
        quantity=item.quantity,
        unit=item.unit,
        days_left=(item.expires_on - today).days if item.expires_on else None,
        unsure=candidate.check.reasons if candidate.check.status is Verdict.UNKNOWN else [],
    )


def _to_suggestion(
    raw: LLMRecipe, by_ref: dict[str, _Candidate], req: RecipeRequest
) -> RecipeSuggestion | None:
    """The recipe with refs mapped to real items, or None if it breaks a rule."""
    refs = [use.ref for use in raw.uses]
    if not refs or len(set(refs)) != len(refs) or any(ref not in by_ref for ref in refs):
        return None  # uses nothing from the kitchen, or a ref used twice or made up
    if req.mode is RecipeMode.COOK_NOW and raw.missing:
        return None
    if req.mode is RecipeMode.NEED_SOME and not 1 <= len(raw.missing) <= MAX_MISSING:
        return None

    uses = [_item_use(use, by_ref[use.ref], req) for use in raw.uses]
    return RecipeSuggestion(
        title=raw.title,
        description=raw.description,
        minutes=raw.minutes,
        servings=req.servings,
        uses=uses,
        staples=raw.staples,
        missing=[MissingIngredient(name=m.name, amount=m.amount) for m in raw.missing],
        steps=raw.steps,
    )


def _item_use(use: LLMIngredientUse, candidate: _Candidate, req: RecipeRequest) -> RecipeItemUse:
    """The use in the item's own unit, never more than is on hand.

    Units are converted in code when they can be (453 g -> 1 lb, exact). Only when they
    can't (cups of a food kept in grams, "2" of a "bag") is the model's own item_amount
    used, marked approximate. Either way the amount is capped at the quantity on hand: the
    model has been seen answering in grams for an item kept in pounds."""
    item = candidate.item
    exact = convert(use.amount, use.unit, item.unit, req.units)
    per_serving = exact if exact is not None else use.item_amount
    capped = per_serving * req.servings > item.quantity * CAP_TOLERANCE
    if capped:
        logger.info(
            "Capped %s: %g %s per serving x %d > %g on hand",
            use.ref,
            per_serving,
            item.unit or "",
            req.servings,
            item.quantity,
        )
        per_serving = item.quantity / req.servings
    return RecipeItemUse(
        item_id=item.id,
        name=item.name,
        amount_per_serving=per_serving,
        unit=item.unit,  # always the item's own unit, never the model's
        approximate=exact is None,
        capped=capped,
        recipe_amount=use.amount,
        recipe_unit=use.unit,
        expires_on=item.expires_on,
        expires_on_latest=item.expires_on_latest,
        expiry_estimated=item.expiry_estimated,
        may_contain=candidate.check.may_contain,
    )
