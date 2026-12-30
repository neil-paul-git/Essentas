from fastapi import APIRouter

from app.api.deps import CurrentUserDep, SessionDep
from app.schemas.user_settings import UserSettingsRead, UserSettingsUpdate
from app.services import user_settings as settings_service

router = APIRouter(prefix="/me/settings", tags=["users"])


@router.get("", response_model=UserSettingsRead)
def read_settings(user: CurrentUserDep, session: SessionDep) -> UserSettingsRead:
    """The caller's theme, accent color and units. The defaults (never 404) if unsaved."""
    return settings_service.get_settings(session, user.id)


@router.patch("", response_model=UserSettingsRead)
def update_settings(
    data: UserSettingsUpdate, user: CurrentUserDep, session: SessionDep
) -> UserSettingsRead:
    """Change the settings that are sent and keep the rest."""
    return settings_service.update_settings(session, user.id, data)
