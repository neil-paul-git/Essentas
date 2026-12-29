from datetime import date, datetime, timedelta
from enum import StrEnum
from typing import Annotated, Any, Self
from uuid import UUID

from pydantic import (
    AfterValidator,
    BaseModel,
    ConfigDict,
    Field,
    StringConstraints,
    field_validator,
    model_validator,
)

from app.models.item import Category, Location
from app.schemas.product import BARCODE_PATTERN
from app.schemas.text import NoNullCharacter
from app.services.units import UnitSystem

Name = Annotated[
    str,
    StringConstraints(strip_whitespace=True, min_length=1, max_length=200),
    NoNullCharacter,
]
Unit = Annotated[
    str,
    StringConstraints(strip_whitespace=True, min_length=1, max_length=20),
    NoNullCharacter,
]
SearchText = Annotated[
    str, StringConstraints(strip_whitespace=True, max_length=100), NoNullCharacter
]
Barcode = Annotated[str, StringConstraints(pattern=BARCODE_PATTERN)]
# float, not Decimal: Pydantic serializes Decimal as a JSON *string* ("1.5"), which is
# awkward for the mobile app, and kitchen quantities don't need exact decimal maths.
Quantity = Annotated[float, Field(gt=0, le=100_000)]
# Checked against the FoodKeeper data in the service; here only the shape.
FoodKeeperId = Annotated[int, Field(ge=1)]


def _not_in_the_future(value: date) -> date:
    # One day of slack: the server runs in UTC, and it may already be tomorrow for the user.
    if value > date.today() + timedelta(days=1):
        raise ValueError("can't be in the future")
    return value


# Estimates add up to several years to this date, so one near year 9999 would overflow.
AddedOn = Annotated[date, AfterValidator(_not_in_the_future)]


class ItemCreate(BaseModel):
    # Reject unknown fields, so a typo like "expiry" fails loudly and a client can't
    # smuggle in fields such as user_id.
    model_config = ConfigDict(extra="forbid")

    name: Name | None = None  # filled from the product when a barcode is given
    location: Location
    category: Category | None = None  # worked out from the name/product when omitted
    quantity: Quantity = 1
    unit: Unit | None = None
    added_on: AddedOn = Field(default_factory=date.today)
    expires_on: date | None = None
    barcode: Barcode | None = None
    foodkeeper_id: FoodKeeperId | None = None  # the food picked from GET /foods

    @model_validator(mode="after")
    def _name_or_barcode(self) -> Self:
        if self.name is None and self.barcode is None:
            raise ValueError("name is required unless a barcode is given")
        return self


class ItemUpdate(BaseModel):
    """PATCH body. Only fields present in the request are changed."""

    model_config = ConfigDict(extra="forbid")

    name: Name | None = None
    location: Location | None = None
    category: Category | None = None
    quantity: Quantity | None = None
    unit: Unit | None = None
    added_on: AddedOn | None = None
    expires_on: date | None = None
    barcode: Barcode | None = None  # null unlinks the product
    # null unlinks the food. Changing the name without sending this also unlinks it.
    foodkeeper_id: FoodKeeperId | None = None

    @model_validator(mode="after")
    def _required_fields_not_null(self) -> Self:
        # "Field omitted" means "leave it alone"; an explicit null is only allowed for
        # columns that may be empty (unit, expires_on, barcode).
        for field in ("name", "location", "category", "quantity", "added_on"):
            if field in self.model_fields_set and getattr(self, field) is None:
                raise ValueError(f"{field} cannot be null")
        return self


class ItemUse(BaseModel):
    """How much of one item was used, in the item's own unit."""

    model_config = ConfigDict(extra="forbid")

    item_id: UUID
    amount: Quantity
    # The item's updated_at when the app loaded it. If the item has changed since, nothing
    # is subtracted, so repeating a request that did go through can't subtract twice.
    updated_at: datetime


class ConsumeRequest(BaseModel):
    """POST /items/consume body: everything a cooked recipe used."""

    model_config = ConfigDict(extra="forbid")

    # A recipe uses at most 20 items (LLMRecipe.uses).
    items: list[ItemUse] = Field(min_length=1, max_length=20)

    @model_validator(mode="after")
    def _each_item_once(self) -> Self:
        if len({use.item_id for use in self.items}) != len(self.items):
            raise ValueError("each item can only be listed once")
        return self


class ItemNeed(BaseModel):
    """How much of one item a recipe needs, as the recipe writes it."""

    model_config = ConfigDict(extra="forbid")

    item_id: UUID
    # For all servings together. The limit only keeps conversions finite: it's far above
    # Quantity's, because a recipe may ask for more than anyone can have.
    amount: Annotated[float, Field(gt=0, le=1_000_000_000)]
    unit: Annotated[str, StringConstraints(max_length=20), NoNullCharacter]  # "" is a count


class AvailabilityRequest(BaseModel):
    """POST /items/availability body: the items a recipe uses."""

    model_config = ConfigDict(extra="forbid")

    items: list[ItemNeed] = Field(min_length=1, max_length=20)
    units: UnitSystem = UnitSystem.US  # what the recipe's "cup" and "tbsp" mean

    @model_validator(mode="after")
    def _each_item_once(self) -> Self:
        if len({need.item_id for need in self.items}) != len(self.items):
            raise ValueError("each item can only be listed once")
        return self


class AvailabilityStatus(StrEnum):
    ENOUGH = "enough"
    LOW = "low"  # less than needed, but close enough to cook with
    SHORT = "short"  # too little to cook with
    GONE = "gone"  # not in the kitchen (any more)
    UNCLEAR = "unclear"  # there is some, but its unit can't be compared ("cup" and "bag")


class ItemOnHand(BaseModel):
    """The item as it is now, with what POST /items/consume needs."""

    model_config = ConfigDict(from_attributes=True)

    name: str
    quantity: float
    unit: str | None
    updated_at: datetime


class ItemAvailability(BaseModel):
    item_id: UUID
    status: AvailabilityStatus
    needed: float | None  # in the item's own unit; None when gone or unclear
    item: ItemOnHand | None  # None when gone


class ItemSort(StrEnum):
    NEWEST = "newest"  # most recently added first
    OLDEST = "oldest"
    NAME = "name"  # A-Z, ignoring case
    EXPIRING = "expiring"  # soonest expiry first, items with no expiry last


class ItemListParams(BaseModel):
    """Query parameters for GET /items. Filters are optional and combine with AND, so the
    app can mix them freely: ?location=fridge&expires_by=2026-11-11&sort=name"""

    # Reject unknown parameters, so a typo like ?sortt=name fails instead of being ignored.
    model_config = ConfigDict(extra="forbid")

    # Words to find in the item's name or its product's name/brand; every word must match.
    q: SearchText | None = None
    location: Location | None = None
    # Repeat to match any of several: ?category=fruit&category=vegetables
    category: list[Category] | None = None
    # On or before this date, so already-expired items are included. The app sends a date
    # (e.g. its local tomorrow for "use it soon") rather than a day count, because the
    # server's "today" in UTC can differ from the user's.
    expires_by: date | None = None
    sort: ItemSort = ItemSort.NEWEST


class ItemCount(BaseModel):
    total: int


class ProductSummary(BaseModel):
    """The bits of a product the inventory screen needs."""

    model_config = ConfigDict(from_attributes=True)

    name: str | None
    brand: str | None
    image_url: str | None


class ItemRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    name: str
    location: Location
    category: Category
    quantity: float
    unit: str | None
    added_on: date
    stored_since: date | None  # set by the server when the item changes location
    expires_on: date | None  # for an estimate, the early end of the range
    expiry_estimated: bool  # set by the server; clients can't send it
    expires_on_latest: date | None  # late end of an estimate; None for confirmed dates
    created_at: datetime
    updated_at: datetime
    barcode: str | None
    foodkeeper_id: int | None
    product: ProductSummary | None

    @field_validator("product", mode="before")
    @classmethod
    def _hide_cached_misses(cls, value: Any) -> Any:
        # A linked products row with found=False only records "OFF doesn't know this";
        # there's nothing useful to show.
        if value is not None and getattr(value, "found", True) is False:
            return None
        return value
