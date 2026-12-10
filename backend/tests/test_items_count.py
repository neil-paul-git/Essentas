"""GET /api/v1/items/count: the caller's total number of items."""

from uuid import uuid4

COUNT_URL = "/api/v1/items/count"


def _create(client, headers, name: str) -> str:
    response = client.post(
        "/api/v1/items", json={"name": name, "location": "pantry"}, headers=headers
    )
    assert response.status_code == 201, response.text
    return response.json()["id"]


def _count(client, headers) -> int:
    response = client.get(COUNT_URL, headers=headers)
    assert response.status_code == 200, response.text
    return response.json()["total"]


def test_new_user_has_no_items(client, auth_headers) -> None:
    # Also guards the route order: if /items/{item_id} came first, this would be a 422.
    assert _count(client, auth_headers()) == 0


def test_counts_only_the_callers_items(client, auth_headers) -> None:
    mine, theirs = auth_headers(uuid4()), auth_headers(uuid4())
    _create(client, mine, "Rice")
    _create(client, mine, "Beans")
    _create(client, theirs, "Pasta")

    assert _count(client, mine) == 2
    assert _count(client, theirs) == 1


def test_count_follows_adds_and_deletes(client, auth_headers) -> None:
    headers = auth_headers()
    item_id = _create(client, headers, "Rice")
    _create(client, headers, "Beans")
    assert _count(client, headers) == 2

    response = client.delete(f"/api/v1/items/{item_id}", headers=headers)
    assert response.status_code == 204, response.text
    assert _count(client, headers) == 1


def test_count_needs_auth(client) -> None:
    assert client.get(COUNT_URL).status_code == 401
