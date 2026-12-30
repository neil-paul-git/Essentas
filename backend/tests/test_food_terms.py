"""The word lists. Pure functions: no DB, no HTTP."""

from uuid import uuid4

import pytest

from app.models.dietary_profile import Allergen, DietaryProfile, DietaryRestriction
from app.services.food_terms import (
    ALLERGEN_GROUPS,
    RESTRICTION_GROUPS,
    groups_for,
    recipe_conflicts,
    scan,
)

A = Allergen
R = DietaryRestriction


def _conflicts(text: str, rule: Allergen | DietaryRestriction, prose: bool = False) -> set[str]:
    groups = ALLERGEN_GROUPS[rule] if isinstance(rule, Allergen) else RESTRICTION_GROUPS[rule]
    return set(scan(text, groups, prose=prose).conflicts)


def test_every_option_has_a_list() -> None:
    assert set(ALLERGEN_GROUPS) == set(Allergen)
    assert set(RESTRICTION_GROUPS) == set(DietaryRestriction)
    assert all(ALLERGEN_GROUPS.values())


@pytest.mark.parametrize(
    ("allergen", "food"),
    [
        (A.GLUTEN, "Soy sauce"),
        (A.CRUSTACEANS, "king prawns"),
        (A.EGGS, "2 Eggs"),
        (A.FISH, "Anchovies"),
        (A.PEANUTS, "peanut butter"),
        (A.SOYBEANS, "firm tofu"),
        (A.MILK, "Crème fraîche"),
        (A.NUTS, "flaked almonds"),
        (A.CELERY, "celery sticks"),
        (A.MUSTARD, "Dijon"),
        (A.SESAME_SEEDS, "Tahini"),
        (A.SULPHITES, "dry white wine"),
        (A.LUPIN, "lupin flour"),
        (A.MOLLUSCS, "mussels"),
    ],
)
def test_each_allergen_is_found(allergen, food) -> None:
    assert _conflicts(food, allergen)


@pytest.mark.parametrize(
    ("rule", "food"),
    [
        (R.VEGETARIAN, "chicken stock"),
        (R.VEGETARIAN, "gelatine"),
        (R.VEGAN, "honey"),
        (R.VEGAN, "goat cheese"),
        (R.GLUTEN_FREE, "couscous"),
        (R.GLUTEN_FREE, "chocolate chip cookies"),
        (R.DAIRY_FREE, "half-and-half"),
        (R.HALAL, "smoked ham"),
        (R.HALAL, "red wine"),
        (R.HALAL, "chicken bacon ranch"),
        (R.KOSHER, "shrimp"),
        (R.KOSHER, "bacon"),
        # a qualifier covers its own food, not the rest of the sentence
        (R.DAIRY_FREE, "vegan sausage with butter"),
        (R.DAIRY_FREE, "vegan bread, butter"),
        (R.DAIRY_FREE, "no sugar, just cream"),
        (R.DAIRY_FREE, "lactose-free milk"),  # still milk protein
    ],
)
def test_conflicts_are_found(rule, food) -> None:
    assert _conflicts(food, rule)


@pytest.mark.parametrize(
    ("rule", "food"),
    [
        (R.DAIRY_FREE, "coconut milk"),
        (R.DAIRY_FREE, "Peanut Butter"),
        (R.DAIRY_FREE, "butternut squash"),
        (R.DAIRY_FREE, "butter beans"),
        (R.DAIRY_FREE, "dairy-free cream cheese"),
        (R.DAIRY_FREE, "vegan butter"),
        (R.DAIRY_FREE, "without butter"),
        (R.GLUTEN_FREE, "gluten-free all-purpose flour"),
        (R.GLUTEN_FREE, "rice noodles"),
        (R.GLUTEN_FREE, "corn tortillas"),
        (R.VEGETARIAN, "kidney beans"),
        (R.VEGETARIAN, "goat cheese"),
        (R.VEGETARIAN, "oyster mushrooms"),
        (R.VEGAN, "eggplant"),
        (R.VEGAN, "plant-based chicken"),
        (R.HALAL, "turkey bacon"),
        (R.HALAL, "white wine vinegar"),
        (A.NUTS, "nutmeg"),
        (A.NUTS, "doughnut"),
        (A.NUTS, "coconut"),
        (A.PEANUTS, "pine nuts"),
        (A.EGGS, "egg-free mayonnaise"),
        (R.CARNIVORE, "bread"),  # no list: categories only
    ],
)
def test_lookalikes_are_not_conflicts(rule, food) -> None:
    assert _conflicts(food, rule) == set()


def test_dish_names_count_as_ingredients_but_not_in_titles() -> None:
    assert _conflicts("pancakes", R.GLUTEN_FREE) == {"pancake"}
    assert _conflicts("Two-ingredient banana pancakes", R.GLUTEN_FREE, prose=True) == set()


def test_groups_for() -> None:
    def groups(restrictions=(), allergens=()):
        # Plain strings, as they come back from the JSON columns.
        return groups_for(
            DietaryProfile(
                user_id=uuid4(), restrictions=list(restrictions), allergens=list(allergens)
            )
        )

    assert groups_for(None) == groups() == ()
    assert len(groups(["dairy_free"], ["milk"])) == 1  # the same list isn't checked twice
    assert len(groups(["vegan"], ["sesame_seeds"])) == 8


@pytest.mark.parametrize(
    ("used", "ingredients", "prose", "expected"),
    [
        (["oat milk"], [], ["Add the milk."], set()),
        ([], ["vegan butter"], ["Melt the butter."], set()),
        # explains milk, not cheese
        (["oat milk"], [], ["Add the milk and cheese."], {"cheese"}),
        # judged by its vegan label already, so its name doesn't count here
        (["Cheddar slices"], [], ["Lay the cheddar on top."], set()),
        # a real conflict in the list explains nothing
        ([], ["butter"], ["Melt the butter."], {"butter"}),
        (["spinach"], ["salt"], ["Serve."], set()),
    ],
)
def test_recipe_conflicts(used, ingredients, prose, expected) -> None:
    assert recipe_conflicts(RESTRICTION_GROUPS[R.VEGAN], used, ingredients, prose) == expected
