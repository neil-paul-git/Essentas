"""Items linked to a FoodKeeper food picked from GET /foods. Uses the real FoodKeeper file.

Several foods share a name: matching "Cheese" by name finds food 3 (hard cheese, 6 months
in the fridge), so only the stored ID gets food 4 (grated parmesan, 12 months in the
fridge, "Not Recommended" in the freezer)."""

from datetime import date

ADDED = date(2026, 11, 10)
HARD_CHEESE, GRATED_PARMESAN = 3, 4
SIX_MONTHS = "2027-05-09"  # ADDED + 180 days (FoodKeeper months count as 30 days)
TWELVE_MONTHS = "2027-11-05"  # ADDED + 360 days


def _create(client, headers, **body) -> dict:
    body = {"location": "fridge", "added_on": ADDED.isoformat(), **body}
    response = client.post("/api/v1/items", json=body, headers=headers)
    assert response.status_code == 201, response.text
    return response.json()


def _patch(client, headers, item_id: str, **body) -> dict:
    response = client.patch(f"/api/v1/items/{item_id}", json=body, headers=headers)
    assert response.status_code == 200, response.text
    return response.json()


def test_name_alone_matches_the_first_cheese(client, auth_headers) -> None:
    item = _create(client, auth_headers(), name="Cheese")

    assert item["foodkeeper_id"] is None
    assert item["expires_on"] == SIX_MONTHS


def test_picked_food_is_used_instead_of_the_name(client, auth_headers) -> None:
    item = _create(client, auth_headers(), name="Cheese", foodkeeper_id=GRATED_PARMESAN)

    assert item["foodkeeper_id"] == GRATED_PARMESAN
    assert item["expires_on"] == TWELVE_MONTHS
    assert item["expiry_estimated"] is True


def test_pick_estimates_a_name_foodkeeper_does_not_know(client, auth_headers) -> None:
    headers = auth_headers()
    unknown = _create(client, headers, name="Sunday special")
    picked = _create(client, headers, name="Sunday special", foodkeeper_id=GRATED_PARMESAN)

    assert unknown["expires_on"] is None
    assert unknown["category"] == "other"
    assert picked["expires_on"] == TWELVE_MONTHS
    assert picked["category"] == "dairy_eggs"


def test_unknown_food_id_is_rejected(client, auth_headers) -> None:
    headers = auth_headers()
    for food_id in (999_999, 0):
        body = {"name": "Cheese", "location": "fridge", "foodkeeper_id": food_id}
        assert client.post("/api/v1/items", json=body, headers=headers).status_code == 422

    item = _create(client, headers, name="Cheese")
    response = client.patch(
        f"/api/v1/items/{item['id']}", json={"foodkeeper_id": 999_999}, headers=headers
    )
    assert response.status_code == 422


def test_move_re_estimates_with_the_picked_food(client, auth_headers) -> None:
    headers = auth_headers()
    parmesan = _create(client, headers, name="Cheese", foodkeeper_id=GRATED_PARMESAN)
    hard = _create(client, headers, name="Cheese", foodkeeper_id=HARD_CHEESE)

    # FoodKeeper doesn't recommend freezing grated parmesan, but gives hard cheese 6 months.
    assert _patch(client, headers, parmesan["id"], location="freezer")["expires_on"] is None
    assert _patch(client, headers, hard["id"], location="freezer")["expires_on"] is not None


def test_rename_without_pick_clears_the_link(client, auth_headers) -> None:
    headers = auth_headers()
    item = _create(client, headers, name="Cheese", foodkeeper_id=GRATED_PARMESAN)

    renamed = _patch(client, headers, item["id"], name="Sunday special")

    assert renamed["foodkeeper_id"] is None
    assert renamed["expires_on"] is None  # back to name matching, which finds nothing


def test_rename_with_same_pick_keeps_the_link(client, auth_headers) -> None:
    headers = auth_headers()
    item = _create(client, headers, name="Cheese", foodkeeper_id=GRATED_PARMESAN)

    renamed = _patch(
        client, headers, item["id"], name="Grated parmesan", foodkeeper_id=GRATED_PARMESAN
    )

    assert renamed["foodkeeper_id"] == GRATED_PARMESAN
    assert renamed["expires_on"] == TWELVE_MONTHS


def test_unlinking_falls_back_to_the_name(client, auth_headers) -> None:
    headers = auth_headers()
    item = _create(client, headers, name="Cheese", foodkeeper_id=GRATED_PARMESAN)

    unlinked = _patch(client, headers, item["id"], foodkeeper_id=None)

    assert unlinked["foodkeeper_id"] is None
    assert unlinked["expires_on"] == SIX_MONTHS


def test_changing_pick_keeps_a_confirmed_date(client, auth_headers) -> None:
    headers = auth_headers()
    item = _create(
        client, headers, name="Cheese", foodkeeper_id=GRATED_PARMESAN, expires_on="2026-12-24"
    )

    changed = _patch(client, headers, item["id"], foodkeeper_id=HARD_CHEESE)

    assert changed["foodkeeper_id"] == HARD_CHEESE
    assert changed["expires_on"] == "2026-12-24"
    assert changed["expiry_estimated"] is False
