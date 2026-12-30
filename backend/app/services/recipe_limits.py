"""Daily limits on recipe suggestions, the only feature that costs money per call."""

from dataclasses import dataclass
from datetime import UTC, datetime, time, timedelta
from uuid import UUID

from sqlmodel import Session

from app.core.time import utcnow
from app.repositories import recipe_usage as usage_repo
from app.services.errors import LimitReachedError

# The usage row that counts all users together. Supabase never gives out the zero UUID.
EVERYONE = UUID(int=0)


@dataclass(frozen=True)
class RecipeLimits:
    per_user: int
    overall: int  # caps total LLM spend, even across many accounts


def take_slot(
    session: Session, user_id: UUID, limits: RecipeLimits, now: datetime | None = None
) -> None:
    """Count one suggestion against both limits and commit, or raise LimitReachedError
    and count nothing.

    Days are UTC, so limits reset at midnight UTC rather than 24 hours after each call.
    That allows two days' worth around midnight, but needs one small row per user and day."""
    now = now or utcnow()
    day = now.date()
    # Always the user's row first, then the shared one, so two requests can't deadlock.
    if not usage_repo.increment(session, user_id, day, limits.per_user):
        session.rollback()
        raise LimitReachedError("You've used today's recipe suggestions", _until_tomorrow(now))
    if not usage_repo.increment(session, EVERYONE, day, limits.overall):
        session.rollback()  # also undoes the user's count
        raise LimitReachedError(
            "Recipe suggestions are busy, try again later", _until_tomorrow(now)
        )
    session.commit()


def take_extra_slot(session: Session, limits: RecipeLimits, now: datetime | None = None) -> bool:
    """Count a second LLM call made for one suggestion, or return False if there's no room.

    It only counts against the overall limit, which caps spend. The user asked once, so it
    doesn't use up another of their suggestions."""
    day = (now or utcnow()).date()
    counted = usage_repo.increment(session, EVERYONE, day, limits.overall)
    if counted:
        session.commit()
    else:
        session.rollback()
    return counted


def _until_tomorrow(now: datetime) -> float:
    midnight = datetime.combine(now.date() + timedelta(days=1), time.min, tzinfo=UTC)
    return (midnight - now).total_seconds()
