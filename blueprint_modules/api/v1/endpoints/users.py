import uuid
from typing import List, Optional
from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy import select, or_, func
from sqlalchemy.orm import Session, selectinload
from app.api.deps import get_current_user, get_db
from app.core.security import get_password_hash
from app.models.enums import RecordStatus
from app.models.user import User
from app.models.role import UserRoleAssignment, Role
from app.schemas.user import UserCreate, UserOut, UserUpdate
from app.schemas.role import UserRoleAssignmentCreate, UserRoleAssignmentOut

router = APIRouter()


@router.get("", response_model=List[UserOut])
def list_users(
    skip: int = Query(0, ge=0),
    limit: int = Query(25, ge=1, le=100),
    search: Optional[str] = Query(None),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    query = (
        select(User)
        .options(
            selectinload(User.role_assignments)
            .selectinload(UserRoleAssignment.role)
            .selectinload(Role.permissions)
        )
    )

    if search:
        term = f"%{search.strip().lower()}%"
        query = query.where(
            or_(
                func.lower(User.full_name).like(term),
                func.lower(User.email).like(term),
                User.phone.like(term),
            )
        )

    users = db.execute(query.offset(skip).limit(limit)).scalars().all()
    return users


@router.post("", response_model=UserOut, status_code=status.HTTP_201_CREATED)
def create_user(
    payload: UserCreate,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    # Check email duplicate
    if payload.email:
        existing_email = db.execute(
            select(User).where(func.lower(User.email) == payload.email.strip().lower())
        ).scalar_one_or_none()
        if existing_email:
            raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="Email is already in use")

    # Check phone duplicate
    if payload.phone:
        existing_phone = db.execute(
            select(User).where(User.phone == payload.phone.strip())
        ).scalar_one_or_none()
        if existing_phone:
            raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="Phone is already in use")

    user = User(
        full_name=payload.full_name,
        email=payload.email.strip().lower() if payload.email else None,
        phone=payload.phone.strip() if payload.phone else None,
        password_hash=get_password_hash(payload.password),
        status=payload.status,
    )
    db.add(user)
    db.commit()
    db.refresh(user)
    return user


@router.get("/{user_id}", response_model=UserOut)
def get_user(
    user_id: uuid.UUID,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    user = db.execute(
        select(User)
        .options(
            selectinload(User.role_assignments)
            .selectinload(UserRoleAssignment.role)
            .selectinload(Role.permissions)
        )
        .where(User.id == user_id)
    ).scalar_one_or_none()
    if not user:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="User not found")
    return user


@router.patch("/{user_id}", response_model=UserOut)
def update_user(
    user_id: uuid.UUID,
    payload: UserUpdate,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    user = db.execute(
        select(User)
        .options(
            selectinload(User.role_assignments)
            .selectinload(UserRoleAssignment.role)
            .selectinload(Role.permissions)
        )
        .where(User.id == user_id)
    ).scalar_one_or_none()
    if not user:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="User not found")

    update_data = payload.model_dump(exclude_unset=True)
    if "password" in update_data:
        pwd = update_data.pop("password")
        if pwd:
            user.password_hash = get_password_hash(pwd)

    for field, val in update_data.items():
        if field == "email" and val:
            val = val.strip().lower()
        setattr(user, field, val)

    db.commit()
    db.refresh(user)
    return user


@router.put("/{user_id}/role-assignments", response_model=UserRoleAssignmentOut)
def assign_role(
    user_id: uuid.UUID,
    payload: UserRoleAssignmentCreate,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    user = db.execute(select(User).where(User.id == user_id)).scalar_one_or_none()
    if not user:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="User not found")

    # Check for existing assignment
    assignment = db.execute(
        select(UserRoleAssignment).where(
            UserRoleAssignment.user_id == user_id,
            UserRoleAssignment.institute_id == payload.institute_id,
            UserRoleAssignment.branch_id == payload.branch_id,
            UserRoleAssignment.role_id == payload.role_id,
        )
    ).scalar_one_or_none()

    if not assignment:
        assignment = UserRoleAssignment(
            user_id=user_id,
            institute_id=payload.institute_id,
            branch_id=payload.branch_id,
            role_id=payload.role_id,
        )
        db.add(assignment)
        db.commit()
        db.refresh(assignment)

    return assignment
