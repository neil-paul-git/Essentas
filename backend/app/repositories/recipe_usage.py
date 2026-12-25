from datetime import date
from uuid import UUID

from sqlalchemy.dialects import postgresql, sqlite
from sqlmodel import Session

from app.models.recipe_usage import RecipeUsage


def increment(session: Session, user_id: UUID, day: date, limit: int) -> bool:
    """Add one to the day's count and return True, or return False if it's at `limit`.
    Doesn't commit, so several counts can change together or not at all.

    One statement checks and adds. With a SELECT first, simultaneous requests could all
    read "9 of 10" and all go through; here Postgres locks the row, so they take turns."""
    if limit <= 0:
        return False  # the first insert of a day isn't covered by the WHERE below
    # Same syntax in both, but SQLAlchemy has no shared "ON CONFLICT". Tests use SQLite.
    dialect = postgresql if session.get_bind().dialect.name == "postgresql" else sqlite
    statement = (
        dialect.insert(RecipeUsage)
        .values(user_id=user_id, day=day, count=1)
        .on_conflict_do_update(
            index_elements=["user_id", "day"],
            set_={"count": RecipeUsage.count + 1},
            where=RecipeUsage.count < limit,
        )
        .returning(RecipeUsage.count)
    )
    # No row comes back when the WHERE stopped the update.
    return session.execute(statement).first() is not None
