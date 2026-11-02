from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from .. import models as m
from .. import schemas as s
from ..database import get_db
from ..deps import get_current_user
from ..security import create_access_token, hash_password, verify_password

router = APIRouter(prefix="/auth", tags=["auth"])

# Verified against when the email is unknown, so response time does not reveal which emails exist.
_DUMMY_HASH = hash_password("not-a-real-password")


@router.post("/login", response_model=s.TokenOut)
def login(body: s.LoginIn, db: Session = Depends(get_db)):
    user = db.scalar(select(m.User).where(func.lower(m.User.email) == body.email.lower()))
    ok = verify_password(body.password, user.password_hash if user else _DUMMY_HASH)
    if not user or not ok or not user.is_active:
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "Incorrect email or password")
    if user.branch_id is not None and not user.branch.is_active:
        raise HTTPException(status.HTTP_403_FORBIDDEN, "Your branch is deactivated")
    return s.TokenOut(access_token=create_access_token(user.id, user.role, user.branch_id))


@router.get("/me", response_model=s.MeOut)
def me(user: m.User = Depends(get_current_user)):
    return s.MeOut(
        id=user.id, email=user.email, full_name=user.full_name, role=user.role, branch_id=user.branch_id,
        branch_name=user.branch.name if user.branch else None,
    )


@router.post("/change-password", status_code=204)
def change_password(body: s.ChangePasswordIn, user: m.User = Depends(get_current_user), db: Session = Depends(get_db)):
    if not verify_password(body.current_password, user.password_hash):
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "Current password is incorrect")
    user.password_hash = hash_password(body.new_password)
    db.add(user)
    db.commit()
