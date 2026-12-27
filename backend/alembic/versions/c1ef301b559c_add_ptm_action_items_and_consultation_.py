"""add ptm_action_items and consultation columns to ptm_slots

Revision ID: c1ef301b559c
Revises: 766f2583fe4d
Create Date: 2026-11-08 12:25:13.511874

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


# revision identifiers, used by Alembic.
revision: str = 'c1ef301b559c'
down_revision: Union[str, Sequence[str], None] = '766f2583fe4d'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    """Upgrade schema."""
    conn = op.get_bind()
    insp = sa.inspect(conn)

    # Check columns in ptm_slots
    existing_cols = {c['name'] for c in insp.get_columns('ptm_slots')}
    with op.batch_alter_table('ptm_slots', schema=None) as batch_op:
        if 'strengths' not in existing_cols:
            batch_op.add_column(sa.Column('strengths', sa.Text(), nullable=True))
        if 'areas_of_improvement' not in existing_cols:
            batch_op.add_column(sa.Column('areas_of_improvement', sa.Text(), nullable=True))
        if 'parent_commitments' not in existing_cols:
            batch_op.add_column(sa.Column('parent_commitments', sa.Text(), nullable=True))
        if 'follow_up_date' not in existing_cols:
            batch_op.add_column(sa.Column('follow_up_date', sa.Date(), nullable=True))
        if 'alignment_rating' not in existing_cols:
            batch_op.add_column(sa.Column('alignment_rating', sa.Integer(), nullable=True))
        if 'summary_sent_at' not in existing_cols:
            batch_op.add_column(sa.Column('summary_sent_at', sa.DateTime(timezone=True), nullable=True))

    existing_tables = set(insp.get_table_names())
    if 'ptm_action_items' not in existing_tables:
        op.create_table(
            'ptm_action_items',
            sa.Column('id', sa.Integer(), nullable=False),
            sa.Column('slot_id', sa.Integer(), nullable=False),
            sa.Column('student_id', sa.Integer(), nullable=False),
            sa.Column('faculty_id', sa.Integer(), nullable=False),
            sa.Column('branch_id', sa.Integer(), nullable=False),
            sa.Column('title', sa.String(length=200), nullable=False),
            sa.Column('description', sa.Text(), nullable=True),
            sa.Column('category', sa.String(length=50), nullable=False, server_default='academic'),
            sa.Column('assigned_to', sa.String(length=50), nullable=False, server_default='student'),
            sa.Column('priority', sa.String(length=20), nullable=False, server_default='medium'),
            sa.Column('due_date', sa.Date(), nullable=True),
            sa.Column('status', sa.String(length=20), nullable=False, server_default='pending'),
            sa.Column('completed_at', sa.DateTime(timezone=True), nullable=True),
            sa.Column('completion_remarks', sa.Text(), nullable=True),
            sa.Column('created_at', sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()),
            sa.ForeignKeyConstraint(['branch_id'], ['branches.id']),
            sa.ForeignKeyConstraint(['faculty_id'], ['users.id'], ondelete='CASCADE'),
            sa.ForeignKeyConstraint(['slot_id'], ['ptm_slots.id'], ondelete='CASCADE'),
            sa.ForeignKeyConstraint(['student_id'], ['student_profiles.id'], ondelete='CASCADE'),
            sa.PrimaryKeyConstraint('id'),
        )
        with op.batch_alter_table('ptm_action_items', schema=None) as batch_op:
            batch_op.create_index('ix_ptm_action_slot', ['slot_id'])
            batch_op.create_index('ix_ptm_action_student', ['student_id'])
            batch_op.create_index('ix_ptm_action_faculty', ['faculty_id'])
            batch_op.create_index('ix_ptm_action_status', ['status'])


def downgrade() -> None:
    """Downgrade schema."""
    op.drop_table('ptm_action_items')
    with op.batch_alter_table('ptm_slots', schema=None) as batch_op:
        batch_op.drop_column('summary_sent_at')
        batch_op.drop_column('alignment_rating')
        batch_op.drop_column('follow_up_date')
        batch_op.drop_column('parent_commitments')
        batch_op.drop_column('areas_of_improvement')
        batch_op.drop_column('strengths')
