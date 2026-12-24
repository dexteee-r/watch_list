"""user_shows : marque « à revoir »

Revision ID: d92b6f0c4a18
Revises: c3f81a5e7b24
Create Date: 2026-12-24 20:30:00

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


revision: str = 'd92b6f0c4a18'
down_revision: Union[str, Sequence[str], None] = 'c3f81a5e7b24'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    """Upgrade schema."""
    op.add_column(
        'user_shows', sa.Column('rewatch', sa.Boolean(), server_default='false', nullable=False)
    )


def downgrade() -> None:
    """Downgrade schema."""
    op.drop_column('user_shows', 'rewatch')
