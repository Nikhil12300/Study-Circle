"""add post_dated_cheques and installment columns to fee_invoices

Revision ID: 327ab0647684
Revises: c1ef301b559c
Create Date: 2026-11-08 12:43:24.646680

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


# revision identifiers, used by Alembic.
revision: str = '327ab0647684'
down_revision: Union[str, Sequence[str], None] = 'c1ef301b559c'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    """Upgrade schema."""
    conn = op.get_bind()
    insp = sa.inspect(conn)

    existing_cols = {c['name'] for c in insp.get_columns('fee_invoices')}
    with op.batch_alter_table('fee_invoices', schema=None) as batch_op:
        if 'installment_no' not in existing_cols:
            batch_op.add_column(sa.Column('installment_no', sa.Integer(), nullable=True))
        if 'total_installments' not in existing_cols:
            batch_op.add_column(sa.Column('total_installments', sa.Integer(), nullable=True))
        if 'plan_name' not in existing_cols:
            batch_op.add_column(sa.Column('plan_name', sa.String(length=120), nullable=True))
        if 'is_pdc_backed' not in existing_cols:
            batch_op.add_column(sa.Column('is_pdc_backed', sa.Boolean(), nullable=False, server_default=sa.text('0')))

    existing_tables = set(insp.get_table_names())
    if 'post_dated_cheques' not in existing_tables:
        op.create_table(
            'post_dated_cheques',
            sa.Column('id', sa.Integer(), nullable=False),
            sa.Column('branch_id', sa.Integer(), nullable=False),
            sa.Column('student_id', sa.Integer(), nullable=False),
            sa.Column('invoice_id', sa.Integer(), nullable=True),
            sa.Column('payment_id', sa.Integer(), nullable=True),
            sa.Column('cheque_number', sa.String(length=40), nullable=False),
            sa.Column('bank_name', sa.String(length=100), nullable=False),
            sa.Column('bank_branch', sa.String(length=100), nullable=False, server_default='Surat'),
            sa.Column('cheque_date', sa.Date(), nullable=False),
            sa.Column('amount', sa.Integer(), nullable=False),
            sa.Column('account_holder', sa.String(length=120), nullable=False),
            sa.Column('status', sa.String(length=20), nullable=False, server_default='in_hand'),
            sa.Column('deposited_on', sa.Date(), nullable=True),
            sa.Column('cleared_on', sa.Date(), nullable=True),
            sa.Column('bounced_on', sa.Date(), nullable=True),
            sa.Column('bounce_reason', sa.String(length=200), nullable=True),
            sa.Column('bounce_charge', sa.Integer(), nullable=False, server_default='0'),
            sa.Column('received_by', sa.Integer(), nullable=False),
            sa.Column('notes', sa.Text(), nullable=True),
            sa.Column('created_at', sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()),
            sa.ForeignKeyConstraint(['branch_id'], ['branches.id']),
            sa.ForeignKeyConstraint(['invoice_id'], ['fee_invoices.id']),
            sa.ForeignKeyConstraint(['payment_id'], ['fee_payments.id']),
            sa.ForeignKeyConstraint(['received_by'], ['users.id']),
            sa.ForeignKeyConstraint(['student_id'], ['student_profiles.id']),
            sa.PrimaryKeyConstraint('id'),
        )
        with op.batch_alter_table('post_dated_cheques', schema=None) as batch_op:
            batch_op.create_index('ix_pdc_branch_status', ['branch_id', 'status'])
            batch_op.create_index('ix_pdc_cheque_date', ['cheque_date'])
            batch_op.create_index('ix_pdc_student', ['student_id'])


def downgrade() -> None:
    """Downgrade schema."""
    op.drop_table('post_dated_cheques')
    with op.batch_alter_table('fee_invoices', schema=None) as batch_op:
        batch_op.drop_column('is_pdc_backed')
        batch_op.drop_column('plan_name')
        batch_op.drop_column('total_installments')
        batch_op.drop_column('installment_no')
