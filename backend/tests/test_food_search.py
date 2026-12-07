"""Tests for FoodKeeper type-ahead suggestions. Uses the bundled foodkeeper.json:
local data, so nothing to mock."""

from app.services.food_search import suggest_foods


def names(query: str, limit: int = 8) -> list[str]:
    return [f.name for f in suggest_foods(query, limit)]


def test_prefix_finds_food_while_typing() -> None:
    assert names("yog")[0] == "Yogurt"


def test_exact_name_ranks_first_and_shared_names_differ_by_subtitle() -> None:
    results = suggest_foods("cheese", limit=20)
    exact = [f for f in results if f.name == "Cheese"]

    assert len(exact) > 1
    assert results[: len(exact)] == exact  # exact name matches come before "Cream cheese"
    assert len({f.subtitle for f in exact}) == len(exact)


def test_every_typed_word_must_match() -> None:
    assert names("cream chee")[0] == "Cream cheese"
    assert "Cream" not in names("cream chee")


def test_case_and_plurals_are_ignored() -> None:
    assert names("STRAWBERRY")[0] == "Strawberries"
    assert names("strawberries")[0] == "Strawberries"


def test_partial_plural_still_matches() -> None:
    assert "Berries" in names("berri")


def test_no_match_or_no_letters_returns_empty() -> None:
    assert suggest_foods("xqzv") == []
    assert suggest_foods("  !! ") == []


def test_limit_is_respected() -> None:
    assert len(suggest_foods("milk", limit=3)) == 3


def test_endpoint_requires_auth(client) -> None:
    assert client.get("/api/v1/foods", params={"q": "yog"}).status_code == 401


def test_endpoint_returns_suggestions(client, auth_headers) -> None:
    response = client.get("/api/v1/foods", params={"q": "yog"}, headers=auth_headers())

    assert response.status_code == 200
    first = response.json()[0]
    assert first["name"] == "Yogurt"
    assert set(first) == {"id", "name", "subtitle", "category"}


def test_endpoint_respects_limit(client, auth_headers) -> None:
    response = client.get("/api/v1/foods", params={"q": "milk", "limit": 2}, headers=auth_headers())

    assert response.status_code == 200
    assert len(response.json()) == 2


def test_endpoint_validates_query(client, auth_headers) -> None:
    headers = auth_headers()
    assert client.get("/api/v1/foods", headers=headers).status_code == 422
    assert client.get("/api/v1/foods", params={"q": "y"}, headers=headers).status_code == 422
    too_many = {"q": "milk", "limit": 21}
    assert client.get("/api/v1/foods", params=too_many, headers=headers).status_code == 422
