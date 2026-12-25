"""Limits that stop one caller from hurting everyone: body size, requests, lookups, items."""

import json
from datetime import timedelta
from uuid import uuid4

import pytest

from app.api.deps import get_request_limiter
from app.core.rate_limit import KeyedRateLimiter
from app.core.time import utcnow
from app.main import MAX_BODY_BYTES
from app.models.product import Product
from app.services import items as items_service

ITEMS = "/api/v1/items"
JSON = {"Content-Type": "application/json"}


# --- Body size ---------------------------------------------------------------------------


def test_large_body_is_413_without_a_login(client) -> None:
    body = b"[" + b"[]," * MAX_BODY_BYTES + b"[]]"
    assert client.post(ITEMS, content=body, headers=JSON).status_code == 413


def test_large_body_without_a_length_header_is_413(client) -> None:
    sent = []

    def chunks():
        for _ in range(100):
            sent.append(1)
            yield b" " * 10_000

    response = client.post(ITEMS, content=chunks(), headers=JSON)
    assert "content-length" not in response.request.headers
    assert response.status_code == 413


def test_body_at_the_limit_is_read(client, auth_headers) -> None:
    body = json.dumps({"name": "Milk", "location": "fridge"}).encode()
    padded = body + b" " * (MAX_BODY_BYTES - len(body))
    response = client.post(ITEMS, content=padded, headers=JSON | auth_headers())
    assert response.status_code == 201


# --- Requests per minute -----------------------------------------------------------------


@pytest.fixture
def two_requests(client) -> None:
    limiter = KeyedRateLimiter(2, 60)
    client.app.dependency_overrides[get_request_limiter] = lambda: limiter


def test_request_limit_is_per_user(client, auth_headers, two_requests) -> None:
    alice, bob = auth_headers(), auth_headers()
    # /products uses the user twice (router and provider); it must still count once.
    assert client.get("/api/v1/products/3017620422003", headers=alice).status_code == 404
    assert client.get(ITEMS, headers=alice).status_code == 200

    blocked = client.get(ITEMS, headers=alice)
    assert blocked.status_code == 429
    assert 0 < int(blocked.headers["Retry-After"]) <= 60
    assert client.get(ITEMS, headers=bob).status_code == 200


def test_bad_tokens_do_not_use_up_a_users_limit(
    client, auth_headers, make_token, two_requests
) -> None:
    user_id = uuid4()
    forged = {"Authorization": f"Bearer {make_token(sub=str(user_id), key='x' * 40)}"}
    for _ in range(3):
        assert client.get(ITEMS, headers=forged).status_code == 401
    assert client.get(ITEMS, headers=auth_headers(user_id)).status_code == 200


# --- New barcodes per minute -------------------------------------------------------------


def _barcode(n: int) -> str:
    return f"{30000000 + n}"


def test_lookup_limit_is_per_user_and_skips_the_provider(
    client, auth_headers, food_provider
) -> None:
    alice, bob = auth_headers(), auth_headers()
    for n in range(5):
        assert client.get(f"/api/v1/products/{_barcode(n)}", headers=alice).status_code == 404

    blocked = client.get(f"/api/v1/products/{_barcode(5)}", headers=alice)
    assert blocked.status_code == 429
    assert "Retry-After" in blocked.headers
    # Adding an item by barcode can't get around it. With a name it's saved without the
    # barcode; without one there's nothing to save.
    body = {"location": "pantry", "barcode": _barcode(6)}
    assert client.post(ITEMS, json=body, headers=alice).status_code == 429
    saved = client.post(ITEMS, json={**body, "name": "Jam"}, headers=alice)
    assert saved.status_code == 201
    assert saved.json()["barcode"] is None
    assert len(food_provider.calls) == 5

    # Cached barcodes still work, and Bob has his own limit.
    assert client.get(f"/api/v1/products/{_barcode(0)}", headers=alice).status_code == 404
    assert client.get(f"/api/v1/products/{_barcode(5)}", headers=bob).status_code == 404


def test_over_the_lookup_limit_a_stale_product_is_still_served(
    client, auth_headers, session
) -> None:
    old = utcnow() - timedelta(days=365)
    session.add(
        Product(barcode="3017620422003", found=True, name="Jam", source="x", fetched_at=old)
    )
    session.commit()
    alice = auth_headers()
    for n in range(5):
        client.get(f"/api/v1/products/{_barcode(n)}", headers=alice)

    response = client.get("/api/v1/products/3017620422003", headers=alice)
    assert response.status_code == 200
    assert response.json()["name"] == "Jam"


# --- Items per user ----------------------------------------------------------------------


def test_item_cap_is_per_user_and_frees_up(client, auth_headers, monkeypatch) -> None:
    monkeypatch.setattr(items_service, "MAX_ITEMS_PER_USER", 2)
    alice, bob = auth_headers(), auth_headers()
    body = {"name": "Milk", "location": "fridge"}
    ids = [client.post(ITEMS, json=body, headers=alice).json()["id"] for _ in range(2)]

    full = client.post(ITEMS, json=body, headers=alice)
    assert full.status_code == 409
    assert "2 items" in full.json()["detail"]
    # Editing still works when full, and Bob isn't affected.
    edit = client.patch(f"{ITEMS}/{ids[0]}", json={"quantity": 3}, headers=alice)
    assert edit.status_code == 200
    assert client.post(ITEMS, json=body, headers=bob).status_code == 201

    client.delete(f"{ITEMS}/{ids[0]}", headers=alice)
    assert client.post(ITEMS, json=body, headers=alice).status_code == 201
