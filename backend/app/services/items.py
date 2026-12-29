from datetime import date
from uuid import UUID

from sqlmodel import Session

from app.core.time import utcnow
from app.models.item import Category, Item
from app.providers.food_data import FoodDataProvider
from app.repositories import items as items_repo
from app.repositories import products as products_repo
from app.schemas.item import (
    AvailabilityRequest,
    AvailabilityStatus,
    ConsumeRequest,
    ItemAvailability,
    ItemCreate,
    ItemListParams,
    ItemOnHand,
    ItemUpdate,
)
from app.services import categories
from app.services import products as products_service
from app.services import spoilage as spoilage_service
from app.services.errors import (
    ConflictError,
    InvalidInputError,
    LimitReachedError,
    NotFoundError,
    ServiceUnavailableError,
)
from app.services.units import convert

# Far more than a real kitchen holds. Stops one account from filling the database, and
# bounds GET /items, which returns everything. Two adds at the same moment can go one
# over, which is harmless.
MAX_ITEMS_PER_USER = 1000

# The app shows quantities with 2 decimals, so "all of it" can be off by a rounding step.
QUANTITY_DECIMALS = 2
ROUNDING_SLACK = 0.01

# Shares of what a recipe needs. Under the first it can't be cooked; the second absorbs
# rounding, such as 3 x 0.33 lb of a 1 lb pack (like CAP_TOLERANCE in services/recipes).
MIN_SHARE_TO_COOK = 0.75
ENOUGH_SHARE = 0.98


def create_item(
    session: Session, provider: FoodDataProvider, user_id: UUID, data: ItemCreate
) -> Item:
    if items_repo.count_for_user(session, user_id) >= MAX_ITEMS_PER_USER:
        raise ConflictError(f"You already have {MAX_ITEMS_PER_USER} items. Remove some to add more")
    values = data.model_dump()

    if data.barcode is not None:
        # The foreign key needs a products row first. Usually a cache hit, because the
        # app looked the barcode up right after scanning it.
        try:
            product = products_service.get_or_fetch(session, provider, data.barcode)
        except (ServiceUnavailableError, LimitReachedError):
            if values["name"] is None:
                raise  # nothing to call the item
            # The user typed a name, so a failed lookup shouldn't cost them the item. Save
            # it without the barcode, like one added by hand.
            values["barcode"] = None
        else:
            if values["name"] is None and product.found:
                values["name"] = product.name

    if values["name"] is None:
        raise InvalidInputError("name is required: the product has no name on record")
    _check_food_id(data.foodkeeper_id)

    # user_id comes from the verified token, never from the request body.
    item = Item(**values, user_id=user_id)
    fill_expiry, fill_category = item.expires_on is None, data.category is None
    if fill_expiry or fill_category:
        match = _match_food(session, item)
        if fill_expiry:
            _set_estimated_expiry(item, match)
        if fill_category:
            _set_category(session, item, match)
    return items_repo.save(session, item)


# Fields the FoodKeeper estimate depends on: changing one makes an old estimate stale.
_ESTIMATE_INPUTS = frozenset({"name", "location", "added_on", "barcode", "foodkeeper_id"})
# The category only depends on what the food is, not where or since when it's stored.
_CATEGORY_INPUTS = frozenset({"name", "barcode", "foodkeeper_id"})


def _check_food_id(food_id: int | None) -> None:
    if food_id is not None and spoilage_service.get_food(food_id) is None:
        raise InvalidInputError(f"foodkeeper_id {food_id} is not a FoodKeeper food")


def _match_food(session: Session, item: Item) -> spoilage_service.SpoilageEstimate | None:
    """One FoodKeeper match feeds both the expiry estimate and the category."""
    return spoilage_service.estimate_for(
        session,
        item.name,
        item.location,
        item.stored_since or item.added_on,
        item.barcode,
        item.foodkeeper_id,
    )


def _set_estimated_expiry(item: Item, result: spoilage_service.SpoilageEstimate | None) -> None:
    """Set (or replace) a FoodKeeper estimate. Clears the expiry if no food matches or
    FoodKeeper only has a note for this location (e.g. "Not Recommended")."""
    found = result is not None and result.expires_on is not None
    item.expires_on = result.expires_on if found else None
    item.expires_on_latest = result.expires_on_latest if found else None
    item.expiry_estimated = found


def _set_category(
    session: Session, item: Item, result: spoilage_service.SpoilageEstimate | None
) -> None:
    category = categories.from_foodkeeper(result.category if result else None)
    # The product was just read by the estimate, so this is usually served from the
    # session without another query.
    product = products_repo.get(session, item.barcode) if item.barcode else None
    if product is not None and product.found:
        # A FoodKeeper match on a name is trustworthy; one found only through a category
        # tag's text is not ("sodas" matches Baking soda). Prefer our direct tag mapping.
        # A food the user picked is trusted like a name match. No category means only the
        # general "Canned goods" entry matched, which doesn't say what the food is.
        picked = result is not None and result.food.id == item.foodkeeper_id
        weak_match = not picked and (
            result is None
            or result.category is None
            or result.matched_text not in (item.name, product.name)
        )
        from_tags = categories.from_off_tags(product.categories)
        if weak_match and from_tags is not Category.OTHER:
            category = from_tags
    item.category = category


def list_items(session: Session, user_id: UUID, params: ItemListParams) -> list[Item]:
    return items_repo.list_for_user(session, user_id, params)


def count_items(session: Session, user_id: UUID) -> int:
    return items_repo.count_for_user(session, user_id)


def get_item(session: Session, user_id: UUID, item_id: UUID) -> Item:
    item = items_repo.get_for_user(session, user_id, item_id)
    if item is None:
        raise NotFoundError("Item")
    return item


def update_item(
    session: Session,
    provider: FoodDataProvider,
    user_id: UUID,
    item_id: UUID,
    data: ItemUpdate,
) -> Item:
    item = get_item(session, user_id, item_id)
    changes = data.model_dump(exclude_unset=True)

    if changes.get("barcode") is not None:
        products_service.get_or_fetch(session, provider, changes["barcode"])
    _check_food_id(changes.get("foodkeeper_id"))

    # The picked food described the old name. A new name without a new pick ("Milk" ->
    # "Chicken thighs") falls back to name matching; the app resends the ID to keep it.
    if "name" in changes and changes["name"] != item.name and "foodkeeper_id" not in changes:
        changes["foodkeeper_id"] = None

    # Compare against the stored values, so re-sending an unchanged field is a no-op.
    changed = {field for field in changes if changes[field] != getattr(item, field)}
    if "location" in changed:
        changes["stored_since"] = date.today()

    if "expires_on" in changes:
        # A date from the client is confirmed; null clears the expiry. Either way any
        # earlier estimate no longer applies.
        changes["expiry_estimated"] = False
        changes["expires_on_latest"] = None

    # Never overwrite a confirmed date. An empty expiry counts as re-estimable, so fixing
    # a misspelt name can produce a first estimate.
    is_confirmed = item.expires_on is not None and not item.expiry_estimated
    reestimate = (
        bool(changed & _ESTIMATE_INPUTS) and "expires_on" not in changes and not is_confirmed
    )
    # A category the client sends wins; otherwise a new name or barcode re-derives it.
    recategorize = bool(changed & _CATEGORY_INPUTS) and "category" not in changes

    item.sqlmodel_update(changes)
    if reestimate or recategorize:
        match = _match_food(session, item)
        if reestimate:
            _set_estimated_expiry(item, match)
        if recategorize:
            _set_category(session, item, match)
    item.updated_at = utcnow()
    return items_repo.save(session, item)


def delete_item(session: Session, user_id: UUID, item_id: UUID) -> None:
    items_repo.delete(session, get_item(session, user_id, item_id))


def check_availability(
    session: Session, user_id: UUID, data: AvailabilityRequest
) -> list[ItemAvailability]:
    """Whether the kitchen still covers what a recipe uses, in the order asked. Plain
    arithmetic: units that don't convert are "unclear", never guessed."""
    needs = data.items
    found = items_repo.list_by_ids(session, user_id, [need.item_id for need in needs])
    by_id = {item.id: item for item in found}
    result = []
    for need in needs:
        item = by_id.get(need.item_id)
        needed = convert(need.amount, need.unit, item.unit, data.units) if item else None
        result.append(
            ItemAvailability(
                item_id=need.item_id,
                status=_availability(item, needed),
                needed=needed,
                item=ItemOnHand.model_validate(item) if item else None,
            )
        )
    return result


def _availability(item: Item | None, needed: float | None) -> AvailabilityStatus:
    if item is None:
        return AvailabilityStatus.GONE
    if needed is None:
        return AvailabilityStatus.UNCLEAR
    # The tiny extra keeps float noise from a conversion from failing an exact 75%.
    share = item.quantity / needed + 1e-9
    if share < MIN_SHARE_TO_COOK:
        return AvailabilityStatus.SHORT
    return AvailabilityStatus.LOW if share < ENOUGH_SHARE else AvailabilityStatus.ENOUGH


def consume_items(session: Session, user_id: UUID, data: ConsumeRequest) -> None:
    """Subtract what a cooked recipe used. An item that reaches 0 is removed. Every check
    runs before the first change, so one bad entry means nothing is subtracted."""
    items = items_repo.lock_for_user(session, user_id, [use.item_id for use in data.items])
    uses = {use.item_id: use for use in data.items}
    if len(items) < len(uses):
        raise NotFoundError("Item")
    if any(item.updated_at != uses[item.id].updated_at for item in items):
        raise ConflictError("Your food changed since this was opened")
    for item in items:
        if uses[item.id].amount > item.quantity + ROUNDING_SLACK:
            raise InvalidInputError(f"You only have {item.quantity:g} of {item.name}")

    changed, removed = [], []
    for item in items:
        # Rounded so 0.3 - 0.1 doesn't leave 0.19999999999999998 behind.
        left = round(item.quantity - uses[item.id].amount, QUANTITY_DECIMALS)
        if left <= 0:
            removed.append(item)
            continue
        item.quantity = left
        item.updated_at = utcnow()
        changed.append(item)
    items_repo.save_and_delete(session, changed, removed)
