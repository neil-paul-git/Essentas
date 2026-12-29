"""POST /items/availability: does the kitchen still cover a recipe?"""

from uuid import uuid4

import pytest

URL = "/api/v1/items/availability"


def _create(client, headers, **overrides) -> dict:
    body = {"name": "Beef", "location": "fridge", "quantity": 2, "unit": "lb", **overrides}
    response = client.post("/api/v1/items", json=body, headers=headers)
    assert response.status_code == 201, response.text
    return response.json()


def _need(item: dict, amount: float, unit: str = "lb") -> dict:
    return {"item_id": item["id"], "amount": amount, "unit": unit}


def _check(client, headers, *needs: dict, **body):
    return client.post(URL, json={"items": list(needs), **body}, headers=headers)


def test_requires_auth(client) -> None:
    assert client.post(URL, json={"items": []}).status_code == 401


@pytest.mark.parametrize(
    ("on_hand", "status"),
    [
        pytest.param(5, "enough", id="plenty"),
        pytest.param(3.92, "enough", id="98-percent-is-rounding"),
        pytest.param(3.9, "low", id="a-little-less"),
        pytest.param(3, "low", id="exactly-75-percent"),
        pytest.param(2.99, "short", id="just-under-75-percent"),
    ],
)
def test_status_by_share_on_hand(client, auth_headers, on_hand, status) -> None:
    headers = auth_headers()
    beef = _create(client, headers, quantity=on_hand)

    response = _check(client, headers, _need(beef, 4))

    assert response.status_code == 200
    assert response.json() == [
        {
            "item_id": beef["id"],
            "status": status,
            "needed": 4,
            "item": {
                "name": "Beef",
                "quantity": on_hand,
                "unit": "lb",
                "updated_at": beef["updated_at"],
            },
        }
    ]


@pytest.mark.parametrize(
    ("item", "amount", "unit", "status", "needed"),
    [
        pytest.param({"quantity": 1, "unit": "lb"}, 453.59237, "g", "enough", 1, id="converted"),
        pytest.param({"quantity": 12, "unit": "oz"}, 1, "lb", "low", 16, id="converted-75-percent"),
        pytest.param({"quantity": 1, "unit": "lb"}, 906, "g", "short", 1.997, id="converted-short"),
        pytest.param({"quantity": 2, "unit": None}, 6, "", "short", 6, id="counts"),
        pytest.param({"quantity": 1, "unit": "bags"}, 2, "bag", "short", 2, id="same-vague-unit"),
        # There is some, and nothing to compare it by: never blocks.
        pytest.param({"quantity": 1, "unit": "bag"}, 9, "cup", "unclear", None, id="vague-unit"),
        pytest.param(
            {"quantity": 1, "unit": None}, 500, "g", "unclear", None, id="count-vs-weight"
        ),
        pytest.param({"quantity": 1, "unit": "g"}, 9, "cup", "unclear", None, id="needs-density"),
    ],
)
def test_units(client, auth_headers, item, amount, unit, status, needed) -> None:
    headers = auth_headers()
    created = _create(client, headers, **item)

    [entry] = _check(client, headers, _need(created, amount, unit)).json()

    assert entry["status"] == status
    assert entry["needed"] == (None if needed is None else pytest.approx(needed, abs=0.001))


def test_cups_follow_the_measurement_system(client, auth_headers) -> None:
    headers = auth_headers()
    milk = _create(client, headers, name="Milk", quantity=1000, unit="ml")

    needed = [
        _check(client, headers, _need(milk, 2, "cup"), units=units).json()[0]["needed"]
        for units in ("us", "metric")
    ]

    assert needed == [pytest.approx(473.18, abs=0.01), 500]


def test_a_used_up_item_is_gone_and_order_is_kept(client, auth_headers) -> None:
    headers = auth_headers()
    beef, eggs, milk = (_create(client, headers, name=n) for n in ("Beef", "Eggs", "Milk"))
    client.delete(f"/api/v1/items/{eggs['id']}", headers=headers)

    entries = _check(client, headers, _need(milk, 1), _need(eggs, 1), _need(beef, 1)).json()

    assert [e["item_id"] for e in entries] == [milk["id"], eggs["id"], beef["id"]]
    assert [e["status"] for e in entries] == ["enough", "gone", "enough"]
    assert entries[1]["item"] is None and entries[1]["needed"] is None


def test_another_users_item_looks_gone(client, auth_headers) -> None:
    alice, bob = auth_headers(uuid4()), auth_headers(uuid4())
    beef = _create(client, alice)

    theirs = _check(client, bob, _need(beef, 1)).json()
    unknown_id = str(uuid4())
    unknown = _check(client, bob, _need({"id": unknown_id}, 1)).json()

    assert theirs == [{"item_id": beef["id"], "status": "gone", "needed": None, "item": None}]
    assert unknown == [{**theirs[0], "item_id": unknown_id}]


def test_its_updated_at_is_accepted_by_consume(client, auth_headers) -> None:
    headers = auth_headers()
    beef = _create(client, headers)
    [entry] = _check(client, headers, _need(beef, 1)).json()

    use = {"item_id": beef["id"], "amount": 1, "updated_at": entry["item"]["updated_at"]}
    response = client.post("/api/v1/items/consume", json={"items": [use]}, headers=headers)

    assert response.status_code == 204


@pytest.mark.parametrize(
    "bad",
    [
        pytest.param({"amount": 0}, id="zero"),
        pytest.param({"amount": 1e300}, id="absurd"),
        pytest.param({"unit": "a\x00b"}, id="null-character"),
        pytest.param({"unit": "x" * 21}, id="long-unit"),
        pytest.param({"user_id": str(uuid4())}, id="unknown-field"),
    ],
)
def test_rejects_bad_entries(client, auth_headers, bad) -> None:
    need = {"item_id": str(uuid4()), "amount": 1, "unit": "lb", **bad}

    assert _check(client, auth_headers(), need).status_code == 422


def test_rejects_duplicates_empty_and_long_lists(client, auth_headers) -> None:
    headers = auth_headers()
    need = _need({"id": str(uuid4())}, 1)

    assert _check(client, headers, need, need).status_code == 422
    assert _check(client, headers).status_code == 422
    many = [_need({"id": str(uuid4())}, 1) for _ in range(21)]
    assert _check(client, headers, *many).status_code == 422
