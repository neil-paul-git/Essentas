"""POST /api/v1/recipes/suggestions with a fake LLM: no network, no paid calls."""

from uuid import UUID, uuid4

import pytest
from sqlmodel import Session

from app.api.v1.recipes import RecipeLimits, get_recipe_limits
from app.core.rate_limit import KeyedRateLimiter
from app.models.item import Item, Location
from app.providers.llm import LLMResult, LLMUnavailableError, LLMUsage, get_llm_provider
from app.schemas.recipe import LLMRecipe, LLMRecipeList

URL = "/api/v1/recipes/suggestions"
BODY = {"mode": "cook_now", "servings": 2, "today": "2026-12-20"}
RECIPE = LLMRecipe(
    title="Omelette",
    description="Quick.",
    minutes=10,
    uses=[{"ref": "i1", "amount": 1, "unit": "", "item_amount": 1}],
    staples=["salt"],
    missing=[],
    steps=["Whisk.", "Cook."],
)


class FakeLLM:
    def __init__(self) -> None:
        self.error: Exception | None = None
        self.calls = 0

    def generate(self, **_kwargs):
        self.calls += 1
        if self.error:
            raise self.error
        return LLMResult(LLMRecipeList(recipes=[RECIPE]), LLMUsage(100, 50), "fake")


@pytest.fixture
def llm(client) -> FakeLLM:
    fake = FakeLLM()
    client.app.dependency_overrides[get_llm_provider] = lambda: fake
    return fake


@pytest.fixture
def limits(client) -> RecipeLimits:
    """Fresh, small limits per test (the real ones are cached for the whole process)."""
    fresh = RecipeLimits(per_user=KeyedRateLimiter(2, 86400), overall=KeyedRateLimiter(3, 86400))
    client.app.dependency_overrides[get_recipe_limits] = lambda: fresh
    return fresh


def _add_eggs(session: Session, user_id: UUID) -> Item:
    item = Item(user_id=user_id, name="eggs", location=Location.FRIDGE, quantity=6)
    session.add(item)
    session.commit()
    return item


def test_requires_auth(client, llm, limits) -> None:
    assert client.post(URL, json=BODY).status_code == 401


def test_returns_recipes_with_real_item_ids(client, session, auth_headers, llm, limits) -> None:
    user_id = uuid4()
    eggs = _add_eggs(session, user_id)
    response = client.post(URL, json=BODY, headers=auth_headers(user_id))
    assert response.status_code == 200
    recipe = response.json()["recipes"][0]
    assert recipe["title"] == "Omelette"
    assert recipe["uses"][0]["item_id"] == str(eggs.id)


def test_bad_body_is_422_and_skips_the_llm(client, auth_headers, llm, limits) -> None:
    response = client.post(URL, json=BODY | {"servings": 20}, headers=auth_headers())
    assert response.status_code == 422
    assert llm.calls == 0


def test_empty_kitchen_is_422_and_free(client, session, auth_headers, llm, limits) -> None:
    user_id = uuid4()
    headers = auth_headers(user_id)
    for _ in range(3):  # more than the limit of 2: refunded each time
        assert client.post(URL, json=BODY, headers=headers).status_code == 422
    assert llm.calls == 0
    _add_eggs(session, user_id)
    assert client.post(URL, json=BODY, headers=headers).status_code == 200


def test_per_user_limit(client, session, auth_headers, llm, limits) -> None:
    alice, bob = uuid4(), uuid4()
    _add_eggs(session, alice)
    _add_eggs(session, bob)
    for _ in range(2):
        assert client.post(URL, json=BODY, headers=auth_headers(alice)).status_code == 200
    response = client.post(URL, json=BODY, headers=auth_headers(alice))
    assert response.status_code == 429
    assert 0 < int(response.headers["Retry-After"]) <= 86400
    # Bob has his own limit.
    assert client.post(URL, json=BODY, headers=auth_headers(bob)).status_code == 200


def test_global_limit_does_not_use_up_a_user_slot(
    client, session, auth_headers, llm, limits
) -> None:
    users = [uuid4() for _ in range(4)]
    for user_id in users:
        _add_eggs(session, user_id)
    for user_id in users[:3]:
        assert client.post(URL, json=BODY, headers=auth_headers(user_id)).status_code == 200
    response = client.post(URL, json=BODY, headers=auth_headers(users[3]))
    assert response.status_code == 429
    assert "busy" in response.json()["detail"]
    assert limits.per_user.try_acquire(users[3]) is None  # their slot was given back


def test_llm_outage_is_503_and_still_counts(client, session, auth_headers, llm, limits) -> None:
    user_id = uuid4()
    _add_eggs(session, user_id)
    llm.error = LLMUnavailableError("down")
    headers = auth_headers(user_id)
    assert client.post(URL, json=BODY, headers=headers).status_code == 503
    assert client.post(URL, json=BODY, headers=headers).status_code == 503
    assert client.post(URL, json=BODY, headers=headers).status_code == 429
