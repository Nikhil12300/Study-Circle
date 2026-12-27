from __future__ import annotations
from datetime import date
from typing import List, Optional

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import select
from sqlalchemy.orm import Session

from .. import models as m
from .. import schemas as s
from ..database import get_db
from ..deps import ADMIN_ROLES, ensure_branch, get_current_user, read_branch, require_roles, write_branch
from ..services import (batch_out, enrollment_counts, faculty_profile_for, get_or_404, student_out,
                        student_profile_for)

router = APIRouter(prefix="/batches", tags=["batches"])
FACULTY = m.Role.faculty.value
STUDENT = m.Role.student.value
PARENT = m.Role.parent.value


def load_batch(db: Session, user: m.User, batch_id: int) -> m.Batch:
    """Fetch a batch the caller is allowed to see, else 404."""
    b = get_or_404(db, m.Batch, batch_id, "Batch")
    ensure_branch(user, b.branch_id)
    if user.role == FACULTY:
        fp = faculty_profile_for(db, user)
        if not fp or b.faculty_id != fp.id:
            raise HTTPException(status.HTTP_404_NOT_FOUND, "Batch not found")
    elif user.role in (STUDENT, PARENT):
        sp = student_profile_for(db, user)
        enrolled = db.scalar(select(m.Enrollment.id).where(m.Enrollment.batch_id == b.id, m.Enrollment.student_id == (sp.id if sp else -1)))
        if not enrolled:
            raise HTTPException(status.HTTP_404_NOT_FOUND, "Batch not found")
    return b


def _check_faculty(db: Session, faculty_id: Optional[int], branch_id: int) -> None:
    if faculty_id is None:
        return
    fp = get_or_404(db, m.FacultyProfile, faculty_id, "Faculty")
    if fp.branch_id != branch_id:
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "Faculty belongs to a different branch")


@router.post("", response_model=s.BatchOut, status_code=201)
def create_batch(body: s.BatchIn, user: m.User = Depends(require_roles(*ADMIN_ROLES)), db: Session = Depends(get_db)):
    branch_id = write_branch(user, body.branch_id)
    get_or_404(db, m.Branch, branch_id, "Branch")
    _check_faculty(db, body.faculty_id, branch_id)
    b = m.Batch(branch_id=branch_id, name=body.name, class_level=body.class_level, subject=body.subject,
                faculty_id=body.faculty_id, schedule=body.schedule, start_date=body.start_date or date.today(),
                fee_amount=body.fee_amount)
    db.add(b)
    db.commit()
    return batch_out(b, 0)


@router.get("", response_model=List[s.BatchOut])
def list_batches(branch_id: Optional[int] = None, active_only: bool = False, user: m.User = Depends(get_current_user), db: Session = Depends(get_db)):
    stmt = select(m.Batch).order_by(m.Batch.name)
    if user.role in ADMIN_ROLES:
        scope = read_branch(user, branch_id)
        if scope is not None:
            stmt = stmt.where(m.Batch.branch_id == scope)
    elif user.role == FACULTY:
        fp = faculty_profile_for(db, user)
        stmt = stmt.where(m.Batch.faculty_id == (fp.id if fp else -1))
    else:
        sp = student_profile_for(db, user)
        stmt = stmt.where(m.Batch.id.in_(select(m.Enrollment.batch_id).where(m.Enrollment.student_id == (sp.id if sp else -1))))
    if active_only:
        stmt = stmt.where(m.Batch.is_active.is_(True))
    batches = list(db.scalars(stmt).unique())
    counts = enrollment_counts(db, [b.id for b in batches])
    return [batch_out(b, counts.get(b.id, 0)) for b in batches]


@router.get("/{batch_id}", response_model=s.BatchOut)
def get_batch(batch_id: int, user: m.User = Depends(get_current_user), db: Session = Depends(get_db)):
    b = load_batch(db, user, batch_id)
    return batch_out(b, enrollment_counts(db, [b.id]).get(b.id, 0))


@router.patch("/{batch_id}", response_model=s.BatchOut)
def update_batch(batch_id: int, body: s.BatchPatch, user: m.User = Depends(require_roles(*ADMIN_ROLES)), db: Session = Depends(get_db)):
    b = load_batch(db, user, batch_id)
    data = body.model_dump(exclude_unset=True)
    if "faculty_id" in data:
        _check_faculty(db, data["faculty_id"], b.branch_id)
    for k, v in data.items():
        setattr(b, k, v)
    db.commit()
    db.refresh(b)
    return batch_out(b, enrollment_counts(db, [b.id]).get(b.id, 0))


@router.get("/{batch_id}/students", response_model=List[s.StudentOut])
def batch_students(batch_id: int, user: m.User = Depends(require_roles(*ADMIN_ROLES, FACULTY)), db: Session = Depends(get_db)):
    b = load_batch(db, user, batch_id)
    stmt = select(m.StudentProfile).join(m.Enrollment, m.Enrollment.student_id == m.StudentProfile.id).where(m.Enrollment.batch_id == b.id)
    return sorted((student_out(p) for p in db.scalars(stmt).unique()), key=lambda x: x.full_name)


@router.post("/{batch_id}/students", status_code=201)
def enroll_student(batch_id: int, body: s.EnrollIn, user: m.User = Depends(require_roles(*ADMIN_ROLES)), db: Session = Depends(get_db)):
    b = load_batch(db, user, batch_id)
    sp = get_or_404(db, m.StudentProfile, body.student_id, "Student")
    ensure_branch(user, sp.branch_id)
    if sp.branch_id != b.branch_id:
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "Student and batch belong to different branches")
    if db.scalar(select(m.Enrollment.id).where(m.Enrollment.batch_id == b.id, m.Enrollment.student_id == sp.id)):
        raise HTTPException(status.HTTP_409_CONFLICT, "Student already enrolled in this batch")
    db.add(m.Enrollment(branch_id=b.branch_id, batch_id=b.id, student_id=sp.id))
    db.commit()
    return {"batch_id": b.id, "student_id": sp.id}


@router.delete("/{batch_id}/students/{student_id}", status_code=204)
def unenroll_student(batch_id: int, student_id: int, user: m.User = Depends(require_roles(*ADMIN_ROLES)), db: Session = Depends(get_db)):
    b = load_batch(db, user, batch_id)
    e = db.scalar(select(m.Enrollment).where(m.Enrollment.batch_id == b.id, m.Enrollment.student_id == student_id))
    if not e:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Enrollment not found")
    db.delete(e)
    db.commit()
