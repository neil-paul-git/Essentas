"""GET and PATCH /me/settings."""

from uuid import UUID, uuid4

import pytest
from sqlmodel import Session

from app.models.user_settings import AccentColor, AppTheme, UserSettings
from app.repositories import user_settings as settings_repo
from app.schemas.user_settings import UserSettingsUpdate
from app.services import user_settings as settings_service

URL = "/api/v1/me/settings"
DEFAULTS = {"theme": "dark", "accent": "green", "units": "us"}


@pytest.mark.parametrize("method", ["get", "patch"])
def test_requires_auth(client, method) -> None:
    assert client.request(method, URL, json={}).status_code == 401


def test_defaults_before_saving_and_nothing_is_stored(client, auth_headers, session) -> None:
    user = uuid4()

    response = client.get(URL, headers=auth_headers(user))

    assert response.status_code == 200
    assert response.json() == DEFAULTS
    assert session.get(UserSettings, user) is None


def test_patch_changes_only_what_is_sent(client, auth_headers) -> None:
    headers = auth_headers()

    first = client.patch(URL, json={"theme": "midnight"}, headers=headers)
    second = client.patch(URL, json={"accent": "purple", "units": "metric"}, headers=headers)

    assert first.status_code == second.status_code == 200
    assert first.json() == DEFAULTS | {"theme": "midnight"}
    assert second.json() == {"theme": "midnight", "accent": "purple", "units": "metric"}
    assert client.get(URL, headers=headers).json() == second.json()


def test_every_option_can_be_saved(client, auth_headers) -> None:
    headers = auth_headers()
    options = [("theme", t.value) for t in AppTheme] + [("accent", a.value) for a in AccentColor]
    for field, value in options:
        assert client.patch(URL, json={field: value}, headers=headers).json()[field] == value


def test_settings_are_per_user(client, auth_headers) -> None:
    alice, bob = uuid4(), uuid4()
    client.patch(URL, json={"theme": "light"}, headers=auth_headers(alice))
    client.patch(URL, json={"accent": "pink"}, headers=auth_headers(bob))

    assert client.get(URL, headers=auth_headers(alice)).json() == DEFAULTS | {"theme": "light"}
    assert client.get(URL, headers=auth_headers(bob)).json() == DEFAULTS | {"accent": "pink"}


@pytest.mark.parametrize(
    "body",
    [
        pytest.param({"theme": "sepia"}, id="unknown-theme"),
        pytest.param({"accent": "#3DBE6A"}, id="color-not-a-name"),
        pytest.param({"units": "imperial"}, id="unknown-units"),
        pytest.param({"theme": None}, id="null"),
        pytest.param({"theme": "light", "user_id": str(uuid4())}, id="unknown-field"),
    ],
)
def test_invalid_body_is_422_and_saves_nothing(client, auth_headers, session, body) -> None:
    user = uuid4()

    response = client.patch(URL, json=body, headers=auth_headers(user))

    assert response.status_code == 422
    assert session.get(UserSettings, user) is None


def test_two_first_saves_at_once_keep_both_changes(session: Session, monkeypatch) -> None:
    """Both requests see no row. The slower one must not fail or undo the other."""
    user = uuid4()
    real_get = settings_repo.get
    calls = 0

    def get_before_the_other_request_saves(session: Session, user_id: UUID):
        nonlocal calls
        calls += 1
        if calls > 1:
            return real_get(session, user_id)
        session.add(UserSettings(user_id=user_id, accent=AccentColor.BLUE))
        session.commit()
        session.expunge_all()
        return None

    monkeypatch.setattr(settings_repo, "get", get_before_the_other_request_saves)

    saved = settings_service.update_settings(session, user, UserSettingsUpdate(theme="light"))

    assert (saved.theme, saved.accent) == ("light", "blue")
