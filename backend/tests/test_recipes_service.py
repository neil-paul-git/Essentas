"""Recipe service with a fake LLM: no network, no paid calls."""

from datetime import date, timedelta
from uuid import uuid4

import pytest
from sqlalchemy.pool import QueuePool
from sqlmodel import Session, SQLModel, create_engine

from app.models.dietary_profile import Allergen, DietaryProfile, DietaryRestriction
from app.models.item import Category, Item, Location
from app.models.product import Product
from app.providers.llm import LLMOutputError, LLMResult, LLMUnavailableError, LLMUsage
from app.schemas.recipe import (
    LLMMissingIngredient,
    LLMRecipe,
    LLMRecipeList,
    RecipeMode,
    RecipeRequest,
)
from app.services.errors import InvalidInputError, LimitReachedError, ServiceUnavailableError
from app.services.recipe_limits import RecipeLimits
from app.services.recipes import MAX_PROMPT_ITEMS, suggest_recipes
from app.services.units import UnitSystem

TODAY = date(2026, 12, 20)
LIMITS = RecipeLimits(per_user=100, overall=100)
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
        uses=[{"ref": ref, "amount": 0.5, "unit": "", "item_amount": 0.5} for ref in refs],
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


def _suggest(session, llm, mode=RecipeMode.COOK_NOW, servings=2, units=UnitSystem.US):
    req = RecipeRequest(mode=mode, servings=servings, today=TODAY, units=units)
    return suggest_recipes(session, llm, USER, LIMITS, req)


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


def _use(amount: float, unit: str, item_amount: float) -> LLMRecipe:
    recipe = _recipe("i1")
    recipe.uses[0].amount, recipe.uses[0].unit = amount, unit
    recipe.uses[0].item_amount = item_amount
    return recipe


def test_units_convert_exactly_and_ignore_the_models_estimate(session: Session):
    # The bug that started this: grams for an item kept in pounds.
    _add(session, "ground beef", quantity=2, unit="Lb")
    use = _suggest(session, FakeLLM(_use(453.59237, "g", 999))).recipes[0].uses[0]
    assert use.amount_per_serving == pytest.approx(1.0)
    assert (use.approximate, use.capped) == (False, False)
    assert (use.recipe_amount, use.recipe_unit) == (453.59237, "g")


def test_weight_vs_volume_uses_the_models_estimate(session: Session):
    _add(session, "butter", quantity=250, unit="g")
    use = _suggest(session, FakeLLM(_use(0.25, "cup", 56))).recipes[0].uses[0]
    assert use.amount_per_serving == 56
    assert use.approximate is True


def test_amounts_are_capped_at_the_quantity_on_hand(session: Session):
    _add(session, "ground beef", quantity=1, unit="lb")
    use = _suggest(session, FakeLLM(_use(900, "g", 2)), servings=2).recipes[0].uses[0]
    assert use.amount_per_serving == pytest.approx(0.5)  # all of it, over 2 servings
    assert use.capped is True


def test_rounding_just_over_the_quantity_is_not_capped(session: Session):
    _add(session, "ground beef", quantity=1, unit="lb")
    use = _suggest(session, FakeLLM(_use(0.34, "lb", 0.34)), servings=3).recipes[0].uses[0]
    assert (use.amount_per_serving, use.capped) == (0.34, False)


@pytest.mark.parametrize(
    ("units", "litres"), [(UnitSystem.US, 0.2365882), (UnitSystem.METRIC, 0.25)]
)
def test_measurement_system_sets_the_cup_and_the_prompt(session: Session, units, litres):
    _add(session, "milk", quantity=2, unit="L")
    llm = FakeLLM(_use(1, "cup", 0.25))
    use = _suggest(session, llm, units=units).recipes[0].uses[0]
    assert use.amount_per_serving == pytest.approx(litres)
    assert f"Measurements: {'US' if units is UnitSystem.US else 'metric'}" in llm.prompts[0]


def test_no_database_connection_is_held_during_the_llm_call(tmp_path):
    """The LLM can take a minute. If waiting requests each held a connection, 15 of them
    would block every other route."""
    engine = create_engine(f"sqlite:///{(tmp_path / 'pool.db').as_posix()}", poolclass=QueuePool)
    SQLModel.metadata.create_all(engine)
    in_use = []

    class SlowLLM(FakeLLM):
        def generate(self, **kwargs):
            in_use.append(engine.pool.checkedout())
            return super().generate(**kwargs)

    try:
        with Session(engine) as session:
            session.add(Product(barcode="123", found=True, source="test", name="Eggs"))
            _add(session, "eggs", barcode="123")
            result = _suggest(session, SlowLLM(_recipe("i1")))
        assert in_use == [0]
        assert result.recipes[0].uses[0].name == "eggs"  # items are still readable afterwards
    finally:
        engine.dispose()  # release the file so Windows can delete tmp_path


# --- Recipes that break the user's diet ---------------------------------------------------


class ScriptedLLM(FakeLLM):
    """Gives a different answer to each call: a list of recipes, or an error to raise."""

    def __init__(self, *answers: list[LLMRecipe] | Exception) -> None:
        super().__init__()
        self.answers = list(answers)

    def generate(self, **kwargs):
        answer = self.answers.pop(0)
        self.recipes, self.error = ([], answer) if isinstance(answer, Exception) else (answer, None)
        return super().generate(**kwargs)


def _written(title: str, *, missing: str | None = None, **fields) -> LLMRecipe:
    recipe = _recipe("i1", title=title).model_copy(update=fields)
    if missing:
        recipe.missing = [LLMMissingIngredient(name=missing, amount="1")]
    return recipe


def _allergic(session: Session, *allergens: Allergen, user=USER) -> None:
    session.add(DietaryProfile(user_id=user, allergens=list(allergens)))
    session.commit()


@pytest.mark.parametrize(
    ("mode", "bad"),
    [
        (RecipeMode.COOK_NOW, _written("Staple", staples=["butter"])),
        (RecipeMode.COOK_NOW, _written("Step", steps=["Fry.", "Top with grated cheese."])),
        (RecipeMode.COOK_NOW, _written("Creamy parmesan spinach")),
        (RecipeMode.NEED_SOME, _written("Missing", missing="Greek yogurt")),
    ],
)
def test_a_conflicting_recipe_is_replaced(session: Session, mode, bad):
    _allergic(session, Allergen.MILK)
    _add(session, "spinach")
    extra = None if mode is RecipeMode.COOK_NOW else "lemon"
    good = [_written("Good 1", missing=extra), _written("Good 2", missing=extra)]
    llm = ScriptedLLM([bad, *good], [_written("New", missing=extra)])

    result = _suggest(session, llm, mode=mode)

    assert [r.title for r in result.recipes] == ["Good 1", "Good 2", "New"]
    assert result.left_out == 0
    assert "Recipes: 1" in llm.prompts[1]
    assert "Already suggested, so make something else: Good 1; Good 2" in llm.prompts[1]


def test_there_is_only_one_follow_up_and_its_answer_is_checked_too(session: Session):
    _allergic(session, Allergen.MILK)
    _add(session, "spinach")
    bad = _written("Bad", staples=["butter"])
    llm = ScriptedLLM([bad, bad, bad], [bad, _written("Good"), bad])

    result = _suggest(session, llm)

    assert [r.title for r in result.recipes] == ["Good"]
    assert result.left_out == 2
    assert len(llm.prompts) == 2


def test_a_failed_follow_up_keeps_the_first_recipes(session: Session):
    _allergic(session, Allergen.MILK)
    _add(session, "spinach")
    llm = ScriptedLLM(
        [_written("Good"), _written("Bad", staples=["butter"])], LLMUnavailableError("down")
    )
    result = _suggest(session, llm)
    assert ([r.title for r in result.recipes], result.left_out) == (["Good"], 1)


def test_no_follow_up_when_nothing_conflicts(session: Session):
    _add(session, "spinach")  # no profile: butter is fine
    llm = ScriptedLLM([_written("Buttery", staples=["butter"]), _recipe("i9")])
    result = _suggest(session, llm)
    assert ([r.title for r in result.recipes], result.left_out) == (["Buttery"], 0)


def test_no_follow_up_after_a_slow_first_call(session: Session, monkeypatch):
    monkeypatch.setattr("app.services.recipes.FOLLOW_UP_WITHIN_SECONDS", 0)
    _allergic(session, Allergen.MILK)
    _add(session, "spinach")
    result = _suggest(session, ScriptedLLM([_written("Bad", staples=["butter"])]))
    assert (result.recipes, result.left_out) == ([], 1)


def test_the_follow_up_counts_towards_the_overall_limit_only(session: Session):
    _allergic(session, Allergen.MILK)
    _add(session, "spinach")
    bad = [_written("Bad", staples=["butter"])]
    req = RecipeRequest(mode=RecipeMode.COOK_NOW, today=TODAY)
    llm = ScriptedLLM(bad, bad, bad)
    limits = RecipeLimits(per_user=2, overall=3)

    suggest_recipes(session, llm, USER, limits, req)  # two calls
    # The user has one suggestion left, but the overall limit only one call: no follow-up.
    result = suggest_recipes(session, llm, USER, limits, req)

    assert result.left_out == 1
    assert len(llm.prompts) == 3
    with pytest.raises(LimitReachedError):
        suggest_recipes(session, llm, USER, limits, req)


def test_a_harmless_ingredient_explains_the_steps(session: Session):
    _allergic(session, Allergen.MILK)
    _add(session, "oat milk")
    llm = ScriptedLLM([_written("Porridge", steps=["Warm the milk.", "Stir."])])
    assert [r.title for r in _suggest(session, llm).recipes] == ["Porridge"]


def test_hand_typed_allergen_stays_out_of_the_prompt(session: Session):
    _allergic(session, Allergen.PEANUTS)
    _add(session, "Peanut butter")
    _add(session, "bananas")
    llm = FakeLLM()
    _suggest(session, llm)
    assert "Peanut butter" not in llm.prompts[0]


def test_another_users_profile_changes_nothing(session: Session):
    _allergic(session, Allergen.MILK, user=uuid4())
    _add(session, "milk")
    llm = ScriptedLLM([_written("Buttery", staples=["butter"])])
    assert [r.title for r in _suggest(session, llm).recipes] == ["Buttery"]
    assert "Strict diet" not in llm.prompts[0]


def test_diet_details_stay_out_of_the_logs(session: Session, caplog):
    _allergic(session, Allergen.MILK)
    _add(session, "spinach")
    with caplog.at_level("INFO"):
        _suggest(session, ScriptedLLM([_written("Bad", staples=["butter"])], []))
    assert "1 against the diet" in caplog.text
    assert "butter" not in caplog.text and "milk" not in caplog.text
