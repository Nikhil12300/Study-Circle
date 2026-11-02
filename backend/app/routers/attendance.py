from __future__ import annotations
from datetime import date
from typing import List, Optional

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import select
from sqlalchemy.orm import Session

from .. import models as m
from .. import schemas as s
from ..database import get_db
from ..deps import ADMIN_ROLES, ensure_branch, get_current_user, require_roles
from ..services import faculty_profile_for, get_or_404, student_profile_for
from .batches import load_batch

router = APIRouter(prefix="/attendance", tags=["attendance"])
FACULTY = m.Role.faculty.value
STUDENT = m.Role.student.value


def _out(r: m.AttendanceRecord) -> s.AttendanceOut:
    return s.AttendanceOut(id=r.id, batch_id=r.batch_id, student_id=r.student_id, on_date=r.on_date, status=r.status, note=r.note)


def summarize(student_id: int, records: List[m.AttendanceRecord]) -> s.AttendanceSummary:
    c = {k: 0 for k in ("present", "absent", "late", "leave")}
    for r in records:
        c[r.status] += 1
    total = len(records)
    attended = c["present"] + c["late"]  # late still counts as attended
    pct = round(100 * attended / total, 1) if total else 0.0
    return s.AttendanceSummary(student_id=student_id, total=total, percentage=pct, **c)


@router.post("/mark", response_model=List[s.AttendanceOut])
def mark_attendance(body: s.AttendanceMarkIn, user: m.User = Depends(require_roles(*ADMIN_ROLES, FACULTY)), db: Session = Depends(get_db)):
    """Create or overwrite attendance for one batch on one date (idempotent per student)."""
    if body.on_date > date.today():
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "Cannot mark attendance for a future date")
    batch = load_batch(db, user, body.batch_id)  # faculty may only mark their own batches
    enrolled = set(db.scalars(select(m.Enrollment.student_id).where(m.Enrollment.batch_id == batch.id)))
    ids = [r.student_id for r in body.records]
    if len(ids) != len(set(ids)):
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "Duplicate student in records")
    unknown = set(ids) - enrolled
    if unknown:
        raise HTTPException(status.HTTP_400_BAD_REQUEST, f"Students not enrolled in this batch: {sorted(unknown)}")
    existing = {
        r.student_id: r
        for r in db.scalars(select(m.AttendanceRecord).where(m.AttendanceRecord.batch_id == batch.id, m.AttendanceRecord.on_date == body.on_date))
    }
    out = []
    for e in body.records:
        rec = existing.get(e.student_id)
        if rec:
            rec.status, rec.note, rec.marked_by = e.status, e.note, user.id
        else:
            rec = m.AttendanceRecord(branch_id=batch.branch_id, batch_id=batch.id, student_id=e.student_id,
                                     on_date=body.on_date, status=e.status, note=e.note, marked_by=user.id)
            db.add(rec)
        out.append(rec)
    db.commit()
    return [_out(r) for r in out]


@router.get("", response_model=List[s.AttendanceOut])
def get_attendance(batch_id: int, on_date: date, user: m.User = Depends(require_roles(*ADMIN_ROLES, FACULTY)), db: Session = Depends(get_db)):
    batch = load_batch(db, user, batch_id)
    rows = db.scalars(select(m.AttendanceRecord).where(m.AttendanceRecord.batch_id == batch.id, m.AttendanceRecord.on_date == on_date))
    return [_out(r) for r in rows]


@router.get("/me", response_model=s.AttendanceSummary)
def my_summary(batch_id: Optional[int] = None, user: m.User = Depends(require_roles(STUDENT)), db: Session = Depends(get_db)):
    sp = student_profile_for(db, user)
    stmt = select(m.AttendanceRecord).where(m.AttendanceRecord.student_id == sp.id)
    if batch_id:
        stmt = stmt.where(m.AttendanceRecord.batch_id == batch_id)
    return summarize(sp.id, list(db.scalars(stmt)))


@router.get("/me/history", response_model=List[s.AttendanceOut])
def my_history(limit: int = 60, user: m.User = Depends(require_roles(STUDENT)), db: Session = Depends(get_db)):
    sp = student_profile_for(db, user)
    stmt = select(m.AttendanceRecord).where(m.AttendanceRecord.student_id == sp.id).order_by(m.AttendanceRecord.on_date.desc()).limit(min(limit, 365))
    return [_out(r) for r in db.scalars(stmt)]


@router.get("/student/{student_id}", response_model=s.AttendanceSummary)
def student_summary(
    student_id: int,
    batch_id: Optional[int] = None,
    date_from: Optional[date] = None,
    date_to: Optional[date] = None,
    user: m.User = Depends(require_roles(*ADMIN_ROLES, FACULTY)),
    db: Session = Depends(get_db),
):
    sp = get_or_404(db, m.StudentProfile, student_id, "Student")
    ensure_branch(user, sp.branch_id)
    stmt = select(m.AttendanceRecord).where(m.AttendanceRecord.student_id == sp.id)
    if user.role == FACULTY:
        fp = faculty_profile_for(db, user)
        stmt = stmt.where(m.AttendanceRecord.batch_id.in_(select(m.Batch.id).where(m.Batch.faculty_id == (fp.id if fp else -1))))
    if batch_id:
        stmt = stmt.where(m.AttendanceRecord.batch_id == batch_id)
    if date_from:
        stmt = stmt.where(m.AttendanceRecord.on_date >= date_from)
    if date_to:
        stmt = stmt.where(m.AttendanceRecord.on_date <= date_to)
    return summarize(sp.id, list(db.scalars(stmt)))
