import uuid
from typing import List
from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import select
from sqlalchemy.orm import Session
from app.api.deps import get_current_user, get_db
from app.models.enums import RecordStatus
from app.models.user import User
from app.models.institute import Institute
from app.schemas.institute import InstituteCreate, InstituteOut, InstituteUpdate

router = APIRouter()


@router.get("", response_model=List[InstituteOut])
def list_institutes(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    # Retrieve institutes where user has role assignments
    inst_ids = {a.institute_id for a in current_user.role_assignments}
    if not inst_ids:
        return []

    stmt = select(Institute).where(Institute.id.in_(inst_ids))
    institutes = db.execute(stmt).scalars().all()
    return institutes


@router.post("", response_model=InstituteOut, status_code=status.HTTP_201_CREATED)
def create_institute(
    payload: InstituteCreate,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    # Platform / super admin authorization check
    is_superadmin = any(a.role.code == "super_admin" for a in current_user.role_assignments)
    if not is_superadmin and len(current_user.role_assignments) > 0:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Only platform administrators can create new institutes",
        )

    institute = Institute(**payload.model_dump())
    db.add(institute)
    db.commit()
    db.refresh(institute)
    return institute


@router.get("/{institute_id}", response_model=InstituteOut)
def get_institute(
    institute_id: uuid.UUID,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    user_inst_ids = {a.institute_id for a in current_user.role_assignments}
    is_superadmin = any(a.role.code == "super_admin" for a in current_user.role_assignments)

    if institute_id not in user_inst_ids and not is_superadmin:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Access denied to this institute")

    institute = db.execute(select(Institute).where(Institute.id == institute_id)).scalar_one_or_none()
    if not institute:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Institute not found")
    return institute


@router.patch("/{institute_id}", response_model=InstituteOut)
def update_institute(
    institute_id: uuid.UUID,
    payload: InstituteUpdate,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    can_manage = any(
        a.institute_id == institute_id and a.role.code in ("super_admin", "institute_admin")
        for a in current_user.role_assignments
    )
    if not can_manage:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Insufficient permissions to update institute")

    institute = db.execute(select(Institute).where(Institute.id == institute_id)).scalar_one_or_none()
    if not institute:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Institute not found")

    update_data = payload.model_dump(exclude_unset=True)
    for field, val in update_data.items():
        setattr(institute, field, val)

    db.commit()
    db.refresh(institute)
    return institute
