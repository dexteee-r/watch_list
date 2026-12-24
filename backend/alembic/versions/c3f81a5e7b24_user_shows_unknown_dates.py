"""user_shows : « pas de date » de début ou de fin

Revision ID: c3f81a5e7b24
Revises: b7d20c94e1f5
Create Date: 2026-12-24 20:00:00

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


revision: str = 'c3f81a5e7b24'
down_revision: Union[str, Sequence[str], None] = 'b7d20c94e1f5'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    """Upgrade schema."""
    for name in ('started_unknown', 'finished_unknown'):
        op.add_column(
            'user_shows', sa.Column(name, sa.Boolean(), server_default='false', nullable=False)
        )


def downgrade() -> None:
    """Downgrade schema."""
    op.drop_column('user_shows', 'finished_unknown')
    op.drop_column('user_shows', 'started_unknown')
