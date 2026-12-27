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
    pu = p.parent_user
    return s.StudentOut(
        id=p.id,
        user_id=u.id,
        branch_id=p.branch_id,
        admission_no=p.admission_no,
        full_name=u.full_name,
        email=u.email,
        phone=u.phone,
        class_level=p.class_level,
        guardian_name=p.guardian_name,
        guardian_phone=p.guardian_phone,
        guardian_email=p.guardian_email,
        parent_user_id=p.parent_user_id,
        parent_email=pu.email if pu else None,
        has_parent_account=bool(p.parent_user_id),
        joined_on=p.joined_on,
        is_active=u.is_active,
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


def invoice_out(
    inv: m.FeeInvoice,
    student_name: Optional[str] = None,
    sp: Optional[m.StudentProfile] = None,
    batch_name: Optional[str] = None,
    branch_name: Optional[str] = None,
    branch_phone: Optional[str] = None,
) -> s.InvoiceOut:
    paid = sum(p.amount for p in inv.payments)
    s_name = sp.user.full_name if sp and sp.user else student_name
    adm_no = sp.admission_no if sp else None
    g_name = sp.guardian_name if sp else None
    g_phone = sp.guardian_phone if sp else None
    return s.InvoiceOut(
        id=inv.id,
        branch_id=inv.branch_id,
        student_id=inv.student_id,
        student_name=s_name,
        admission_no=adm_no,
        guardian_name=g_name,
        guardian_phone=g_phone,
        batch_id=inv.batch_id,
        batch_name=batch_name,
        branch_name=branch_name,
        branch_phone=branch_phone,
        title=inv.title,
        amount=inv.amount,
        due_date=inv.due_date,
        paid=paid,
        balance=max(inv.amount - paid, 0),
        status=invoice_status(inv.amount, paid, inv.due_date),
        installment_no=inv.installment_no,
        total_installments=inv.total_installments,
        plan_name=inv.plan_name,
        is_pdc_backed=inv.is_pdc_backed or False,
        pdc_id=inv.pdc.id if inv.pdc else None,
        pdc_status=inv.pdc.status if inv.pdc else None,
        pdc_cheque_no=inv.pdc.cheque_number if inv.pdc else None,
        reminder_sent_at=inv.reminder_sent_at,
        payments=[
            s.PaymentOut(
                id=p.id,
                invoice_id=p.invoice_id,
                amount=p.amount,
                method=p.method,
                reference=p.reference,
                paid_on=p.paid_on,
                note=p.note,
            )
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
    if user.role == m.Role.student.value:
        return db.scalar(select(m.StudentProfile).where(m.StudentProfile.user_id == user.id))
    if user.role == m.Role.parent.value:
        return db.scalar(select(m.StudentProfile).where(m.StudentProfile.parent_user_id == user.id))
    return None


def email_taken(db: Session, email: str) -> bool:
    return db.scalar(select(m.User.id).where(func.lower(m.User.email) == email.lower())) is not None


def generate_admission_no(db: Session, branch: m.Branch, year: Optional[int] = None) -> str:
    yr = year or date.today().year
    prefix = f"{branch.code}-{yr}-"
    stmt = (
        select(m.StudentProfile.admission_no)
        .where(
            m.StudentProfile.branch_id == branch.id,
            m.StudentProfile.admission_no.like(f"{prefix}%"),
        )
        .order_by(m.StudentProfile.admission_no.desc())
        .limit(50)
    )
    existing_nos = list(db.scalars(stmt))
    max_seq = 0
    for adm in existing_nos:
        try:
            num_part = int(adm.split("-")[-1])
            if num_part > max_seq:
                max_seq = num_part
        except (ValueError, IndexError):
            continue
    return f"{prefix}{max_seq + 1:04d}"


def generate_employee_code(db: Session, branch: m.Branch) -> str:
    prefix = f"{branch.code}-F"
    stmt = (
        select(m.FacultyProfile.employee_code)
        .where(
            m.FacultyProfile.branch_id == branch.id,
            m.FacultyProfile.employee_code.like(f"{prefix}%"),
        )
        .order_by(m.FacultyProfile.employee_code.desc())
        .limit(50)
    )
    existing_codes = list(db.scalars(stmt))
    max_seq = 0
    for code in existing_codes:
        try:
            num_part = int(code.replace(prefix, ""))
            if num_part > max_seq:
                max_seq = num_part
        except (ValueError, IndexError):
            continue
    return f"{prefix}{max_seq + 1:03d}"

