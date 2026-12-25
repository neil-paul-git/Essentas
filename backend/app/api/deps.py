"""Dependencies shared by routes: who is calling, and a DB session."""

import logging
from dataclasses import dataclass
from functools import lru_cache
from typing import Annotated
from uuid import UUID

import jwt
from fastapi import Depends, HTTPException, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from jwt.exceptions import PyJWKClientConnectionError
from sqlmodel import Session

from app.core.config import get_settings
from app.core.rate_limit import KeyedRateLimiter
from app.db.session import get_session
from app.providers.auth import TokenVerifier, get_token_verifier
from app.providers.food_data import (
    FoodDataProvider,
    PerUserFoodDataProvider,
    get_food_data_provider,
)
from app.providers.llm import LLMProvider, get_llm_provider
from app.services.errors import LimitReachedError

logger = logging.getLogger(__name__)

# auto_error=False so we return our own 401 (the default varies across FastAPI versions).
# It also adds the "Authorize" button to the /docs page.
_bearer = HTTPBearer(auto_error=False)


@dataclass(frozen=True)
class CurrentUser:
    id: UUID
    email: str | None


def _unauthorized(detail: str) -> HTTPException:
    return HTTPException(
        status.HTTP_401_UNAUTHORIZED, detail=detail, headers={"WWW-Authenticate": "Bearer"}
    )


# One limiter of each kind per process. In memory is enough here: a restart only forgets
# the last minute. Overridden in tests.
@lru_cache
def get_request_limiter() -> KeyedRateLimiter:
    return KeyedRateLimiter(get_settings().requests_per_minute, 60)


@lru_cache
def get_lookup_limiter() -> KeyedRateLimiter:
    return KeyedRateLimiter(get_settings().product_lookups_per_minute, 60)


def get_current_user(
    credentials: Annotated[HTTPAuthorizationCredentials | None, Depends(_bearer)],
    verifier: Annotated[TokenVerifier, Depends(get_token_verifier)],
    limiter: Annotated[KeyedRateLimiter, Depends(get_request_limiter)],
) -> CurrentUser:
    """Verify the token and count the request against the user's limit. Every signed-in
    route depends on this, so new routes are limited too."""
    if credentials is None:
        raise _unauthorized("Not authenticated")

    try:
        claims = verifier.verify(credentials.credentials)
    except PyJWKClientConnectionError as exc:
        # We couldn't fetch Supabase's public keys: our problem, not the caller's.
        logger.warning("Could not fetch Supabase JWKS", exc_info=True)
        raise HTTPException(
            status.HTTP_503_SERVICE_UNAVAILABLE, detail="Auth temporarily unavailable"
        ) from exc
    except jwt.PyJWTError as exc:
        raise _unauthorized("Invalid or expired token") from exc

    try:
        user_id = UUID(claims["sub"])
    except (KeyError, TypeError, ValueError) as exc:
        raise _unauthorized("Invalid token subject") from exc

    if (wait := limiter.try_acquire(user_id)) is not None:
        raise LimitReachedError("Too many requests", wait)
    return CurrentUser(id=user_id, email=claims.get("email"))


CurrentUserDep = Annotated[CurrentUser, Depends(get_current_user)]
SessionDep = Annotated[Session, Depends(get_session)]


def get_user_food_data(
    user: CurrentUserDep,
    provider: Annotated[FoodDataProvider, Depends(get_food_data_provider)],
    limiter: Annotated[KeyedRateLimiter, Depends(get_lookup_limiter)],
) -> FoodDataProvider:
    return PerUserFoodDataProvider(provider, limiter, user.id)


FoodDataProviderDep = Annotated[FoodDataProvider, Depends(get_user_food_data)]
LLMProviderDep = Annotated[LLMProvider, Depends(get_llm_provider)]
