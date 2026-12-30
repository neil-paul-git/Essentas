from uuid import UUID

from sqlmodel import Session

from app.models.user_settings import UserSettings


def get(session: Session, user_id: UUID) -> UserSettings | None:
    return session.get(UserSettings, user_id)


def save(session: Session, settings: UserSettings) -> UserSettings:
    session.add(settings)
    session.commit()
    session.refresh(settings)
    return settings
