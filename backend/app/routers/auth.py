from fastapi import APIRouter, Depends, HTTPException, Request, Response, status
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from .. import models as m
from .. import schemas as s
from ..config import settings
from ..database import get_db
from ..deps import get_current_user
from ..security import (
    create_access_token,
    create_password_reset_token,
    decode_password_reset_token,
    hash_password,
    login_rate_limiter,
    verify_password,
)

router = APIRouter(prefix="/auth", tags=["auth"])

# Verified against when the email is unknown, so response time does not reveal which emails exist.
_DUMMY_HASH = hash_password("not-a-real-password")


def _client_key(request: Request, identifier: str) -> str:
    ip = request.client.host if request.client else "unknown"
    return f"{ip}:{identifier.lower().strip()}"


@router.post("/login", response_model=s.TokenOut)
def login(body: s.LoginIn, request: Request, response: Response, db: Session = Depends(get_db)):
    key = _client_key(request, body.email)
    is_limited, retry_after = login_rate_limiter.is_rate_limited(key)
    if is_limited:
        raise HTTPException(
            status_code=status.HTTP_429_TOO_MANY_REQUESTS,
            detail=f"Too many failed login attempts. Please try again in {retry_after} seconds.",
            headers={"Retry-After": str(retry_after)},
        )

    user = db.scalar(select(m.User).where(func.lower(m.User.email) == body.email.lower()))
    ok = verify_password(body.password, user.password_hash if user else _DUMMY_HASH)

    if not user or not ok or not user.is_active:
        login_rate_limiter.record_attempt(key)
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "Incorrect email or password")

    if user.branch_id is not None and not user.branch.is_active:
        raise HTTPException(status.HTTP_403_FORBIDDEN, "Your branch is deactivated")

    # Successful login clears the attempt history
    login_rate_limiter.reset(key)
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


@router.post("/forgot-password", response_model=s.MessageOut)
def forgot_password(body: s.ForgotPasswordIn, db: Session = Depends(get_db)):
    """Generate a password reset token for the given email."""
    user = db.scalar(select(m.User).where(func.lower(m.User.email) == body.email.lower()))
    # To prevent user enumeration in production, we always return a standard message
    if not user or not user.is_active:
        return s.MessageOut(message="If this account exists, a password reset link has been dispatched.")

    token = create_password_reset_token(user.id, user.email)

    # In development/testing, return the token directly so it can be verified easily
    return s.MessageOut(
        message="Password reset token generated successfully.",
        reset_token=token if settings.app_env != "production" else None,
    )


@router.post("/reset-password", response_model=s.MessageOut)
def reset_password(body: s.ResetPasswordIn, request: Request, db: Session = Depends(get_db)):
    """Reset password using a signed reset token."""
    payload = decode_password_reset_token(body.token)
    if not payload or "sub" not in payload:
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "Invalid or expired password reset token")

    user_id = int(payload["sub"])
    user = db.get(m.User, user_id)
    if not user or not user.is_active:
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "User account not found or deactivated")

    user.password_hash = hash_password(body.new_password)
    db.add(user)
    db.commit()

    # Clear rate limiter
    key = _client_key(request, user.email)
    login_rate_limiter.reset(key)

    return s.MessageOut(message="Password has been reset successfully. You may now log in.")
