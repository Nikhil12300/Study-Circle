"""add_inquiries_and_followups_table

Revision ID: a5b258d53104
Revises: 36e01133e7e9
Create Date: 2026-11-08 13:10:05.123456

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


# revision identifiers, used by Alembic.
revision: str = 'a5b258d53104'
down_revision: Union[str, Sequence[str], None] = '36e01133e7e9'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    conn = op.get_bind()
    insp = sa.inspect(conn)
    existing_tables = insp.get_table_names()

    if 'student_inquiries' not in existing_tables:
        op.create_table(
            'student_inquiries',
            sa.Column('id', sa.Integer(), primary_key=True),
            sa.Column('branch_id', sa.Integer(), sa.ForeignKey('branches.id'), nullable=False),
            sa.Column('student_name', sa.String(length=100), nullable=False),
            sa.Column('guardian_name', sa.String(length=100), nullable=False),
            sa.Column('phone', sa.String(length=20), nullable=False),
            sa.Column('email', sa.String(length=100), nullable=True),
            sa.Column('current_school', sa.String(length=120), server_default="", nullable=False),
            sa.Column('class_level', sa.String(length=20), nullable=False),
            sa.Column('target_stream', sa.String(length=80), server_default="CBSE Board Excellence", nullable=False),
            sa.Column('source', sa.String(length=50), server_default="walk_in", nullable=False),
            sa.Column('status', sa.String(length=30), server_default="new", nullable=False),
            sa.Column('loss_reason', sa.String(length=150), nullable=True),
            sa.Column('counselor_id', sa.Integer(), sa.ForeignKey('users.id'), nullable=True),
            sa.Column('demo_batch_id', sa.Integer(), sa.ForeignKey('batches.id'), nullable=True),
            sa.Column('demo_date', sa.Date(), nullable=True),
            sa.Column('next_followup_date', sa.Date(), nullable=True),
            sa.Column('notes', sa.Text(), nullable=True),
            sa.Column('converted_student_id', sa.Integer(), sa.ForeignKey('student_profiles.id'), nullable=True),
            sa.Column('created_at', sa.DateTime(timezone=True), server_default=sa.text('(CURRENT_TIMESTAMP)'), nullable=False),
            sa.Column('updated_at', sa.DateTime(timezone=True), server_default=sa.text('(CURRENT_TIMESTAMP)'), nullable=False),
        )
        op.create_index('ix_inquiry_branch_status', 'student_inquiries', ['branch_id', 'status'])
        op.create_index('ix_inquiry_phone', 'student_inquiries', ['phone'])
        op.create_index('ix_inquiry_next_followup', 'student_inquiries', ['next_followup_date'])

    if 'inquiry_followups' not in existing_tables:
        op.create_table(
            'inquiry_followups',
            sa.Column('id', sa.Integer(), primary_key=True),
            sa.Column('inquiry_id', sa.Integer(), sa.ForeignKey('student_inquiries.id', ondelete='CASCADE'), nullable=False),
            sa.Column('counselor_id', sa.Integer(), sa.ForeignKey('users.id'), nullable=False),
            sa.Column('interaction_type', sa.String(length=30), server_default="phone_call", nullable=False),
            sa.Column('notes', sa.Text(), nullable=False),
            sa.Column('outcome', sa.String(length=50), server_default="Follow-up logged", nullable=False),
            sa.Column('next_followup_date', sa.Date(), nullable=True),
            sa.Column('created_at', sa.DateTime(timezone=True), server_default=sa.text('(CURRENT_TIMESTAMP)'), nullable=False),
        )
        op.create_index('ix_followup_inquiry', 'inquiry_followups', ['inquiry_id'])


def downgrade() -> None:
    conn = op.get_bind()
    insp = sa.inspect(conn)
    existing_tables = insp.get_table_names()

    if 'inquiry_followups' in existing_tables:
        op.drop_table('inquiry_followups')
    if 'student_inquiries' in existing_tables:
        op.drop_table('student_inquiries')
