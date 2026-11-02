import uuid
from typing import List, Optional
from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy import select
from sqlalchemy.orm import Session
from app.api.deps import get_current_user, get_db
from app.models.enums import RecordStatus
from app.models.user import User
from app.models.branch import Branch
from app.models.institute import Institute
from app.schemas.branch import BranchCreate, BranchOut, BranchUpdate

router = APIRouter()


@router.get("", response_model=List[BranchOut])
def list_branches(
    institute_id: Optional[uuid.UUID] = Query(None),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    # Collect branches user has rights to
    accessible_branch_ids = set()
    institute_wide_inst_ids = set()

    for assignment in current_user.role_assignments:
        if assignment.branch_id is None:
            institute_wide_inst_ids.add(assignment.institute_id)
        else:
            accessible_branch_ids.add(assignment.branch_id)

    query = select(Branch).where(Branch.status != RecordStatus.ARCHIVED)

    if institute_id:
        query = query.where(Branch.institute_id == institute_id)

    branches = db.execute(query).scalars().all()

    # Filter to accessible branches
    result = [
        b for b in branches
        if b.id in accessible_branch_ids or b.institute_id in institute_wide_inst_ids
    ]
    return result


@router.post("", response_model=BranchOut, status_code=status.HTTP_201_CREATED)
def create_branch(
    payload: BranchCreate,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    can_create = any(
        a.institute_id == payload.institute_id and a.role.code in ("super_admin", "institute_admin")
        for a in current_user.role_assignments
    )
    if not can_create:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Insufficient permissions to create branches in this institute",
        )

    # Check institute exists
    institute = db.execute(select(Institute).where(Institute.id == payload.institute_id)).scalar_one_or_none()
    if not institute:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Institute not found")

    # Check branch code uniqueness within institute
    existing = db.execute(
        select(Branch).where(
            Branch.institute_id == payload.institute_id,
            Branch.code == payload.code.strip().upper(),
        )
    ).scalar_one_or_none()
    if existing:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail=f"Branch code '{payload.code}' already exists for this institute",
        )

    branch_data = payload.model_dump()
    branch_data["code"] = branch_data["code"].strip().upper()
    branch = Branch(**branch_data)
    db.add(branch)
    db.commit()
    db.refresh(branch)
    return branch


@router.get("/{branch_id}", response_model=BranchOut)
def get_branch(
    branch_id: uuid.UUID,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    branch = db.execute(select(Branch).where(Branch.id == branch_id)).scalar_one_or_none()
    if not branch:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Branch not found")

    has_access = any(
        (a.institute_id == branch.institute_id and (a.branch_id is None or a.branch_id == branch.id))
        for a in current_user.role_assignments
    )
    if not has_access:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Access denied to this branch")

    return branch


@router.patch("/{branch_id}", response_model=BranchOut)
def update_branch(
    branch_id: uuid.UUID,
    payload: BranchUpdate,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    branch = db.execute(select(Branch).where(Branch.id == branch_id)).scalar_one_or_none()
    if not branch:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Branch not found")

    can_manage = any(
        a.institute_id == branch.institute_id and (
            a.role.code in ("super_admin", "institute_admin") or
            (a.branch_id == branch.id and a.role.code == "branch_admin")
        )
        for a in current_user.role_assignments
    )
    if not can_manage:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Insufficient permissions to manage branch")

    update_data = payload.model_dump(exclude_unset=True)
    if "code" in update_data and update_data["code"]:
        update_data["code"] = update_data["code"].strip().upper()

    for field, val in update_data.items():
        setattr(branch, field, val)

    db.commit()
    db.refresh(branch)
    return branch
