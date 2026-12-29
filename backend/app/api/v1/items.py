from typing import Annotated
from uuid import UUID

from fastapi import APIRouter, Query, status

from app.api.deps import CurrentUserDep, FoodDataProviderDep, SessionDep
from app.schemas.item import (
    AvailabilityRequest,
    ConsumeRequest,
    ItemAvailability,
    ItemCount,
    ItemCreate,
    ItemListParams,
    ItemRead,
    ItemUpdate,
)
from app.services import items as items_service

router = APIRouter(prefix="/items", tags=["items"])


@router.post("", response_model=ItemRead, status_code=status.HTTP_201_CREATED)
def create_item(
    data: ItemCreate, user: CurrentUserDep, session: SessionDep, provider: FoodDataProviderDep
) -> ItemRead:
    item = items_service.create_item(session, provider, user.id, data)
    return ItemRead.model_validate(item)


@router.get("", response_model=list[ItemRead])
def list_items(
    params: Annotated[ItemListParams, Query()], user: CurrentUserDep, session: SessionDep
) -> list[ItemRead]:
    """List the caller's items. For "use it soon", the app sends its local tomorrow:
    ?expires_by=<tomorrow>&sort=expiring (already-expired items are included)."""
    items = items_service.list_items(session, user.id, params)
    return [ItemRead.model_validate(item) for item in items]


# Must stay above /{item_id}: routes are matched in order, and "count" would otherwise be
# taken for an item id (and rejected with 422 for not being a UUID).
@router.get("/count", response_model=ItemCount)
def count_items(user: CurrentUserDep, session: SessionDep) -> ItemCount:
    """How many items the caller has, for Home's "Other Items" tile."""
    return ItemCount(total=items_service.count_items(session, user.id))


@router.post("/availability", response_model=list[ItemAvailability])
def check_availability(
    data: AvailabilityRequest, user: CurrentUserDep, session: SessionDep
) -> list[ItemAvailability]:
    """Whether the caller has what a recipe uses, one entry per item in the same order.
    Changes nothing: it's a POST only because the list doesn't fit a query string."""
    return items_service.check_availability(session, user.id, data)


@router.post(
    "/consume",
    status_code=status.HTTP_204_NO_CONTENT,
    responses={
        404: {"description": "An item doesn't exist (any more)"},
        409: {"description": "An item changed since the app loaded it"},
    },
)
def consume_items(data: ConsumeRequest, user: CurrentUserDep, session: SessionDep) -> None:
    """Subtract everything a cooked recipe used, or nothing at all if any entry fails.
    Send each item's updated_at as last loaded; after a 404 or 409, reload and ask again."""
    items_service.consume_items(session, user.id, data)


@router.get("/{item_id}", response_model=ItemRead)
def get_item(item_id: UUID, user: CurrentUserDep, session: SessionDep) -> ItemRead:
    return ItemRead.model_validate(items_service.get_item(session, user.id, item_id))


@router.patch("/{item_id}", response_model=ItemRead)
def update_item(
    item_id: UUID,
    data: ItemUpdate,
    user: CurrentUserDep,
    session: SessionDep,
    provider: FoodDataProviderDep,
) -> ItemRead:
    item = items_service.update_item(session, provider, user.id, item_id, data)
    return ItemRead.model_validate(item)


@router.delete("/{item_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_item(item_id: UUID, user: CurrentUserDep, session: SessionDep) -> None:
    items_service.delete_item(session, user.id, item_id)
