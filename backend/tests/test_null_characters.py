"""Postgres can't store a null character. SQLite can, so without a check in the schemas
these requests would pass here and be a 500 in production."""

import pytest

BAD = "a\x00b"


@pytest.mark.parametrize("field", ["name", "unit"])
def test_items_reject_null_characters(client, auth_headers, field) -> None:
    headers = auth_headers()
    body = {"name": "Milk", "location": "fridge"}
    item = client.post("/api/v1/items", json=body, headers=headers).json()

    created = client.post("/api/v1/items", json={**body, field: BAD}, headers=headers)
    updated = client.patch(f"/api/v1/items/{item['id']}", json={field: BAD}, headers=headers)

    assert (created.status_code, updated.status_code) == (422, 422)


def test_item_search_rejects_null_characters(client, auth_headers) -> None:
    response = client.get("/api/v1/items", params={"q": BAD}, headers=auth_headers())

    assert response.status_code == 422


def test_dietary_profile_rejects_null_characters(client, auth_headers) -> None:
    response = client.put(
        "/api/v1/me/dietary-profile", json={"dislikes": BAD}, headers=auth_headers()
    )

    assert response.status_code == 422
