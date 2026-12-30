"""Daily recipe limits, counted in the database."""

from datetime import UTC, date, datetime, timedelta
from uuid import uuid4

import pytest
from sqlmodel import Session

from app.models.recipe_usage import RecipeUsage
from app.services.errors import LimitReachedError
from app.services.recipe_limits import EVERYONE, RecipeLimits, take_extra_slot, take_slot

NOW = datetime(2026, 12, 24, 18, 0, tzinfo=UTC)
DAY = date(2026, 12, 24)
LIMITS = RecipeLimits(per_user=2, overall=3)


def _count(session: Session, user_id) -> int:
    row = session.get(RecipeUsage, (user_id, DAY), populate_existing=True)
    return row.count if row else 0


def test_counts_the_user_and_everyone(session: Session) -> None:
    alice, bob = uuid4(), uuid4()
    take_slot(session, alice, LIMITS, NOW)
    take_slot(session, alice, LIMITS, NOW)
    take_slot(session, bob, LIMITS, NOW)
    assert (_count(session, alice), _count(session, bob), _count(session, EVERYONE)) == (2, 1, 3)


def test_user_limit_says_when_it_resets_and_counts_nothing(session: Session) -> None:
    alice = uuid4()
    for _ in range(2):
        take_slot(session, alice, LIMITS, NOW)
    with pytest.raises(LimitReachedError) as error:
        take_slot(session, alice, LIMITS, NOW)
    assert error.value.retry_after_seconds == 6 * 3600  # 18:00 to midnight UTC
    assert (_count(session, alice), _count(session, EVERYONE)) == (2, 2)


def test_overall_limit_does_not_use_up_the_users_slot(session: Session) -> None:
    for _ in range(3):
        take_slot(session, uuid4(), LIMITS, NOW)
    late = uuid4()
    with pytest.raises(LimitReachedError, match="busy"):
        take_slot(session, late, LIMITS, NOW)
    assert _count(session, late) == 0


def test_a_new_day_starts_from_zero(session: Session) -> None:
    alice = uuid4()
    for _ in range(2):
        take_slot(session, alice, LIMITS, NOW)
    take_slot(session, alice, LIMITS, NOW + timedelta(hours=6))
    assert _count(session, alice) == 2  # yesterday's row is untouched


@pytest.mark.parametrize("limits", [RecipeLimits(0, 10), RecipeLimits(10, 0)])
def test_zero_turns_suggestions_off(session: Session, limits: RecipeLimits) -> None:
    with pytest.raises(LimitReachedError):
        take_slot(session, uuid4(), limits, NOW)


def test_an_extra_slot_counts_overall_but_not_for_the_user(session: Session) -> None:
    alice = uuid4()
    take_slot(session, alice, LIMITS, NOW)
    assert take_extra_slot(session, LIMITS, NOW) is True
    assert take_extra_slot(session, LIMITS, NOW) is True
    assert take_extra_slot(session, LIMITS, NOW) is False  # the overall limit is reached
    assert (_count(session, alice), _count(session, EVERYONE)) == (1, 3)
