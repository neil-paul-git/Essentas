import pytest

from app.services.units import UnitKind, UnitSystem, convert, parse_unit

US, METRIC = UnitSystem.US, UnitSystem.METRIC


@pytest.mark.parametrize(
    ("text", "name"),
    [
        ("Lb", "lb"),
        ("LBS", "lb"),
        ("pounds", "lb"),
        ("g", "g"),
        ("grams", "g"),
        ("Kilograms", "kg"),
        ("tbsp.", "tbsp"),
        ("Tablespoons", "tbsp"),
        ("tbs", "tbsp"),  # an alias ending in "s" is not cut short
        ("tsps", "tsp"),
        ("Cups", "cup"),
        ("fl. oz.", "fl oz"),
        ("Fluid Ounces", "fl oz"),
        ("litres", "l"),
        ("liter", "l"),
        ("  ml  ", "ml"),
        ("pcs", ""),
        ("pieces", ""),
    ],
)
def test_parse_unit_reads_free_text(text: str, name: str) -> None:
    assert parse_unit(text).name == name


def test_count_and_unknown_units_have_no_kind() -> None:
    assert parse_unit(None) == parse_unit("") == parse_unit("each")
    assert parse_unit(None).kind is None
    assert parse_unit("Bags").name == "bag"
    assert parse_unit("boxes").name == "box"
    assert parse_unit("glass").name == "glass"  # "ss" is not a plural
    assert parse_unit("bag").kind is None


def test_t_alone_is_not_a_spoon() -> None:
    # Tablespoon vs teaspoon by capital letter alone: too risky once case is ignored.
    assert parse_unit("T").kind is None
    assert parse_unit("t").kind is None


def test_oz_is_weight_and_fl_oz_is_volume() -> None:
    assert parse_unit("oz").kind is UnitKind.MASS
    assert parse_unit("fl oz").kind is UnitKind.VOLUME


def test_converts_weight() -> None:
    # The bug that started this: grams against an item kept in pounds.
    assert convert(453.59237, "g", "Lb", US) == pytest.approx(1.0)
    assert convert(2, "lbs", "kg", US) == pytest.approx(0.90718474)
    assert convert(16, "oz", "lb", METRIC) == pytest.approx(1.0)


def test_converts_volume_by_system() -> None:
    assert convert(1, "cup", "ml", US) == pytest.approx(236.5882365)
    assert convert(1, "cup", "ml", METRIC) == pytest.approx(250.0)
    assert convert(1, "cup", "tbsp", US) == pytest.approx(16.0)
    assert convert(1, "cup", "tbsp", METRIC) == pytest.approx(250 / 15)
    assert convert(3, "Tablespoons", "L", US) == pytest.approx(0.04436029)
    assert convert(1, "pint", "ml", METRIC) == pytest.approx(568.26125)  # imperial


def test_same_unit_needs_no_conversion() -> None:
    assert convert(2, None, "", US) == 2
    assert convert(2, "pcs", None, US) == 2
    assert convert(1, "bags", "Bag", US) == 1
    assert convert(5, "cups", "Cup", METRIC) == 5


@pytest.mark.parametrize(
    ("from_unit", "to_unit"),
    [
        ("cup", "g"),  # volume -> weight needs a density
        ("oz", "fl oz"),
        ("g", None),  # weight -> count
        (None, "lb"),
        ("bag", "g"),
        ("can", "bag"),
        ("T", "tsp"),
    ],
)
def test_returns_none_when_units_are_not_enough(from_unit: str | None, to_unit: str | None) -> None:
    assert convert(1, from_unit, to_unit, US) is None
