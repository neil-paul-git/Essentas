"""POST /items/consume: subtracting a cooked recipe's ingredients."""

from uuid import uuid4

import pytest
from sqlalchemy.dialects import postgresql
from sqlmodel import Session

from app.repositories import items as items_repo

URL = "/api/v1/items/consume"


def _create(client, headers, **overrides) -> dict:
    body = {"name": "Milk", "location": "fridge", "quantity": 2, "unit": "lb", **overrides}
    response = client.post("/api/v1/items", json=body, headers=headers)
    assert response.status_code == 201, response.text
    return response.json()


def _use(item: dict, amount: float, **overrides) -> dict:
    return {
        "item_id": item["id"],
        "amount": amount,
        "updated_at": item["updated_at"],
        **overrides,
    }


def _consume(client, headers, *uses: dict):
    return client.post(URL, json={"items": list(uses)}, headers=headers)


def _quantities(client, headers) -> dict[str, float]:
    items = client.get("/api/v1/items", headers=headers).json()
    return {item["name"]: item["quantity"] for item in items}


def test_requires_auth(client) -> None:
    assert client.post(URL, json={"items": []}).status_code == 401


def test_subtracts_some_and_removes_what_is_used_up(client, auth_headers) -> None:
    headers = auth_headers()
    milk = _create(client, headers, name="Milk", quantity=2)
    eggs = _create(client, headers, name="Eggs", quantity=6, unit=None)
    _create(client, headers, name="Rice", quantity=1)

    response = _consume(client, headers, _use(milk, 0.5), _use(eggs, 6))

    assert response.status_code == 204
    assert _quantities(client, headers) == {"Milk": 1.5, "Rice": 1}


def test_only_the_quantity_and_updated_at_change(client, auth_headers) -> None:
    headers = auth_headers()
    chicken = _create(client, headers, name="Chicken")
    assert chicken["expiry_estimated"] is True

    _consume(client, headers, _use(chicken, 1))

    after = client.get(f"/api/v1/items/{chicken['id']}", headers=headers).json()
    assert after["updated_at"] != chicken["updated_at"]
    assert after == {**chicken, "quantity": 1, "updated_at": after["updated_at"]}


@pytest.mark.parametrize(
    ("quantity", "amount", "left"),
    [
        pytest.param(0.3, 0.1, 0.2, id="float-noise"),
        pytest.param(0.333, 0.33, None, id="all-of-it-as-shown-rounded-down"),
        pytest.param(0.337, 0.34, None, id="all-of-it-as-shown-rounded-up"),
        pytest.param(1, 0.98, 0.02, id="a-little-left"),
    ],
)
def test_rounding(client, auth_headers, quantity, amount, left) -> None:
    headers = auth_headers()
    item = _create(client, headers, quantity=quantity)

    assert _consume(client, headers, _use(item, amount)).status_code == 204

    assert _quantities(client, headers) == ({} if left is None else {"Milk": left})


def test_repeating_a_request_subtracts_only_once(client, auth_headers) -> None:
    headers = auth_headers()
    milk = _create(client, headers, quantity=2)

    assert _consume(client, headers, _use(milk, 0.5)).status_code == 204
    assert _consume(client, headers, _use(milk, 0.5)).status_code == 409

    assert _quantities(client, headers) == {"Milk": 1.5}


def test_repeating_a_request_that_used_an_item_up(client, auth_headers) -> None:
    headers = auth_headers()
    milk = _create(client, headers, name="Milk")
    eggs = _create(client, headers, name="Eggs", quantity=6)
    uses = [_use(milk, 2), _use(eggs, 1)]

    assert _consume(client, headers, *uses).status_code == 204
    assert _consume(client, headers, *uses).status_code == 404

    assert _quantities(client, headers) == {"Eggs": 5}


def test_an_edit_in_between_is_a_conflict(client, auth_headers) -> None:
    headers = auth_headers()
    milk = _create(client, headers, quantity=2, unit="lb")
    client.patch(f"/api/v1/items/{milk['id']}", json={"unit": "oz"}, headers=headers)

    assert _consume(client, headers, _use(milk, 1)).status_code == 409
    assert _quantities(client, headers) == {"Milk": 2}


# In each case the first entry is fine on its own, and must not be applied either.
@pytest.mark.parametrize(
    ("bad", "status"),
    [
        pytest.param({"item_id": str(uuid4())}, 404, id="unknown-item"),
        pytest.param({"updated_at": "2020-01-01T00:00:00"}, 409, id="stale"),
        pytest.param({"amount": 7}, 422, id="more-than-on-hand"),
        pytest.param({"amount": 0}, 422, id="zero"),
        pytest.param({"amount": -1}, 422, id="negative"),
        pytest.param({"user_id": str(uuid4())}, 422, id="unknown-field"),
    ],
)
def test_one_bad_entry_means_nothing_is_subtracted(client, auth_headers, bad, status) -> None:
    headers = auth_headers()
    milk = _create(client, headers, name="Milk", quantity=2)
    eggs = _create(client, headers, name="Eggs", quantity=6)

    response = _consume(client, headers, _use(milk, 1), {**_use(eggs, 1), **bad})

    assert response.status_code == status
    assert _quantities(client, headers) == {"Milk": 2, "Eggs": 6}


def test_another_users_item_is_not_found(client, auth_headers) -> None:
    alice, bob = auth_headers(uuid4()), auth_headers(uuid4())
    milk = _create(client, alice, name="Milk", quantity=2)
    eggs = _create(client, bob, name="Eggs", quantity=6)

    response = _consume(client, bob, _use(eggs, 1), _use(milk, 1))

    assert response.status_code == 404
    assert _quantities(client, alice) == {"Milk": 2}
    assert _quantities(client, bob) == {"Eggs": 6}


def test_rejects_duplicates_empty_and_long_lists(client, auth_headers) -> None:
    headers = auth_headers()
    milk = _create(client, headers, quantity=2)

    assert _consume(client, headers, _use(milk, 1), _use(milk, 1)).status_code == 422
    assert _consume(client, headers).status_code == 422
    many = [_use(milk, 1, item_id=str(uuid4())) for _ in range(21)]
    assert _consume(client, headers, *many).status_code == 422
    assert _quantities(client, headers) == {"Milk": 2}


def test_rows_are_locked_in_a_fixed_order_on_postgres(session: Session, monkeypatch) -> None:
    # SQLite ignores FOR UPDATE, so check the SQL that Postgres would get.
    statements = []
    monkeypatch.setattr(session, "exec", lambda statement: statements.append(statement) or [])

    items_repo.lock_for_user(session, uuid4(), [uuid4()])

    sql = str(statements[0].compile(dialect=postgresql.dialect()))
    assert "items.user_id = " in sql
    assert sql.endswith("ORDER BY items.id FOR UPDATE")
