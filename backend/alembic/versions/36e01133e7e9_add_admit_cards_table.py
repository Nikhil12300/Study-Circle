"""add_admit_cards_table

Revision ID: 36e01133e7e9
Revises: 327ab0647684
Create Date: 2026-11-08 12:56:59.315659

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


# revision identifiers, used by Alembic.
revision: str = '36e01133e7e9'
down_revision: Union[str, Sequence[str], None] = '327ab0647684'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    conn = op.get_bind()
    insp = sa.inspect(conn)
    existing_tables = insp.get_table_names()

    if 'admit_cards' not in existing_tables:
        op.create_table(
            'admit_cards',
            sa.Column('id', sa.Integer(), primary_key=True),
            sa.Column('branch_id', sa.Integer(), sa.ForeignKey('branches.id'), nullable=False),
            sa.Column('exam_id', sa.Integer(), sa.ForeignKey('exams.id'), nullable=False),
            sa.Column('student_id', sa.Integer(), sa.ForeignKey('student_profiles.id'), nullable=False),
            sa.Column('roll_number', sa.String(length=50), nullable=False),
            sa.Column('center_name', sa.String(length=150), server_default="Study Circle Academic Campus, Ghod Dod Road, Surat", nullable=False),
            sa.Column('center_code', sa.String(length=30), server_default="SC-SUR-01", nullable=False),
            sa.Column('room_no', sa.String(length=50), server_default="Hall 1 - Room 101", nullable=False),
            sa.Column('desk_no', sa.String(length=30), server_default="D-01", nullable=False),
            sa.Column('reporting_time', sa.String(length=30), server_default="09:00 AM", nullable=False),
            sa.Column('exam_start_time', sa.String(length=30), server_default="09:30 AM", nullable=False),
            sa.Column('exam_end_time', sa.String(length=30), server_default="12:30 PM", nullable=False),
            sa.Column('status', sa.String(length=20), server_default="active", nullable=False),
            sa.Column('attendance_status', sa.String(length=30), server_default="eligible", nullable=False),
            sa.Column('attendance_percentage', sa.Float(), nullable=True),
            sa.Column('fee_clearance_status', sa.String(length=30), server_default="cleared", nullable=False),
            sa.Column('instructions', sa.Text(), nullable=True),
            sa.Column('qr_payload', sa.String(length=150), server_default="", nullable=False),
            sa.Column('created_at', sa.DateTime(timezone=True), server_default=sa.text('(CURRENT_TIMESTAMP)'), nullable=False),
            sa.Column('updated_at', sa.DateTime(timezone=True), server_default=sa.text('(CURRENT_TIMESTAMP)'), nullable=False),
            sa.UniqueConstraint('exam_id', 'student_id', name='uq_admit_card_exam_student'),
        )
        op.create_index('ix_admit_cards_branch_id', 'admit_cards', ['branch_id'])
        op.create_index('ix_admit_cards_exam_id', 'admit_cards', ['exam_id'])
        op.create_index('ix_admit_cards_student_id', 'admit_cards', ['student_id'])
        op.create_index('ix_admit_card_roll', 'admit_cards', ['roll_number'])
        op.create_index('ix_admit_card_qr', 'admit_cards', ['qr_payload'])


def downgrade() -> None:
    conn = op.get_bind()
    insp = sa.inspect(conn)
    existing_tables = insp.get_table_names()

    if 'admit_cards' in existing_tables:
        op.drop_table('admit_cards')
