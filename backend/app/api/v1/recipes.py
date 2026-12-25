from typing import Annotated

from fastapi import APIRouter, Depends

from app.api.deps import CurrentUserDep, LLMProviderDep, SessionDep
from app.core.config import get_settings
from app.schemas.recipe import RecipeRequest, RecipeSuggestions
from app.services import recipes as recipes_service
from app.services.recipe_limits import RecipeLimits

router = APIRouter(prefix="/recipes", tags=["recipes"])


def get_recipe_limits() -> RecipeLimits:
    """Overridden in tests."""
    settings = get_settings()
    return RecipeLimits(
        per_user=settings.recipe_suggestions_per_day,
        overall=settings.recipe_suggestions_global_per_day,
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
    """Up to 3 recipes built from the caller's inventory. Limited per user and day (429 with
    Retry-After); 422 if there's no usable food; 503 if the LLM can't answer."""
    return recipes_service.suggest_recipes(session, llm, user.id, limits, data)
