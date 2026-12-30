from typing import Self

from pydantic import BaseModel, ConfigDict, model_validator

from app.models.user_settings import AccentColor, AppTheme
from app.services.units import UnitSystem


class UserSettingsUpdate(BaseModel):
    """PATCH body: only the fields to change, so two devices changing different settings
    don't undo each other."""

    model_config = ConfigDict(extra="forbid")

    theme: AppTheme | None = None
    accent: AccentColor | None = None
    units: UnitSystem | None = None

    @model_validator(mode="after")
    def _no_nulls(self) -> Self:
        # None only means "not sent". An explicit null has no meaning: every setting has a value.
        if nulls := [name for name in self.model_fields_set if getattr(self, name) is None]:
            raise ValueError(f"can't be null: {', '.join(sorted(nulls))}")
        return self


class UserSettingsRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    theme: AppTheme
    accent: AccentColor
    units: UnitSystem
