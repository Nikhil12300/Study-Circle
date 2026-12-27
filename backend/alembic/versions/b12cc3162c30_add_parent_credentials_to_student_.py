"""add_parent_credentials_to_student_profiles

Revision ID: b12cc3162c30
Revises: 2b8f29f3abb2
Create Date: 2026-11-08 15:25:58.924860

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


# revision identifiers, used by Alembic.
revision: str = 'b12cc3162c30'
down_revision: Union[str, Sequence[str], None] = '2b8f29f3abb2'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    conn = op.get_bind()
    insp = sa.inspect(conn)
    cols = [c['name'] for c in insp.get_columns('student_profiles')]

    with op.batch_alter_table('student_profiles', schema=None) as batch_op:
        if 'parent_user_id' not in cols:
            batch_op.add_column(sa.Column('parent_user_id', sa.Integer(), sa.ForeignKey('users.id'), nullable=True))
            batch_op.create_index('ix_student_profiles_parent_user_id', ['parent_user_id'], unique=False)
        if 'guardian_email' not in cols:
            batch_op.add_column(sa.Column('guardian_email', sa.String(length=255), nullable=True))


def downgrade() -> None:
    with op.batch_alter_table('student_profiles', schema=None) as batch_op:
        try:
            batch_op.drop_index('ix_student_profiles_parent_user_id')
        except Exception:
            pass
        batch_op.drop_column('guardian_email')
        batch_op.drop_column('parent_user_id')
