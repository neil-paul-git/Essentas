import datetime as dt
from uuid import UUID

from sqlmodel import Field, SQLModel


class RecipeUsage(SQLModel, table=True):
    """How many recipe suggestions a user asked for on one UTC day.

    In the database rather than in memory, because Cloud Run stops the instance when idle:
    a restart would reset the limits that cap what we spend on the LLM. One extra row per
    day, under services.recipe_limits.EVERYONE, counts all users together.
    """

    __tablename__ = "recipe_usage"

    # Users live in Supabase's auth schema, so no foreign key (same as items.user_id).
    user_id: UUID = Field(primary_key=True)
    day: dt.date = Field(primary_key=True)
    count: int
