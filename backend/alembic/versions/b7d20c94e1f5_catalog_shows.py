"""catalog_shows : copie de l'index TVmaze pour la page Découvrir

Revision ID: b7d20c94e1f5
Revises: e1c4b3a07dde
Create Date: 2026-12-24 19:00:00

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa
from sqlalchemy.dialects import postgresql


revision: str = 'b7d20c94e1f5'
down_revision: Union[str, Sequence[str], None] = 'e1c4b3a07dde'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    """Upgrade schema."""
    op.create_table(
        'catalog_shows',
        sa.Column('tvmaze_id', sa.Integer(), autoincrement=False, nullable=False),
        sa.Column('name', sa.Text(), nullable=False),
        sa.Column('poster_url', sa.Text(), nullable=False),
        sa.Column('premiered', sa.Date(), nullable=True),
        sa.Column('genres', postgresql.ARRAY(sa.Text()), server_default='{}', nullable=False),
        sa.Column('type', sa.Text(), nullable=True),
        sa.Column('language', sa.Text(), nullable=True),
        sa.Column('air_status', sa.Text(), nullable=True),
        sa.Column('rating', sa.Float(), nullable=True),
        sa.Column('weight', sa.SmallInteger(), nullable=False),
        sa.Column('refreshed_at', sa.DateTime(timezone=True), nullable=False),
        sa.PrimaryKeyConstraint('tvmaze_id', name=op.f('pk_catalog_shows')),
    )


def downgrade() -> None:
    """Downgrade schema."""
    op.drop_table('catalog_shows')
