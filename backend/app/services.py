"""Shared helpers: serialisers and small domain rules."""
from __future__ import annotations
from datetime import date
from typing import Dict, List, Optional

from fastapi import HTTPException, status
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from . import models as m
from . import schemas as s


def student_out(p: m.StudentProfile) -> s.StudentOut:
    u = p.user
    return s.StudentOut(
        id=p.id, user_id=u.id, branch_id=p.branch_id, admission_no=p.admission_no, full_name=u.full_name,
        email=u.email, phone=u.phone, class_level=p.class_level, guardian_name=p.guardian_name,
        guardian_phone=p.guardian_phone, joined_on=p.joined_on, is_active=u.is_active,
    )


def faculty_out(p: m.FacultyProfile) -> s.FacultyOut:
    u = p.user
    return s.FacultyOut(
        id=p.id, user_id=u.id, branch_id=p.branch_id, employee_code=p.employee_code, full_name=u.full_name,
        email=u.email, phone=u.phone, subjects=p.subjects, qualification=p.qualification, is_active=u.is_active,
    )


def batch_out(b: m.Batch, student_count: int = 0) -> s.BatchOut:
    return s.BatchOut(
        id=b.id, branch_id=b.branch_id, name=b.name, class_level=b.class_level, subject=b.subject,
        faculty_id=b.faculty_id, faculty_name=b.faculty.user.full_name if b.faculty else None,
        schedule=b.schedule, start_date=b.start_date, fee_amount=b.fee_amount, is_active=b.is_active,
        student_count=student_count,
    )


def enrollment_counts(db: Session, batch_ids: List[int]) -> Dict[int, int]:
    if not batch_ids:
        return {}
    rows = db.execute(
        select(m.Enrollment.batch_id, func.count()).where(m.Enrollment.batch_id.in_(batch_ids)).group_by(m.Enrollment.batch_id)
    ).all()
    return {bid: n for bid, n in rows}


def invoice_status(amount: int, paid: int, due: date) -> str:
    if paid >= amount:
        return "paid"
    if due < date.today():
        return "overdue"
    return "partial" if paid > 0 else "pending"


def invoice_out(inv: m.FeeInvoice, student_name: Optional[str] = None) -> s.InvoiceOut:
    paid = sum(p.amount for p in inv.payments)
    return s.InvoiceOut(
        id=inv.id, branch_id=inv.branch_id, student_id=inv.student_id, student_name=student_name,
        batch_id=inv.batch_id, title=inv.title, amount=inv.amount, due_date=inv.due_date, paid=paid,
        balance=max(inv.amount - paid, 0), status=invoice_status(inv.amount, paid, inv.due_date),
        payments=[
            s.PaymentOut(id=p.id, invoice_id=p.invoice_id, amount=p.amount, method=p.method, reference=p.reference,
                         paid_on=p.paid_on, note=p.note)
            for p in inv.payments
        ],
    )


def get_or_404(db: Session, model, obj_id: int, what: str = "Record"):
    obj = db.get(model, obj_id)
    if obj is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, f"{what} not found")
    return obj


def faculty_profile_for(db: Session, user: m.User) -> Optional[m.FacultyProfile]:
    return db.scalar(select(m.FacultyProfile).where(m.FacultyProfile.user_id == user.id))


def student_profile_for(db: Session, user: m.User) -> Optional[m.StudentProfile]:
    return db.scalar(select(m.StudentProfile).where(m.StudentProfile.user_id == user.id))


def email_taken(db: Session, email: str) -> bool:
    return db.scalar(select(m.User.id).where(func.lower(m.User.email) == email.lower())) is not None
