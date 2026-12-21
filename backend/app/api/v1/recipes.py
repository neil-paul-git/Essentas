import math
from dataclasses import dataclass
from functools import lru_cache
from typing import Annotated
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, status

from app.api.deps import CurrentUserDep, LLMProviderDep, SessionDep
from app.core.config import get_settings
from app.core.rate_limit import KeyedRateLimiter
from app.schemas.recipe import RecipeRequest, RecipeSuggestions
from app.services import recipes as recipes_service
from app.services.errors import InvalidInputError

router = APIRouter(prefix="/recipes", tags=["recipes"])

_DAY = 24 * 60 * 60
_EVERYONE = "*"  # the single key of the global limiter


@dataclass(frozen=True)
class RecipeLimits:
    per_user: KeyedRateLimiter
    overall: KeyedRateLimiter  # caps total LLM spend, even across many accounts

    def acquire(self, user_id: UUID) -> None:
        """Take a slot from both limits, or raise 429 without taking any."""
        if (wait := self.per_user.try_acquire(user_id)) is not None:
            raise _too_many("You've used today's recipe suggestions", wait)
        if (wait := self.overall.try_acquire(_EVERYONE)) is not None:
            self.per_user.release(user_id)
            raise _too_many("Recipe suggestions are busy, try again later", wait)

    def release(self, user_id: UUID) -> None:
        self.per_user.release(user_id)
        self.overall.release(_EVERYONE)


@lru_cache
def get_recipe_limits() -> RecipeLimits:
    """One set of limiters per process (see KeyedRateLimiter). Overridden in tests."""
    settings = get_settings()
    return RecipeLimits(
        per_user=KeyedRateLimiter(settings.recipe_suggestions_per_day, _DAY),
        overall=KeyedRateLimiter(settings.recipe_suggestions_global_per_day, _DAY),
    )


RecipeLimitsDep = Annotated[RecipeLimits, Depends(get_recipe_limits)]


@router.post("/suggestions", response_model=RecipeSuggestions)
def suggest_recipes(
    data: RecipeRequest,
    user: CurrentUserDep,
    session: SessionDep,
    llm: LLMProviderDep,
    limits: RecipeLimitsDep,
) -> RecipeSuggestions:
    """Up to 3 recipes built from the caller's inventory. Rate limited per user (429 with
    Retry-After); 422 if there's no usable food; 503 if the LLM can't answer."""
    limits.acquire(user.id)
    try:
        return recipes_service.suggest_recipes(session, llm, user.id, data)
    except InvalidInputError:
        # Rejected before the LLM call, so nothing was spent: don't charge the user.
        # A 503 still counts, so an app retrying through an outage can't run up a bill.
        limits.release(user.id)
        raise


def _too_many(detail: str, wait_seconds: float) -> HTTPException:
    return HTTPException(
        status.HTTP_429_TOO_MANY_REQUESTS,
        detail=detail,
        headers={"Retry-After": str(math.ceil(wait_seconds))},
    )
