"""Type-ahead search over the FoodKeeper foods, for the app's "Add by name" suggestions.

Unlike spoilage.match_food, which looks for whole keywords inside a finished name, this
matches word *prefixes*, so "yog" already finds Yogurt while the user is still typing.
"""

import re
from dataclasses import dataclass
from functools import lru_cache

from app.services.spoilage import Food, load_foods, words


@dataclass(frozen=True)
class _Entry:
    food: Food
    name_terms: frozenset[str]  # words of the name
    other_terms: frozenset[str]  # words of the subtitle and keywords


def _raw_words(text: str | None) -> list[str]:
    return re.findall(r"[a-z0-9]+", (text or "").lower())


def _terms(text: str | None) -> set[str]:
    # Both forms, so "berry" finds "berries" (via the singular) and "berri" does too
    # (as a prefix of the raw word).
    return set(_raw_words(text)) | set(words(text or ""))


@lru_cache
def _index() -> tuple[_Entry, ...]:
    """Built once per process from the already-cached FoodKeeper data."""
    return tuple(
        _Entry(
            food=food,
            name_terms=frozenset(_terms(food.name)),
            other_terms=frozenset(
                _terms(food.subtitle) | {w for phrase in food.keywords for w in phrase}
            ),
        )
        for food in load_foods()
    )


def _matches(query_word: str, singular: str, terms: frozenset[str]) -> bool:
    return any(t.startswith(query_word) or t.startswith(singular) for t in terms)


def suggest_foods(query: str, limit: int = 8) -> list[Food]:
    """FoodKeeper foods where every typed word starts some word of the food's name,
    subtitle or keywords, best first. Empty when the query has no letters or digits."""
    raw = _raw_words(query)
    # words() tokenises the same way, so singular[i] is the singular of raw[i].
    pairs = list(zip(raw, words(query), strict=True))
    if not pairs:
        return []
    typed = " ".join(raw)

    ranked = []
    for entry in _index():
        all_terms = entry.name_terms | entry.other_terms
        if not all(_matches(w, s, all_terms) for w, s in pairs):
            continue
        name = entry.food.name.lower()
        key = (
            name != typed,  # exact name first ("cheese" -> the Cheese entries)
            not name.startswith(typed),  # then names that start with what was typed
            not all(_matches(w, s, entry.name_terms) for w, s in pairs),  # then name hits
            len(name),  # then shorter, more general names
            entry.food.id,  # deterministic final tie-break
        )
        ranked.append((key, entry.food))

    ranked.sort(key=lambda pair: pair[0])
    return [food for _, food in ranked[:limit]]
