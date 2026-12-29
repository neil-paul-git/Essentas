from collections.abc import Collection
from uuid import UUID

from sqlalchemy import func, or_
from sqlalchemy.orm import selectinload
from sqlmodel import Session, col, select

from app.models.item import Item
from app.models.product import Product
from app.schemas.item import ItemListParams, ItemSort

# Each sort ends with a tie-break, so items with equal values come back in a stable order.
_ORDER_BY = {
    ItemSort.NEWEST: (col(Item.added_on).desc(), col(Item.created_at).desc()),
    ItemSort.OLDEST: (col(Item.added_on).asc(), col(Item.created_at).asc()),
    ItemSort.NAME: (func.lower(Item.name), col(Item.created_at).desc()),
    ItemSort.EXPIRING: (col(Item.expires_on).asc().nulls_last(), func.lower(Item.name)),
}


def _escape_like(term: str) -> str:
    """Make % and _ literal, so searching "50%" doesn't act as a wildcard."""
    return term.replace("\\", "\\\\").replace("%", "\\%").replace("_", "\\_")


def list_for_user(session: Session, user_id: UUID, params: ItemListParams) -> list[Item]:
    # selectinload fetches all the linked products in one extra query. Without it,
    # reading item.product would run one query per item (the "N+1" problem).
    statement = (
        select(Item).where(Item.user_id == user_id).options(selectinload(Item.product))  # type: ignore[arg-type]
    )
    if params.q:
        # Outer join: items without a barcode (no product) must still be searchable.
        statement = statement.outerjoin(Product, col(Item.barcode) == col(Product.barcode))
        for term in params.q.split():
            pattern = f"%{_escape_like(term)}%"
            statement = statement.where(
                or_(
                    *(
                        column.ilike(pattern, escape="\\")
                        for column in (col(Item.name), col(Product.name), col(Product.brand))
                    )
                )
            )
    if params.location is not None:
        statement = statement.where(Item.location == params.location)
    if params.category:
        statement = statement.where(col(Item.category).in_(params.category))
    if params.expires_by is not None:
        # In SQL, NULL <= date is not true, so items with no expiry are left out.
        statement = statement.where(col(Item.expires_on) <= params.expires_by)
    statement = statement.order_by(*_ORDER_BY[params.sort])
    return list(session.exec(statement))


def count_for_user(session: Session, user_id: UUID) -> int:
    # COUNT in the database: no rows are loaded. items.user_id is indexed, so Postgres
    # only reads this user's part of the index.
    statement = select(func.count()).select_from(Item).where(Item.user_id == user_id)
    return session.exec(statement).one()


def get_for_user(session: Session, user_id: UUID, item_id: UUID) -> Item | None:
    # Filtering on user_id here (not checking afterwards) means another user's item
    # is simply "not found".
    statement = select(Item).where(Item.id == item_id, Item.user_id == user_id)
    return session.exec(statement).first()


def list_by_ids(session: Session, user_id: UUID, item_ids: Collection[UUID]) -> list[Item]:
    """The caller's items among item_ids. Others are simply missing from the result."""
    statement = select(Item).where(Item.user_id == user_id, col(Item.id).in_(item_ids))
    return list(session.exec(statement))


def lock_for_user(session: Session, user_id: UUID, item_ids: Collection[UUID]) -> list[Item]:
    """The caller's items among item_ids, locked until the transaction ends. Others are
    simply missing from the result."""
    statement = (
        select(Item)
        .where(Item.user_id == user_id, col(Item.id).in_(item_ids))
        # Always in the same order, so two requests for the same items wait for each other
        # instead of deadlocking. (SQLite, used in tests, has no FOR UPDATE and ignores it.)
        .order_by(col(Item.id))
        .with_for_update()
        # Use the locked row's values even if the session already holds an older copy.
        .execution_options(populate_existing=True)
    )
    return list(session.exec(statement))


def save_and_delete(session: Session, changed: list[Item], removed: list[Item]) -> None:
    """Save some items and delete others in one transaction: all of it, or none."""
    session.add_all(changed)
    for item in removed:
        session.delete(item)
    session.commit()


def save(session: Session, item: Item) -> Item:
    session.add(item)
    session.commit()
    session.refresh(item)
    return item


def delete(session: Session, item: Item) -> None:
    session.delete(item)
    session.commit()
