from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import select
from sqlalchemy.orm import Session

from .. import models as m
from .. import schemas as s
from ..database import get_db
from ..deps import get_current_user, require_roles
from ..security import hash_password
from ..services import email_taken, get_or_404

router = APIRouter(prefix="/branches", tags=["branches"])
SUPER = m.Role.super_admin.value


def _out(b: m.Branch) -> s.BranchOut:
    return s.BranchOut(id=b.id, code=b.code, name=b.name, city=b.city, address=b.address, phone=b.phone, is_active=b.is_active)


@router.get("", response_model=list[s.BranchOut])
def list_branches(user: m.User = Depends(get_current_user), db: Session = Depends(get_db)):
    """Super admin sees every branch; everyone else sees only their own."""
    q = select(m.Branch).order_by(m.Branch.name)
    if user.role != SUPER:
        q = q.where(m.Branch.id == user.branch_id)
    return [_out(b) for b in db.scalars(q)]


@router.post("", response_model=s.BranchOut, status_code=201)
def create_branch(body: s.BranchIn, user: m.User = Depends(require_roles(SUPER)), db: Session = Depends(get_db)):
    code = body.code.upper()
    if db.scalar(select(m.Branch.id).where(m.Branch.code == code)):
        raise HTTPException(status.HTTP_409_CONFLICT, "Branch code already exists")
    b = m.Branch(code=code, name=body.name, city=body.city, address=body.address, phone=body.phone)
    db.add(b)
    db.commit()
    return _out(b)


@router.patch("/{branch_id}", response_model=s.BranchOut)
def update_branch(branch_id: int, body: s.BranchPatch, user: m.User = Depends(require_roles(SUPER)), db: Session = Depends(get_db)):
    b = get_or_404(db, m.Branch, branch_id, "Branch")
    for k, v in body.model_dump(exclude_unset=True).items():
        setattr(b, k, v)
    db.commit()
    return _out(b)


@router.post("/{branch_id}/admins", status_code=201)
def create_branch_admin(branch_id: int, body: s.BranchAdminIn, user: m.User = Depends(require_roles(SUPER)), db: Session = Depends(get_db)):
    get_or_404(db, m.Branch, branch_id, "Branch")
    if email_taken(db, body.email):
        raise HTTPException(status.HTTP_409_CONFLICT, "Email already registered")
    u = m.User(email=body.email.lower(), password_hash=hash_password(body.password), full_name=body.full_name,
               phone=body.phone, role=m.Role.branch_admin.value, branch_id=branch_id)
    db.add(u)
    db.commit()
    return {"id": u.id, "email": u.email, "full_name": u.full_name, "branch_id": branch_id}
