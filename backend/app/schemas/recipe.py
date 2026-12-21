"""Recipe suggestions: the API request/response, and the smaller shape the LLM fills in."""

from datetime import date
from enum import StrEnum
from typing import Annotated
from uuid import UUID

from pydantic import BaseModel, ConfigDict, Field, StringConstraints

from app.models.dietary_profile import Allergen


class RecipeMode(StrEnum):
    COOK_NOW = "cook_now"  # only what the user has, plus staples
    NEED_SOME = "need_some"  # each recipe may need 1-3 items the user doesn't have


class RecipeRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    mode: RecipeMode
    # "What are you in the mood for?" Style/cuisine/time only; the prompt treats it as data.
    request: Annotated[str, StringConstraints(strip_whitespace=True, max_length=120)] | None = None
    servings: int = Field(default=2, ge=1, le=8)
    # The app's local date, used to drop expired items. Sent by the app (like expires_by)
    # because the server's "today" in UTC can differ from the user's.
    today: date


# --- What the LLM returns ---------------------------------------------------------------
# Kept small to save output tokens: refs instead of ids, no units (the server fills in each
# item's own unit). Limits are loose on purpose: transform_schema can't pass maxLength to
# the API, so a tight limit would make one wordy step fail the whole reply.


class LLMIngredientUse(BaseModel):
    ref: str = Field(max_length=10)  # "i1", "i2", ... from the prompt
    amount_per_serving: float = Field(gt=0)


class LLMMissingIngredient(BaseModel):
    name: str = Field(max_length=100)
    amount: str = Field(max_length=50)  # free text, e.g. "1 lemon", "a handful"


class LLMRecipe(BaseModel):
    title: str = Field(max_length=120)
    description: str = Field(max_length=400)
    minutes: int = Field(ge=1, le=600)
    uses: list[LLMIngredientUse] = Field(max_length=20)
    staples: list[str] = Field(max_length=20)
    missing: list[LLMMissingIngredient] = Field(max_length=10)
    steps: list[str] = Field(max_length=15)


class LLMRecipeList(BaseModel):
    recipes: list[LLMRecipe] = Field(max_length=5)


# --- What the API returns ---------------------------------------------------------------


class RecipeItemUse(BaseModel):
    """An inventory item a recipe uses. Expiry fields let the app show its usual chip."""

    item_id: UUID
    name: str
    amount_per_serving: float  # in the item's own unit, as needed by "Cooked this"
    unit: str | None
    expires_on: date | None
    expires_on_latest: date | None
    expiry_estimated: bool
    # The user's allergens this item lists as traces: shown as a "may contain" note.
    may_contain: list[Allergen]


class MissingIngredient(BaseModel):
    name: str
    amount: str


class RecipeSuggestion(BaseModel):
    title: str
    description: str
    minutes: int
    servings: int
    uses: list[RecipeItemUse]
    staples: list[str]
    missing: list[MissingIngredient]
    steps: list[str]  # unnumbered; the app adds numbers


class RecipeSuggestions(BaseModel):
    recipes: list[RecipeSuggestion]
