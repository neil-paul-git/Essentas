"""Recipe service with a fake LLM: no network, no paid calls."""

from datetime import date, timedelta
from uuid import uuid4

import pytest
from sqlmodel import Session

from app.models.dietary_profile import Allergen, DietaryProfile, DietaryRestriction
from app.models.item import Category, Item, Location
from app.models.product import Product
from app.providers.llm import LLMOutputError, LLMResult, LLMUnavailableError, LLMUsage
from app.schemas.recipe import LLMRecipe, LLMRecipeList, RecipeMode, RecipeRequest
from app.services.errors import InvalidInputError, ServiceUnavailableError
from app.services.recipes import MAX_PROMPT_ITEMS, suggest_recipes

TODAY = date(2026, 12, 20)
USER = uuid4()


class FakeLLM:
    def __init__(self, *recipes: LLMRecipe, error: Exception | None = None) -> None:
        self.recipes = list(recipes)
        self.error = error
        self.prompts: list[str] = []

    def generate(self, *, system, prompt, output_type, max_tokens):
        self.prompts.append(prompt)
        if self.error:
            raise self.error
        return LLMResult(LLMRecipeList(recipes=self.recipes), LLMUsage(100, 50), "fake")


def _recipe(*refs: str, missing: int = 0, title: str = "Omelette") -> LLMRecipe:
    return LLMRecipe(
        title=title,
        description="Quick and easy.",
        minutes=15,
        uses=[{"ref": ref, "amount_per_serving": 1.5} for ref in refs],
        staples=["salt"],
        missing=[{"name": f"herb {n}", "amount": "1 bunch"} for n in range(missing)],
        steps=["Whisk.", "Cook."],
    )


def _add(session: Session, name: str, days: int | None = 5, **fields) -> Item:
    expires_on = TODAY + timedelta(days=days) if days is not None else None
    values = {"location": Location.FRIDGE, "quantity": 2, "expires_on": expires_on} | fields
    item = Item(user_id=USER, name=name, **values)
    session.add(item)
    session.commit()
    return item


def _suggest(session, llm, mode=RecipeMode.COOK_NOW, servings=2):
    req = RecipeRequest(mode=mode, servings=servings, today=TODAY)
    return suggest_recipes(session, llm, USER, req)


def test_empty_inventory_skips_the_llm(session: Session):
    _add(session, "old milk", days=-1)  # expired: doesn't count
    llm = FakeLLM()
    with pytest.raises(InvalidInputError):
        _suggest(session, llm)
    assert llm.prompts == []


def test_expired_items_are_left_out_and_the_rest_sorted_by_expiry(session: Session):
    _add(session, "eggs", days=10)
    _add(session, "old milk", days=-1)
    # Estimate range that started yesterday but runs to tomorrow: still usable.
    _add(session, "chicken", days=-1, expiry_estimated=True, expires_on_latest=TODAY + timedelta(1))
    _add(session, "rice", days=None)
    llm = FakeLLM()
    _suggest(session, llm)
    prompt = llm.prompts[0]
    assert "old milk" not in prompt
    assert prompt.index("i1 | chicken | 2 | use today") < prompt.index("i2 | eggs")
    assert "i3 | rice | 2 | no date" in prompt


def test_diet_blocked_items_are_left_out_and_unknown_ones_tagged(session: Session):
    session.add(DietaryProfile(user_id=USER, restrictions=[DietaryRestriction.VEGAN]))
    _add(session, "bacon", category=Category.MEAT_POULTRY)
    _add(session, "spinach", category=Category.VEGETABLES)
    _add(session, "stock cube")
    llm = FakeLLM()
    _suggest(session, llm)
    assert "bacon" not in llm.prompts[0]
    assert "| spinach | 2 | 5 days left\n" in llm.prompts[0]
    assert "| stock cube | 2 | 5 days left | vegan?" in llm.prompts[0]


def test_prompt_is_capped_to_the_soonest_items(session: Session):
    for n in range(MAX_PROMPT_ITEMS + 1):
        _add(session, f"food {n}", days=n)
    llm = FakeLLM()
    _suggest(session, llm)
    assert f"i{MAX_PROMPT_ITEMS} | food {MAX_PROMPT_ITEMS - 1} |" in llm.prompts[0]
    assert f"food {MAX_PROMPT_ITEMS} |" not in llm.prompts[0]


def test_refs_map_back_to_items(session: Session):
    eggs = _add(session, "eggs", days=3, unit=None)
    flour = _add(session, "spelt flour", days=30, unit="g")
    result = _suggest(session, FakeLLM(_recipe("i2", "i1")), servings=4)
    recipe = result.recipes[0]
    assert recipe.servings == 4
    assert [(u.item_id, u.unit) for u in recipe.uses] == [(flour.id, "g"), (eggs.id, None)]
    assert recipe.uses[1].expires_on == TODAY + timedelta(3)


def test_may_contain_is_attached(session: Session):
    session.add(DietaryProfile(user_id=USER, allergens=[Allergen.NUTS]))
    session.add(
        Product(barcode="123", found=True, source="test", allergens=["en:milk"], traces=["en:nuts"])
    )
    _add(session, "butter", barcode="123")
    result = _suggest(session, FakeLLM(_recipe("i1")))
    assert result.recipes[0].uses[0].may_contain == [Allergen.NUTS]


@pytest.mark.parametrize(
    ("mode", "recipe"),
    [
        (RecipeMode.COOK_NOW, _recipe("i9")),  # made-up ref
        (RecipeMode.COOK_NOW, _recipe("i1", "i1")),  # same item twice
        (RecipeMode.COOK_NOW, _recipe()),  # uses nothing from the kitchen
        (RecipeMode.COOK_NOW, _recipe("i1", missing=1)),
        (RecipeMode.NEED_SOME, _recipe("i1", missing=0)),
        (RecipeMode.NEED_SOME, _recipe("i1", missing=4)),
    ],
)
def test_recipes_breaking_the_rules_are_dropped(session: Session, mode, recipe):
    _add(session, "eggs")
    good = _recipe("i1", missing=0 if mode is RecipeMode.COOK_NOW else 2, title="Good")
    result = _suggest(session, FakeLLM(recipe, good), mode=mode)
    assert [r.title for r in result.recipes] == ["Good"]


def test_at_most_three_recipes(session: Session):
    _add(session, "eggs")
    result = _suggest(session, FakeLLM(*(_recipe("i1", title=str(n)) for n in range(5))))
    assert [r.title for r in result.recipes] == ["0", "1", "2"]


@pytest.mark.parametrize("error", [LLMUnavailableError("down"), LLMOutputError("bad json")])
def test_llm_errors_become_service_unavailable(session: Session, error):
    _add(session, "eggs")
    with pytest.raises(ServiceUnavailableError):
        _suggest(session, FakeLLM(error=error))
