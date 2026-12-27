"""add_study_materials_vault

Revision ID: 2b8f29f3abb2
Revises: a5b258d53104
Create Date: 2026-11-08 13:28:07.123456

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


# revision identifiers, used by Alembic.
revision: str = '2b8f29f3abb2'
down_revision: Union[str, Sequence[str], None] = 'a5b258d53104'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    conn = op.get_bind()
    insp = sa.inspect(conn)
    existing_tables = insp.get_table_names()

    if 'study_materials' not in existing_tables:
        op.create_table(
            'study_materials',
            sa.Column('id', sa.Integer(), primary_key=True),
            sa.Column('branch_id', sa.Integer(), sa.ForeignKey('branches.id'), nullable=False),
            sa.Column('batch_id', sa.Integer(), sa.ForeignKey('batches.id'), nullable=True),
            sa.Column('class_level', sa.String(length=20), nullable=False),
            sa.Column('subject', sa.String(length=80), nullable=False),
            sa.Column('chapter_number', sa.Integer(), server_default="1", nullable=False),
            sa.Column('chapter_title', sa.String(length=150), nullable=False),
            sa.Column('title', sa.String(length=180), nullable=False),
            sa.Column('material_type', sa.String(length=40), server_default="revision_notes", nullable=False),
            sa.Column('description', sa.Text(), nullable=True),
            sa.Column('file_url', sa.String(length=255), nullable=False),
            sa.Column('file_type', sa.String(length=20), server_default="pdf", nullable=False),
            sa.Column('file_size_bytes', sa.Integer(), nullable=True),
            sa.Column('video_duration_minutes', sa.Integer(), nullable=True),
            sa.Column('status', sa.String(length=20), server_default="published", nullable=False),
            sa.Column('downloads_count', sa.Integer(), server_default="0", nullable=False),
            sa.Column('views_count', sa.Integer(), server_default="0", nullable=False),
            sa.Column('uploaded_by', sa.Integer(), sa.ForeignKey('users.id'), nullable=False),
            sa.Column('created_at', sa.DateTime(timezone=True), server_default=sa.text('(CURRENT_TIMESTAMP)'), nullable=False),
            sa.Column('updated_at', sa.DateTime(timezone=True), server_default=sa.text('(CURRENT_TIMESTAMP)'), nullable=False),
        )
        op.create_index('ix_sm_branch_class_sub', 'study_materials', ['branch_id', 'class_level', 'subject'])
        op.create_index('ix_sm_batch', 'study_materials', ['batch_id'])
        op.create_index('ix_sm_type', 'study_materials', ['material_type'])

    if 'study_material_access_logs' not in existing_tables:
        op.create_table(
            'study_material_access_logs',
            sa.Column('id', sa.Integer(), primary_key=True),
            sa.Column('material_id', sa.Integer(), sa.ForeignKey('study_materials.id', ondelete='CASCADE'), nullable=False),
            sa.Column('student_id', sa.Integer(), sa.ForeignKey('student_profiles.id'), nullable=False),
            sa.Column('action', sa.String(length=20), server_default="view", nullable=False),
            sa.Column('created_at', sa.DateTime(timezone=True), server_default=sa.text('(CURRENT_TIMESTAMP)'), nullable=False),
        )
        op.create_index('ix_sm_log_material_student', 'study_material_access_logs', ['material_id', 'student_id'])
        op.create_index('ix_sm_log_student', 'study_material_access_logs', ['student_id'])


def downgrade() -> None:
    conn = op.get_bind()
    insp = sa.inspect(conn)
    existing_tables = insp.get_table_names()

    if 'study_material_access_logs' in existing_tables:
        op.drop_table('study_material_access_logs')
    if 'study_materials' in existing_tables:
        op.drop_table('study_materials')
