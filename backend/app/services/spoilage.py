"""Spoilage estimates from USDA FoodKeeper storage times. Rules only, no LLM.

Matching is keyword-based: normalise the item's name (and, if it has one, its product's
name and categories) into words, then find FoodKeeper keywords that appear in them.
"""

import json
import math
import re
from collections.abc import Iterable, Sequence
from dataclasses import dataclass
from datetime import date, timedelta
from functools import lru_cache
from importlib.resources import files
from typing import Any

from sqlmodel import Session

from app.models.item import Location
from app.repositories import products as products_repo

# Words that appear as FoodKeeper keywords but don't identify a food on their own.
_GENERIC_WORDS = frozenset(
    "whole fresh dried dry raw cooked canned frozen homemade commercial commercially "
    "opened unopened prepared plain flavored store bought package packaged mix mixes "
    "refrigerated leftover leftovers other such as etc and or with without of in "
    # packaging, preparation and meal words: FoodKeeper lists e.g. "jar" for chopped
    # garlic and "breakfast" for frozen entrees, which would hijack "Mystery jar"
    "jar bottle bottled can box bag bagged tub chopped sliced diced "
    "breakfast lunch dinner meal".split()
)
# A name with one of these is matched against canned foods only (see match_food).
_CANNED_WORDS = frozenset({"canned", "tinned"})
# "Canned goods, high acid", 12-18 months: for canned foods FoodKeeper doesn't list. Of its
# two general entries this is the shorter one (low acid is 2-5 years), so the cautious pick.
_CANNED_GOODS_ID = 373
_DAYS_PER_UNIT = {"hours": 1 / 24, "days": 1, "weeks": 7, "months": 30, "years": 365}


@dataclass(frozen=True)
class StorageInfo:
    """How long a food keeps in one location: a range, or a note such as "Not Recommended"."""

    min: float | None = None
    max: float | None = None
    unit: str | None = None
    note: str | None = None


@dataclass(frozen=True)
class Food:
    id: int
    name: str
    subtitle: str | None
    category: str | None
    keywords: tuple[tuple[str, ...], ...]  # each keyword phrase as normalised words
    name_words: frozenset[str]
    storage: dict[Location, StorageInfo | None]
    canned: bool  # its name or subtitle says canned, or in cans


@dataclass(frozen=True)
class SpoilageEstimate:
    food: Food
    location: Location
    storage: StorageInfo | None
    expires_on: date | None
    expires_on_latest: date | None
    matched_text: str
    # FoodKeeper category of the food itself, which isn't always food.category: canned
    # salmon keeps like "Canned goods" but is still seafood, which the diet rules rely on.
    # None if the name matched nothing and only the general canned entry was used.
    category: str | None


# --- Text normalisation -------------------------------------------------------------


def _singular(word: str) -> str:
    """Rough English singular. It only needs to be consistent: both the query and the
    keywords go through it, so "hummus" -> "hummu" still matches itself."""
    if len(word) <= 3:
        return word
    if word.endswith("ies"):
        return word[:-3] + "y"
    if word.endswith(("oes", "ches", "shes", "sses", "xes")):
        return word[:-2]
    if word.endswith("s") and not word.endswith("ss"):
        return word[:-1]
    return word


def words(text: str) -> tuple[str, ...]:
    """'Semi-skimmed MILKS, 1L' -> ('semi', 'skimmed', 'milk', '1l')"""
    return tuple(_singular(w) for w in re.findall(r"[a-z0-9]+", text.lower()))


def _contains(haystack: tuple[str, ...], phrase: tuple[str, ...]) -> bool:
    n = len(phrase)
    return any(haystack[i : i + n] == phrase for i in range(len(haystack) - n + 1))


# --- Loading the data ---------------------------------------------------------------


def _parse_food(raw: dict[str, Any]) -> Food:
    phrases = {words(k) for k in raw["keywords"]}
    meaningful = tuple(
        sorted(p for p in phrases if p and not (len(p) == 1 and p[0] in _GENERIC_WORDS))
    )
    storage = {
        Location(location): StorageInfo(**info) if info else None
        for location, info in raw["storage"].items()
    }
    return Food(
        id=raw["id"],
        name=raw["name"],
        subtitle=raw["subtitle"],
        category=raw["category"],
        keywords=meaningful,
        name_words=frozenset(words(raw["name"])) - _GENERIC_WORDS,
        storage=storage,
        canned=not {"canned", "can"}.isdisjoint(words(f"{raw['name']} {raw['subtitle'] or ''}")),
    )


@lru_cache
def load_foods() -> tuple[Food, ...]:
    """Parse app/data/foodkeeper.json once per process (~650 foods, a few ms)."""
    raw = json.loads((files("app") / "data" / "foodkeeper.json").read_text(encoding="utf-8"))
    return tuple(_parse_food(food) for food in raw["foods"])


@lru_cache
def _foods_by_id() -> dict[int, Food]:
    return {food.id: food for food in load_foods()}


def get_food(food_id: int) -> Food | None:
    return _foods_by_id().get(food_id)


# --- Matching and estimating --------------------------------------------------------


def _score(food: Food, query: tuple[str, ...], location: Location) -> tuple | None:
    matched = [p for p in food.keywords if _contains(query, p)]
    if not matched:
        return None
    return (
        max(len(p) for p in matched),  # longest phrase wins: "cream cheese" > "cheese"
        -len(food.name_words - set(query)),  # fewer unexplained words: Butter > Peanut butter
        food.storage.get(location) is not None,  # prefer foods we can actually estimate
        sum(len(p) for p in matched),
        -food.id,  # deterministic final tie-break
    )


def _best_match(query: tuple[str, ...], location: Location, foods: Iterable[Food]) -> Food | None:
    scored = [(s, f) for f in foods if (s := _score(f, query, location)) is not None]
    return max(scored, key=lambda pair: pair[0])[1] if scored else None


def match_food(
    texts: Iterable[str], location: Location, foods: Sequence[Food] | None = None
) -> tuple[Food, str] | None:
    """Best FoodKeeper food for the first text that matches anything, else None.
    Texts are tried in order of trust: the user's name first, then product data.

    A canned food in the pantry only matches canned foods, or else the general "Canned
    goods" entry: "canned peaches" would otherwise be fruit pies, gone in a day. Pantry
    only, because that's the one place FoodKeeper has times for canned goods, and a can in
    the fridge is probably open."""
    foods = load_foods() if foods is None else foods
    for text in texts:
        query = words(text)
        if location is Location.PANTRY and not _CANNED_WORDS.isdisjoint(query):
            canned = (food for food in foods if food.canned)
            match = _best_match(query, location, canned) or get_food(_CANNED_GOODS_ID)
        else:
            match = _best_match(query, location, foods)
        if match is not None:
            return match, text
    return None


def _plus(added_on: date, amount: float | None, unit: str | None) -> date | None:
    """Months/years are approximated as 30/365 days, which is plenty precise for
    "roughly when will this go off"."""
    if amount is None or unit not in _DAYS_PER_UNIT:
        return None
    return added_on + timedelta(days=math.floor(amount * _DAYS_PER_UNIT[unit]))


def expiry_from(added_on: date, storage: StorageInfo | None) -> date | None:
    """Conservative: the low end of the range."""
    return _plus(added_on, storage.min, storage.unit) if storage else None


def latest_expiry_from(added_on: date, storage: StorageInfo | None) -> date | None:
    """The high end of the range. Falls back to the low end if FoodKeeper gives no max."""
    if storage is None or storage.min is None:
        return None
    return _plus(added_on, storage.max if storage.max is not None else storage.min, storage.unit)


def estimate(
    texts: Sequence[str],
    location: Location,
    added_on: date,
    foods: Sequence[Food] | None = None,
) -> SpoilageEstimate | None:
    foods = load_foods() if foods is None else foods
    match = match_food(texts, location, foods)
    if match is None:
        return None
    food, text = match
    # The plain match, without the canned rule, says what kind of food it is.
    plain = _best_match(words(text), location, foods)
    return _estimate_from(food, text, location, added_on, plain.category if plain else None)


def _estimate_from(
    food: Food, matched_text: str, location: Location, added_on: date, category: str | None
) -> SpoilageEstimate:
    storage = food.storage.get(location)
    return SpoilageEstimate(
        food=food,
        location=location,
        storage=storage,
        expires_on=expiry_from(added_on, storage),
        expires_on_latest=latest_expiry_from(added_on, storage),
        matched_text=matched_text,
        category=category,
    )


def estimate_for(
    session: Session,
    name: str,
    location: Location,
    added_on: date,
    barcode: str | None = None,
    food_id: int | None = None,
) -> SpoilageEstimate | None:
    """Estimate from the FoodKeeper food the user picked, if any. Otherwise from an item's
    name, falling back to its cached product's name and categories. Only reads our
    products table: never calls Open Food Facts."""
    # An ID that no longer exists falls through to name matching rather than failing.
    if food_id is not None and (food := get_food(food_id)) is not None:
        return _estimate_from(food, food.name, location, added_on, food.category)
    texts = [name]
    product = products_repo.get(session, barcode) if barcode else None
    if product is not None and product.found:
        if product.name:
            texts.append(product.name)
        # OFF tags run general -> specific ("en:dairies", ..., "en:semi-skimmed-milks"),
        # so try the most specific first.
        texts.extend(tag.split(":", 1)[-1] for tag in reversed(product.categories))
    return estimate(texts, location, added_on)
