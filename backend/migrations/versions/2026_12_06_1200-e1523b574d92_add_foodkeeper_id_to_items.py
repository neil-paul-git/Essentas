"""add foodkeeper_id to items

Revision ID: e1523b574d92
Revises: d7b9f50952a2
Create Date: 2026-12-06 12:00:00.000000

"""
from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op


# revision identifiers, used by Alembic.
revision: str = 'e1523b574d92'
down_revision: str | Sequence[str] | None = 'd7b9f50952a2'
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    """Upgrade schema."""
    # Nullable with no default: existing items keep matching by name, and the column is
    # safe to add before the code that uses it is deployed.
    with op.batch_alter_table('items', schema=None) as batch_op:
        batch_op.add_column(sa.Column('foodkeeper_id', sa.Integer(), nullable=True))


def downgrade() -> None:
    """Downgrade schema."""
    with op.batch_alter_table('items', schema=None) as batch_op:
        batch_op.drop_column('foodkeeper_id')
