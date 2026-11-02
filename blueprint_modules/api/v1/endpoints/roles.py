from typing import List
from fastapi import APIRouter, Depends
from sqlalchemy import select
from sqlalchemy.orm import Session, selectinload
from app.api.deps import get_current_user, get_db
from app.models.user import User
from app.models.role import Role, Permission
from app.schemas.role import PermissionOut, RoleOut

router = APIRouter()


@router.get("/roles", response_model=List[RoleOut])
def list_roles(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    stmt = select(Role).options(selectinload(Role.permissions))
    roles = db.execute(stmt).scalars().all()
    return roles


@router.get("/permissions", response_model=List[PermissionOut])
def list_permissions(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    stmt = select(Permission)
    permissions = db.execute(stmt).scalars().all()
    return permissions
