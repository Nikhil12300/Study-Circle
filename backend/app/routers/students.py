from __future__ import annotations
from datetime import date
from typing import List, Optional

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy import func, or_, select
from sqlalchemy.orm import Session

from .. import models as m
from .. import schemas as s
from ..database import get_db
from ..deps import ADMIN_ROLES, ensure_branch, get_current_user, read_branch, require_roles, write_branch
from ..security import hash_password
from ..services import email_taken, faculty_profile_for, get_or_404, student_out, student_profile_for

router = APIRouter(prefix="/students", tags=["students"])
FACULTY = m.Role.faculty.value
STUDENT = m.Role.student.value


def _faculty_student_ids(db: Session, user: m.User):
    """Subquery of student ids enrolled in batches taught by this faculty member."""
    fp = faculty_profile_for(db, user)
    return select(m.Enrollment.student_id).join(m.Batch, m.Batch.id == m.Enrollment.batch_id).where(
        m.Batch.faculty_id == (fp.id if fp else -1)
    )


@router.post("", response_model=s.StudentOut, status_code=201)
def create_student(body: s.StudentIn, user: m.User = Depends(require_roles(*ADMIN_ROLES)), db: Session = Depends(get_db)):
    branch_id = write_branch(user, body.branch_id)
    branch = get_or_404(db, m.Branch, branch_id, "Branch")
    if email_taken(db, body.email):
        raise HTTPException(status.HTTP_409_CONFLICT, "Email already registered")
    seq = db.scalar(select(func.count()).select_from(m.StudentProfile).where(m.StudentProfile.branch_id == branch_id)) + 1
    u = m.User(email=body.email.lower(), password_hash=hash_password(body.password), full_name=body.full_name,
               phone=body.phone, role=STUDENT, branch_id=branch_id)
    p = m.StudentProfile(user=u, branch_id=branch_id, admission_no=f"{branch.code}-{date.today().year}-{seq:04d}",
                         class_level=body.class_level, guardian_name=body.guardian_name, guardian_phone=body.guardian_phone)
    db.add_all([u, p])
    db.commit()
    return student_out(p)


@router.get("", response_model=List[s.StudentOut])
def list_students(
    branch_id: Optional[int] = None,
    class_level: Optional[str] = None,
    q: Optional[str] = Query(None, description="Search name, email or admission number"),
    limit: int = Query(100, ge=1, le=500),
    offset: int = Query(0, ge=0),
    user: m.User = Depends(require_roles(*ADMIN_ROLES, FACULTY)),
    db: Session = Depends(get_db),
):
    stmt = select(m.StudentProfile).join(m.User, m.User.id == m.StudentProfile.user_id)
    scope = read_branch(user, branch_id)
    if scope is not None:
        stmt = stmt.where(m.StudentProfile.branch_id == scope)
    if user.role == FACULTY:
        stmt = stmt.where(m.StudentProfile.id.in_(_faculty_student_ids(db, user)))
    if class_level:
        stmt = stmt.where(m.StudentProfile.class_level == class_level)
    if q:
        like = f"%{q.lower()}%"
        stmt = stmt.where(or_(func.lower(m.User.full_name).like(like), func.lower(m.User.email).like(like),
                              func.lower(m.StudentProfile.admission_no).like(like)))
    stmt = stmt.order_by(m.User.full_name).limit(limit).offset(offset)
    return [student_out(p) for p in db.scalars(stmt).unique()]


@router.get("/me", response_model=s.StudentOut)
def my_profile(user: m.User = Depends(require_roles(STUDENT)), db: Session = Depends(get_db)):
    return student_out(student_profile_for(db, user))


@router.get("/{student_id}", response_model=s.StudentOut)
def get_student(student_id: int, user: m.User = Depends(get_current_user), db: Session = Depends(get_db)):
    p = get_or_404(db, m.StudentProfile, student_id, "Student")
    if user.role == STUDENT:
        if p.user_id != user.id:
            raise HTTPException(status.HTTP_404_NOT_FOUND, "Student not found")
    else:
        ensure_branch(user, p.branch_id)
        if user.role == FACULTY and p.id not in set(db.scalars(_faculty_student_ids(db, user))):
            raise HTTPException(status.HTTP_404_NOT_FOUND, "Student not found")
    return student_out(p)


@router.patch("/{student_id}", response_model=s.StudentOut)
def update_student(student_id: int, body: s.StudentPatch, user: m.User = Depends(require_roles(*ADMIN_ROLES)), db: Session = Depends(get_db)):
    p = get_or_404(db, m.StudentProfile, student_id, "Student")
    ensure_branch(user, p.branch_id)
    data = body.model_dump(exclude_unset=True)
    for k in ("full_name", "phone", "is_active"):
        if k in data:
            setattr(p.user, k, data[k])
    for k in ("class_level", "guardian_name", "guardian_phone"):
        if k in data:
            setattr(p, k, data[k])
    db.commit()
    return student_out(p)
