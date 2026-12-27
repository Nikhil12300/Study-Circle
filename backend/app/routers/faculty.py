from __future__ import annotations
from typing import List, Optional

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy import func, or_, select
from sqlalchemy.orm import Session

from .. import models as m
from .. import schemas as s
from ..database import get_db
from ..deps import ADMIN_ROLES, ensure_branch, read_branch, require_roles, write_branch
from ..security import hash_password
from ..services import (
    email_taken,
    faculty_out,
    faculty_profile_for,
    generate_employee_code,
    get_or_404,
)

router = APIRouter(prefix="/faculty", tags=["faculty"])
FACULTY = m.Role.faculty.value


@router.post("", response_model=s.FacultyOut, status_code=201)
def create_faculty(body: s.FacultyIn, user: m.User = Depends(require_roles(*ADMIN_ROLES)), db: Session = Depends(get_db)):
    branch_id = write_branch(user, body.branch_id)
    branch = get_or_404(db, m.Branch, branch_id, "Branch")
    if email_taken(db, body.email):
        raise HTTPException(status.HTTP_409_CONFLICT, "Email already registered")
    u = m.User(email=body.email.lower(), password_hash=hash_password(body.password), full_name=body.full_name,
               phone=body.phone, role=FACULTY, branch_id=branch_id)
    emp_code = generate_employee_code(db, branch)
    p = m.FacultyProfile(user=u, branch_id=branch_id, employee_code=emp_code,
                         subjects=body.subjects, qualification=body.qualification)
    db.add_all([u, p])
    try:
        db.commit()
    except Exception:
        db.rollback()
        emp_code = generate_employee_code(db, branch)
        p.employee_code = emp_code
        db.add_all([u, p])
        db.commit()
    return faculty_out(p)


@router.get("", response_model=List[s.FacultyOut])
def list_faculty(
    branch_id: Optional[int] = None,
    q: Optional[str] = None,
    limit: int = Query(100, ge=1, le=500),
    offset: int = Query(0, ge=0),
    user: m.User = Depends(require_roles(*ADMIN_ROLES)),
    db: Session = Depends(get_db),
):
    stmt = select(m.FacultyProfile).join(m.User, m.User.id == m.FacultyProfile.user_id)
    scope = read_branch(user, branch_id)
    if scope is not None:
        stmt = stmt.where(m.FacultyProfile.branch_id == scope)
    if q:
        like = f"%{q.lower()}%"
        stmt = stmt.where(or_(func.lower(m.User.full_name).like(like), func.lower(m.FacultyProfile.subjects).like(like)))
    stmt = stmt.order_by(m.User.full_name).limit(limit).offset(offset)
    return [faculty_out(p) for p in db.scalars(stmt).unique()]


@router.get("/me", response_model=s.FacultyOut)
def my_profile(user: m.User = Depends(require_roles(FACULTY)), db: Session = Depends(get_db)):
    return faculty_out(faculty_profile_for(db, user))


@router.patch("/{faculty_id}", response_model=s.FacultyOut)
def update_faculty(faculty_id: int, body: s.FacultyPatch, user: m.User = Depends(require_roles(*ADMIN_ROLES)), db: Session = Depends(get_db)):
    p = get_or_404(db, m.FacultyProfile, faculty_id, "Faculty")
    ensure_branch(user, p.branch_id)
    data = body.model_dump(exclude_unset=True)
    for k in ("full_name", "phone", "is_active"):
        if k in data:
            setattr(p.user, k, data[k])
    for k in ("subjects", "qualification"):
        if k in data:
            setattr(p, k, data[k])
    db.commit()
    return faculty_out(p)
