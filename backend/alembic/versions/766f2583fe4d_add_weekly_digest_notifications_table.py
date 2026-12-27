"""add_weekly_digest_notifications_table

Revision ID: 766f2583fe4d
Revises: 1dc7e3c2ebea
Create Date: 2026-11-07 23:22:54.781317

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


# revision identifiers, used by Alembic.
revision: str = '766f2583fe4d'
down_revision: Union[str, Sequence[str], None] = '1dc7e3c2ebea'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    conn = op.get_bind()
    inspector = sa.inspect(conn)
    tables = inspector.get_table_names()

    if "weekly_digest_notifications" not in tables:
        op.create_table(
            "weekly_digest_notifications",
            sa.Column("id", sa.Integer(), primary_key=True),
            sa.Column("branch_id", sa.Integer(), sa.ForeignKey("branches.id"), nullable=False, index=True),
            sa.Column("student_id", sa.Integer(), sa.ForeignKey("student_profiles.id"), nullable=False, index=True),
            sa.Column("batch_id", sa.Integer(), sa.ForeignKey("batches.id"), nullable=True, index=True),
            sa.Column("week_start", sa.Date(), nullable=False),
            sa.Column("week_end", sa.Date(), nullable=False),
            sa.Column("channel", sa.String(length=20), server_default="whatsapp", nullable=False),
            sa.Column("recipient_name", sa.String(length=120), nullable=False),
            sa.Column("recipient_phone", sa.String(length=30), nullable=False),
            sa.Column("attendance_summary", sa.String(length=120), server_default="", nullable=False),
            sa.Column("exams_summary", sa.String(length=200), server_default="", nullable=False),
            sa.Column("message_text", sa.Text(), nullable=False),
            sa.Column("status", sa.String(length=20), server_default="sent", nullable=False),
            sa.Column("sent_by_user_id", sa.Integer(), sa.ForeignKey("users.id"), nullable=False),
            sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        )


def downgrade() -> None:
    conn = op.get_bind()
    inspector = sa.inspect(conn)
    tables = inspector.get_table_names()
    if "weekly_digest_notifications" in tables:
        op.drop_table("weekly_digest_notifications")
