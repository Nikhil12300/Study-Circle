from __future__ import annotations
from datetime import date
from typing import List, Optional

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy import select
from sqlalchemy.orm import Session

from .. import models as m
from .. import schemas as s
from ..database import get_db
from ..deps import ADMIN_ROLES, ensure_branch, read_branch, require_roles
from ..services import get_or_404, invoice_out, student_profile_for
from .batches import load_batch

router = APIRouter(prefix="/fees", tags=["fees"])
STUDENT = m.Role.student.value


@router.post("/invoices", response_model=s.InvoiceOut, status_code=201)
def create_invoice(body: s.InvoiceIn, user: m.User = Depends(require_roles(*ADMIN_ROLES)), db: Session = Depends(get_db)):
    sp = get_or_404(db, m.StudentProfile, body.student_id, "Student")
    ensure_branch(user, sp.branch_id)
    if body.batch_id is not None:
        b = load_batch(db, user, body.batch_id)
        if b.branch_id != sp.branch_id:
            raise HTTPException(status.HTTP_400_BAD_REQUEST, "Batch belongs to a different branch")
    inv = m.FeeInvoice(branch_id=sp.branch_id, student_id=sp.id, batch_id=body.batch_id, title=body.title,
                       amount=body.amount, due_date=body.due_date)
    db.add(inv)
    db.commit()
    return invoice_out(inv, sp.user.full_name)


@router.post("/invoices/bulk")
def bulk_invoices(body: s.BulkInvoiceIn, user: m.User = Depends(require_roles(*ADMIN_ROLES)), db: Session = Depends(get_db)):
    """Bill every enrolled student of a batch once per title (re-running skips already-billed students)."""
    batch = load_batch(db, user, body.batch_id)
    amount = body.amount if body.amount is not None else batch.fee_amount
    if amount <= 0:
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "Provide an amount or set a fee on the batch")
    student_ids = list(db.scalars(select(m.Enrollment.student_id).where(m.Enrollment.batch_id == batch.id)))
    already = set(db.scalars(select(m.FeeInvoice.student_id).where(m.FeeInvoice.batch_id == batch.id, m.FeeInvoice.title == body.title)))
    created = 0
    for sid in student_ids:
        if sid in already:
            continue
        db.add(m.FeeInvoice(branch_id=batch.branch_id, student_id=sid, batch_id=batch.id, title=body.title, amount=amount, due_date=body.due_date))
        created += 1
    db.commit()
    return {"created": created, "skipped": len(student_ids) - created, "amount": amount}


@router.get("/invoices", response_model=List[s.InvoiceOut])
def list_invoices(
    branch_id: Optional[int] = None,
    student_id: Optional[int] = None,
    batch_id: Optional[int] = None,
    status_filter: Optional[str] = Query(None, alias="status", pattern="^(paid|partial|pending|overdue|unpaid)$"),
    limit: int = Query(100, ge=1, le=500),
    offset: int = Query(0, ge=0),
    user: m.User = Depends(require_roles(*ADMIN_ROLES)),
    db: Session = Depends(get_db),
):
    stmt = select(m.FeeInvoice, m.StudentProfile).join(m.StudentProfile, m.StudentProfile.id == m.FeeInvoice.student_id)
    scope = read_branch(user, branch_id)
    if scope is not None:
        stmt = stmt.where(m.FeeInvoice.branch_id == scope)
    if student_id:
        stmt = stmt.where(m.FeeInvoice.student_id == student_id)
    if batch_id:
        stmt = stmt.where(m.FeeInvoice.batch_id == batch_id)
    stmt = stmt.order_by(m.FeeInvoice.due_date.desc(), m.FeeInvoice.id.desc())
    out = [invoice_out(inv, sp.user.full_name) for inv, sp in db.execute(stmt).unique().all()]
    if status_filter == "unpaid":
        out = [i for i in out if i.status != "paid"]
    elif status_filter:
        out = [i for i in out if i.status == status_filter]
    return out[offset: offset + limit]


@router.get("/invoices/{invoice_id}", response_model=s.InvoiceOut)
def get_invoice(invoice_id: int, user: m.User = Depends(require_roles(*ADMIN_ROLES)), db: Session = Depends(get_db)):
    inv = get_or_404(db, m.FeeInvoice, invoice_id, "Invoice")
    ensure_branch(user, inv.branch_id)
    sp = db.get(m.StudentProfile, inv.student_id)
    return invoice_out(inv, sp.user.full_name)


@router.post("/payments", response_model=s.InvoiceOut, status_code=201)
def record_payment(body: s.PaymentIn, user: m.User = Depends(require_roles(*ADMIN_ROLES)), db: Session = Depends(get_db)):
    inv = get_or_404(db, m.FeeInvoice, body.invoice_id, "Invoice")
    ensure_branch(user, inv.branch_id)
    paid = sum(p.amount for p in inv.payments)
    balance = inv.amount - paid
    if body.amount > balance:
        raise HTTPException(status.HTTP_400_BAD_REQUEST, f"Payment exceeds outstanding balance of {balance}")
    pay = m.FeePayment(branch_id=inv.branch_id, invoice_id=inv.id, amount=body.amount, method=body.method,
                       reference=body.reference, paid_on=body.paid_on or date.today(), received_by=user.id, note=body.note)
    db.add(pay)
    db.commit()
    db.refresh(inv)
    sp = db.get(m.StudentProfile, inv.student_id)
    return invoice_out(inv, sp.user.full_name)


@router.get("/me", response_model=List[s.InvoiceOut])
def my_invoices(user: m.User = Depends(require_roles(STUDENT)), db: Session = Depends(get_db)):
    sp = student_profile_for(db, user)
    rows = db.scalars(select(m.FeeInvoice).where(m.FeeInvoice.student_id == sp.id).order_by(m.FeeInvoice.due_date.desc()))
    return [invoice_out(i, user.full_name) for i in rows]
