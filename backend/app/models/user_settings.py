from datetime import datetime
from enum import StrEnum
from uuid import UUID

import sqlalchemy as sa
from sqlmodel import Field, SQLModel

from app.core.time import utcnow
from app.services.units import UnitSystem


class AppTheme(StrEnum):
    LIGHT = "light"
    DARK = "dark"
    MIDNIGHT = "midnight"  # true black, for OLED screens


class AccentColor(StrEnum):
    """Names only. The colors themselves belong to the app (mobile/src/theme/palettes.ts)."""

    SALMON = "salmon"
    ORANGE = "orange"
    YELLOW = "yellow"
    GREEN = "green"
    CYAN = "cyan"
    BLUE = "blue"
    PURPLE = "purple"
    PINK = "pink"


def _varchar(enum: type[StrEnum]) -> sa.Enum:
    # VARCHAR, not a native Postgres enum, so adding an option later needs no migration.
    return sa.Enum(
        enum, native_enum=False, length=20, values_callable=lambda e: [m.value for m in e]
    )


class UserSettings(SQLModel, table=True):
    """How the app looks and measures for one user. No row means the defaults below."""

    __tablename__ = "user_settings"

    # Users live in Supabase's auth schema, so no foreign key (same as items.user_id).
    user_id: UUID = Field(primary_key=True)
    theme: AppTheme = Field(default=AppTheme.DARK, sa_type=_varchar(AppTheme))
    accent: AccentColor = Field(default=AccentColor.GREEN, sa_type=_varchar(AccentColor))
    units: UnitSystem = Field(default=UnitSystem.US, sa_type=_varchar(UnitSystem))
    created_at: datetime = Field(default_factory=utcnow, sa_type=sa.DateTime(timezone=True))
    updated_at: datetime = Field(default_factory=utcnow, sa_type=sa.DateTime(timezone=True))
