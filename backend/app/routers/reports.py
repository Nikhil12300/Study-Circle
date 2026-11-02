from __future__ import annotations
from datetime import date
from typing import Dict, List, Optional

from fastapi import APIRouter, Depends, Query
from sqlalchemy import case, func, select
from sqlalchemy.orm import Session

from .. import models as m
from ..database import get_db
from ..deps import ADMIN_ROLES, ensure_branch, read_branch, require_roles
from ..services import get_or_404
from .batches import load_batch

router = APIRouter(prefix="/reports", tags=["reports"])
SUPER = m.Role.super_admin.value


def _count(db: Session, model, branch_id: Optional[int], *extra) -> int:
    stmt = select(func.count()).select_from(model)
    if branch_id is not None:
        stmt = stmt.where(model.branch_id == branch_id)
    for cond in extra:
        stmt = stmt.where(cond)
    return db.scalar(stmt) or 0


def _fee_totals(db: Session, branch_id: Optional[int]) -> Dict:
    inv_q = select(func.coalesce(func.sum(m.FeeInvoice.amount), 0))
    pay_q = select(func.coalesce(func.sum(m.FeePayment.amount), 0))
    if branch_id is not None:
        inv_q = inv_q.where(m.FeeInvoice.branch_id == branch_id)
        pay_q = pay_q.where(m.FeePayment.branch_id == branch_id)
    billed, collected = db.scalar(inv_q), db.scalar(pay_q)

    # Overdue = outstanding balance on invoices already past their due date.
    paid_per_inv = (
        select(m.FeePayment.invoice_id.label("iid"), func.sum(m.FeePayment.amount).label("paid"))
        .group_by(m.FeePayment.invoice_id).subquery()
    )
    over_q = (
        select(func.coalesce(func.sum(m.FeeInvoice.amount - func.coalesce(paid_per_inv.c.paid, 0)), 0))
        .select_from(m.FeeInvoice)
        .outerjoin(paid_per_inv, paid_per_inv.c.iid == m.FeeInvoice.id)
        .where(m.FeeInvoice.due_date < date.today(), m.FeeInvoice.amount > func.coalesce(paid_per_inv.c.paid, 0))
    )
    if branch_id is not None:
        over_q = over_q.where(m.FeeInvoice.branch_id == branch_id)
    return {"billed": billed, "collected": collected, "outstanding": billed - collected, "overdue": db.scalar(over_q)}


def _attendance_today(db: Session, branch_id: Optional[int]) -> Dict:
    stmt = select(
        func.count(),
        func.coalesce(func.sum(case((m.AttendanceRecord.status.in_(("present", "late")), 1), else_=0)), 0),
    ).where(m.AttendanceRecord.on_date == date.today())
    if branch_id is not None:
        stmt = stmt.where(m.AttendanceRecord.branch_id == branch_id)
    total, attended = db.execute(stmt).one()
    return {"marked": total, "attended": int(attended), "percentage": round(100 * attended / total, 1) if total else None}


def _snapshot(db: Session, branch_id: Optional[int]) -> Dict:
    return {
        "students": _count(db, m.StudentProfile, branch_id),
        "faculty": _count(db, m.FacultyProfile, branch_id),
        "batches": _count(db, m.Batch, branch_id, m.Batch.is_active.is_(True)),
        "attendance_today": _attendance_today(db, branch_id),
        "fees": _fee_totals(db, branch_id),
    }


@router.get("/dashboard")
def dashboard(branch_id: Optional[int] = None, user: m.User = Depends(require_roles(*ADMIN_ROLES)), db: Session = Depends(get_db)):
    """Headline numbers. Branch admins always get their own branch; super admin gets all unless filtered."""
    scope = read_branch(user, branch_id)
    return {"scope": "all" if scope is None else scope, **_snapshot(db, scope)}


@router.get("/branches")
def branch_comparison(user: m.User = Depends(require_roles(SUPER)), db: Session = Depends(get_db)):
    """One row per branch for the central admin's comparison view."""
    rows = []
    for b in db.scalars(select(m.Branch).order_by(m.Branch.name)):
        rows.append({"branch_id": b.id, "code": b.code, "name": b.name, "city": b.city, "is_active": b.is_active, **_snapshot(db, b.id)})
    return rows


@router.get("/attendance")
def batch_attendance_report(
    batch_id: int,
    date_from: Optional[date] = None,
    date_to: Optional[date] = None,
    user: m.User = Depends(require_roles(*ADMIN_ROLES, m.Role.faculty.value)),
    db: Session = Depends(get_db),
):
    """Per-student attendance percentage for one batch."""
    batch = load_batch(db, user, batch_id)
    stmt = (
        select(
            m.StudentProfile.id, m.User.full_name, m.StudentProfile.admission_no,
            func.count(m.AttendanceRecord.id),
            func.coalesce(func.sum(case((m.AttendanceRecord.status.in_(("present", "late")), 1), else_=0)), 0),
        )
        .select_from(m.Enrollment)
        .join(m.StudentProfile, m.StudentProfile.id == m.Enrollment.student_id)
        .join(m.User, m.User.id == m.StudentProfile.user_id)
        .outerjoin(
            m.AttendanceRecord,
            (m.AttendanceRecord.student_id == m.StudentProfile.id) & (m.AttendanceRecord.batch_id == batch.id)
            & (m.AttendanceRecord.on_date >= (date_from or date.min)) & (m.AttendanceRecord.on_date <= (date_to or date.max)),
        )
        .where(m.Enrollment.batch_id == batch.id)
        .group_by(m.StudentProfile.id, m.User.full_name, m.StudentProfile.admission_no)
        .order_by(m.User.full_name)
    )
    return {
        "batch_id": batch.id, "batch_name": batch.name,
        "students": [
            {"student_id": sid, "full_name": name, "admission_no": adm, "sessions": total, "attended": int(att),
             "percentage": round(100 * att / total, 1) if total else None}
            for sid, name, adm, total, att in db.execute(stmt).all()
        ],
    }


@router.get("/fees/monthly")
def monthly_collection(
    year: int = Query(default_factory=lambda: date.today().year, ge=2000, le=2100),
    branch_id: Optional[int] = None,
    user: m.User = Depends(require_roles(*ADMIN_ROLES)),
    db: Session = Depends(get_db),
):
    """Collections per calendar month (computed in Python to stay portable across SQLite/PostgreSQL)."""
    scope = read_branch(user, branch_id)
    stmt = select(m.FeePayment.paid_on, m.FeePayment.amount).where(m.FeePayment.paid_on >= date(year, 1, 1), m.FeePayment.paid_on <= date(year, 12, 31))
    if scope is not None:
        stmt = stmt.where(m.FeePayment.branch_id == scope)
    months = [0] * 12
    for paid_on, amount in db.execute(stmt):
        months[paid_on.month - 1] += amount
    return {"year": year, "months": [{"month": i + 1, "collected": v} for i, v in enumerate(months)], "total": sum(months)}


@router.get("/fees/defaulters")
def defaulters(branch_id: Optional[int] = None, user: m.User = Depends(require_roles(*ADMIN_ROLES)), db: Session = Depends(get_db)):
    """Students with overdue balances, largest first."""
    scope = read_branch(user, branch_id)
    stmt = select(m.FeeInvoice).where(m.FeeInvoice.due_date < date.today())
    if scope is not None:
        stmt = stmt.where(m.FeeInvoice.branch_id == scope)
    totals: Dict[int, int] = {}
    for inv in db.scalars(stmt):
        bal = inv.amount - sum(p.amount for p in inv.payments)
        if bal > 0:
            totals[inv.student_id] = totals.get(inv.student_id, 0) + bal
    out = []
    for sid, bal in totals.items():
        sp = db.get(m.StudentProfile, sid)
        out.append({"student_id": sid, "full_name": sp.user.full_name, "admission_no": sp.admission_no,
                    "branch_id": sp.branch_id, "guardian_phone": sp.guardian_phone, "overdue_balance": bal})
    return sorted(out, key=lambda r: -r["overdue_balance"])
