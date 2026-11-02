import uuid
from datetime import datetime, timedelta, timezone
from typing import List
from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import select, func, or_
from sqlalchemy.orm import Session, selectinload
from app.api.deps import get_current_user, get_db
from app.core.config import settings
from app.core.security import (
    create_access_token,
    generate_refresh_token,
    hash_token,
    verify_password,
)
from app.models.enums import RecordStatus
from app.models.user import User
from app.models.branch import Branch
from app.models.role import UserRoleAssignment, Role, Permission
from app.models.token import RefreshToken
from app.schemas.auth import (
    BranchAccessItem,
    CurrentUserProfile,
    LoginRequest,
    RefreshTokenRequest,
    TokenResponse,
)

router = APIRouter()


@router.post("/login", response_model=TokenResponse)
def login(payload: LoginRequest, db: Session = Depends(get_db)):
    identifier = payload.username.strip().lower()

    # Search by email or phone
    stmt = (
        select(User)
        .where(
            or_(
                func.lower(User.email) == identifier,
                User.phone == payload.username.strip(),
            )
        )
    )
    user = db.execute(stmt).scalar_one_or_none()

    if not user or not user.password_hash or not verify_password(payload.password, user.password_hash):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Incorrect email/phone or password",
        )

    if user.status != RecordStatus.ACTIVE:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Account is inactive or archived",
        )

    # Update last login
    user.last_login_at = datetime.now(timezone.utc)

    # Generate tokens
    access_token = create_access_token(subject=str(user.id))
    raw_refresh_token = generate_refresh_token()
    refresh_hash = hash_token(raw_refresh_token)

    refresh_expiry = datetime.now(timezone.utc) + timedelta(days=settings.REFRESH_TOKEN_EXPIRE_DAYS)
    db_token = RefreshToken(
        user_id=user.id,
        token_hash=refresh_hash,
        expires_at=refresh_expiry,
    )
    db.add(db_token)
    db.commit()

    return TokenResponse(
        access_token=access_token,
        refresh_token=raw_refresh_token,
        token_type="bearer",
        expires_in=settings.ACCESS_TOKEN_EXPIRE_MINUTES * 60,
    )


@router.post("/refresh", response_model=TokenResponse)
def refresh_token(payload: RefreshTokenRequest, db: Session = Depends(get_db)):
    tok_hash = hash_token(payload.refresh_token)
    token_rec = db.execute(
        select(RefreshToken).where(
            RefreshToken.token_hash == tok_hash,
            RefreshToken.revoked_at.is_(None),
            RefreshToken.expires_at > datetime.now(timezone.utc),
        )
    ).scalar_one_or_none()

    if not token_rec:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid, expired, or revoked refresh token",
        )

    user = db.execute(select(User).where(User.id == token_rec.user_id)).scalar_one_or_none()
    if not user or user.status != RecordStatus.ACTIVE:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="User is inactive")

    # Revoke old refresh token (token rotation)
    token_rec.revoked_at = datetime.now(timezone.utc)

    # Issue new pair
    new_access_token = create_access_token(subject=str(user.id))
    new_raw_refresh = generate_refresh_token()
    new_hash = hash_token(new_raw_refresh)

    new_token_rec = RefreshToken(
        user_id=user.id,
        token_hash=new_hash,
        expires_at=datetime.now(timezone.utc) + timedelta(days=settings.REFRESH_TOKEN_EXPIRE_DAYS),
    )
    db.add(new_token_rec)
    db.commit()

    return TokenResponse(
        access_token=new_access_token,
        refresh_token=new_raw_refresh,
        token_type="bearer",
        expires_in=settings.ACCESS_TOKEN_EXPIRE_MINUTES * 60,
    )


@router.post("/logout", status_code=status.HTTP_204_NO_CONTENT)
def logout(payload: RefreshTokenRequest, db: Session = Depends(get_db)):
    tok_hash = hash_token(payload.refresh_token)
    token_rec = db.execute(
        select(RefreshToken).where(RefreshToken.token_hash == tok_hash)
    ).scalar_one_or_none()

    if token_rec and not token_rec.revoked_at:
        token_rec.revoked_at = datetime.now(timezone.utc)
        db.commit()


@router.get("/me", response_model=CurrentUserProfile)
def get_current_user_profile(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    institute_roles = []
    branch_dict = {}

    for assignment in current_user.role_assignments:
        perms = [p.code for p in assignment.role.permissions]
        if assignment.branch_id is None:
            institute_roles.append({
                "institute_id": assignment.institute_id,
                "institute_name": assignment.institute.name,
                "role_code": assignment.role.code,
                "role_name": assignment.role.name,
                "permissions": perms,
            })
            # Global role grants access to all active branches of this institute
            branches = db.execute(
                select(Branch).where(
                    Branch.institute_id == assignment.institute_id,
                    Branch.status == RecordStatus.ACTIVE,
                )
            ).scalars().all()
            for b in branches:
                if b.id not in branch_dict:
                    branch_dict[b.id] = BranchAccessItem(
                        branch_id=b.id,
                        branch_name=b.name,
                        branch_code=b.code,
                        institute_id=assignment.institute_id,
                        institute_name=assignment.institute.name,
                        role_code=assignment.role.code,
                        role_name=assignment.role.name,
                        permissions=perms,
                    )
        else:
            if assignment.branch and assignment.branch.status == RecordStatus.ACTIVE:
                branch_dict[assignment.branch_id] = BranchAccessItem(
                    branch_id=assignment.branch_id,
                    branch_name=assignment.branch.name,
                    branch_code=assignment.branch.code,
                    institute_id=assignment.institute_id,
                    institute_name=assignment.institute.name,
                    role_code=assignment.role.code,
                    role_name=assignment.role.name,
                    permissions=perms,
                )

    return CurrentUserProfile(
        id=current_user.id,
        full_name=current_user.full_name,
        email=current_user.email,
        phone=current_user.phone,
        status=current_user.status,
        last_login_at=current_user.last_login_at,
        institute_roles=institute_roles,
        branches=list(branch_dict.values()),
    )


@router.get("/branches", response_model=List[BranchAccessItem])
def get_accessible_branches(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    profile = get_current_user_profile(current_user=current_user, db=db)
    return profile.branches
