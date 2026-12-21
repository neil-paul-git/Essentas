"""Free-text units ("Lb", "tbsp.", "cups", "bag") and conversion within one kind.

Item units are typed by users and recipe units come from the LLM, so both are read
loosely: any case, trailing dots, plurals, spelled-out names. Conversion is exact and
only within a kind (weight to weight, volume to volume). Weight <-> volume needs the
food's density, so convert() returns None and the caller decides (see services/recipes).

Some volume units depend on the user's measurement system:
- US: US customary (cup 236.6 ml, tbsp 14.8 ml, pint 473 ml).
- Metric: metric cup/spoons (cup 250 ml, tbsp 15 ml, tsp 5 ml). Metric countries that
  still say "pint" or "fl oz" (UK, Ireland) mean imperial ones, so those use imperial
  sizes. Australia's 20 ml tablespoon is not covered.
"""

from dataclasses import dataclass
from enum import StrEnum


class UnitSystem(StrEnum):
    US = "us"
    METRIC = "metric"


class UnitKind(StrEnum):
    MASS = "mass"
    VOLUME = "volume"


@dataclass(frozen=True)
class Unit:
    # Canonical name ("cup", "lb"), "" for a plain count, or the cleaned singular text
    # for a unit we can't convert ("bag", "can"), so "Bags" and "bag" still match.
    name: str
    kind: UnitKind | None  # None: a count or an unconvertible unit


# Grams per unit.
_MASS = {"mg": 0.001, "g": 1.0, "kg": 1000.0, "oz": 28.349523125, "lb": 453.59237}

# Millilitres per unit, the same in every system.
_VOLUME = {"ml": 1.0, "cl": 10.0, "dl": 100.0, "l": 1000.0}

# Millilitres per unit, by system.
_SYSTEM_VOLUME = {
    UnitSystem.US: {
        "tsp": 4.92892159375,
        "tbsp": 14.78676478125,
        "fl oz": 29.5735295625,
        "cup": 236.5882365,
        "pint": 473.176473,
        "quart": 946.352946,
        "gallon": 3785.411784,
    },
    UnitSystem.METRIC: {
        "tsp": 5.0,
        "tbsp": 15.0,
        "fl oz": 28.4130625,  # imperial
        "cup": 250.0,
        "pint": 568.26125,  # imperial
        "quart": 1136.5225,  # imperial
        "gallon": 4546.09,  # imperial
    },
}

# Every accepted spelling (lower case, singular, dots removed) -> canonical name.
# "T" and "t" (tablespoon/teaspoon by case alone) are left out on purpose: too easy to
# get wrong once case is ignored.
_ALIASES = {
    **dict.fromkeys(["", "piece", "pc", "pcs", "each", "ea", "x", "item"], ""),
    **dict.fromkeys(["mg", "milligram", "milligramme"], "mg"),
    **dict.fromkeys(["g", "gr", "gram", "gramme"], "g"),
    **dict.fromkeys(["kg", "kilo", "kilogram", "kilogramme"], "kg"),
    **dict.fromkeys(["oz", "ounce"], "oz"),
    **dict.fromkeys(["lb", "pound"], "lb"),
    **dict.fromkeys(["ml", "millilitre", "milliliter"], "ml"),
    **dict.fromkeys(["cl", "centilitre", "centiliter"], "cl"),
    **dict.fromkeys(["dl", "decilitre", "deciliter"], "dl"),
    **dict.fromkeys(["l", "litre", "liter", "ltr", "lt"], "l"),
    **dict.fromkeys(["tsp", "teaspoon", "tspn"], "tsp"),
    **dict.fromkeys(["tbsp", "tablespoon", "tbs", "tbl", "tblsp"], "tbsp"),
    **dict.fromkeys(["fl oz", "floz", "fluid ounce"], "fl oz"),
    **dict.fromkeys(["cup"], "cup"),
    **dict.fromkeys(["pint", "pt"], "pint"),
    **dict.fromkeys(["quart", "qt"], "quart"),
    **dict.fromkeys(["gallon", "gal"], "gallon"),
}


def _clean(text: str) -> str:
    """Lower case, dots to spaces, single spaces: "Fl. Oz." -> "fl oz"."""
    return " ".join(text.lower().replace(".", " ").split())


def _singular(word: str) -> str:
    """Good enough for unit names: "cups" -> "cup", "boxes" -> "box", "glass" stays."""
    if word.endswith("es") and word[:-2].endswith(("s", "x", "z", "ch", "sh")):
        return word[:-2]
    if word.endswith("s") and not word.endswith("ss"):
        return word[:-1]
    return word


def _kind(name: str) -> UnitKind | None:
    if name in _MASS:
        return UnitKind.MASS
    if name in _VOLUME or name in _SYSTEM_VOLUME[UnitSystem.US]:
        return UnitKind.VOLUME
    return None


def parse_unit(text: str | None) -> Unit:
    """Read a free-text unit. None or "" is a plain count."""
    cleaned = _clean(text or "")
    # Exact first, so an alias ending in "s" ("tbs", "pcs") isn't cut short.
    name = _ALIASES.get(cleaned)
    if name is None:
        singular = _singular(cleaned)
        name = _ALIASES.get(singular, singular)
    return Unit(name, _kind(name))


def _base_amount(name: str, system: UnitSystem) -> float:
    """Grams (weight) or millilitres (volume) in one of this unit."""
    return _MASS.get(name) or _VOLUME.get(name) or _SYSTEM_VOLUME[system][name]


def convert(
    amount: float, from_unit: str | None, to_unit: str | None, system: UnitSystem
) -> float | None:
    """amount in from_unit, expressed in to_unit; None if that needs more than units
    (weight <-> volume, count <-> weight, or a unit we don't know)."""
    source, target = parse_unit(from_unit), parse_unit(to_unit)
    if source.name == target.name:
        return amount  # includes counts, and unknown units spelled alike ("bags"/"bag")
    if source.kind is None or source.kind != target.kind:
        return None
    return amount * _base_amount(source.name, system) / _base_amount(target.name, system)
