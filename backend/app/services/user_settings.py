"""A user's app settings. No row means the defaults, so nothing is set up at signup."""

from uuid import UUID

from sqlalchemy.exc import IntegrityError
from sqlmodel import Session

from app.core.time import utcnow
from app.models.user_settings import UserSettings
from app.repositories import user_settings as settings_repo
from app.schemas.user_settings import UserSettingsRead, UserSettingsUpdate


def get_settings(session: Session, user_id: UUID) -> UserSettingsRead:
    settings = settings_repo.get(session, user_id) or UserSettings(user_id=user_id)
    return UserSettingsRead.model_validate(settings)


def update_settings(session: Session, user_id: UUID, data: UserSettingsUpdate) -> UserSettingsRead:
    settings = settings_repo.get(session, user_id) or UserSettings(user_id=user_id)
    _apply(settings, data)
    try:
        saved = settings_repo.save(session, settings)
    except IntegrityError:
        # Two first-time saves for the same user raced and the other inserted first.
        # Ours only changes some fields, so apply those on top of it.
        session.rollback()
        existing = settings_repo.get(session, user_id)
        if existing is None:
            raise
        _apply(existing, data)
        saved = settings_repo.save(session, existing)
    return UserSettingsRead.model_validate(saved)


def _apply(settings: UserSettings, data: UserSettingsUpdate) -> None:
    # SQLAlchemy's UPDATE only names the columns that changed, so a request changing another
    # setting at the same moment isn't overwritten either.
    for name, value in data.model_dump(exclude_unset=True).items():
        setattr(settings, name, value)
    settings.updated_at = utcnow()
