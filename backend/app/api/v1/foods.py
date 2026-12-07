from typing import Annotated

from fastapi import APIRouter, Depends, Query

from app.api.deps import get_current_user
from app.schemas.spoilage import FoodKeeperFood
from app.services import food_search

router = APIRouter(prefix="/foods", tags=["foods"], dependencies=[Depends(get_current_user)])


@router.get("", response_model=list[FoodKeeperFood])
def search_foods(
    q: Annotated[str, Query(min_length=2, max_length=100)],
    limit: Annotated[int, Query(ge=1, le=20)] = 8,
) -> list[FoodKeeperFood]:
    """FoodKeeper foods matching what the user has typed so far, best first.
    Several foods can share a name ("Cheese"); the subtitle tells them apart."""
    return [
        FoodKeeperFood(id=f.id, name=f.name, subtitle=f.subtitle, category=f.category)
        for f in food_search.suggest_foods(q, limit)
    ]
