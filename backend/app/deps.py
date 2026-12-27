"""Auth and branch-scoping dependencies.

Every router goes through these helpers so branch isolation is enforced in one place:
  * ``require_roles``      - role gate
  * ``read_branch``        - which branch(es) a caller may read
  * ``write_branch``       - which branch a caller may create records in
  * ``ensure_branch``      - object-level check (returns 404, never leaking other branches)
"""
from __future__ import annotations
from typing import Optional

from fastapi import Depends, HTTPException, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from sqlalchemy.orm import Session

from .database import get_db
from .models import Role, User
from .security import decode_access_token

bearer = HTTPBearer(auto_error=False)

ADMIN_ROLES = (Role.super_admin.value, Role.branch_admin.value)
STUDENT_ROLES = (Role.student.value, Role.parent.value)


def get_current_user(
    creds: Optional[HTTPAuthorizationCredentials] = Depends(bearer),
    db: Session = Depends(get_db),
) -> User:
    unauthorized = HTTPException(status.HTTP_401_UNAUTHORIZED, "Not authenticated", {"WWW-Authenticate": "Bearer"})
    if creds is None:
        raise unauthorized
    payload = decode_access_token(creds.credentials)
    if not payload:
        raise unauthorized
    user = db.get(User, int(payload["sub"]))
    if user is None or not user.is_active:
        raise unauthorized
    if user.branch_id is not None and not user.branch.is_active:
        raise HTTPException(status.HTTP_403_FORBIDDEN, "Your branch is deactivated")
    return user


def require_roles(*roles: str):
    def checker(user: User = Depends(get_current_user)) -> User:
        if user.role not in roles:
            raise HTTPException(status.HTTP_403_FORBIDDEN, "You do not have permission for this action")
        return user

    return checker


def read_branch(user: User, requested: Optional[int] = None) -> Optional[int]:
    """Branch filter for list/report queries. ``None`` means 'all branches' (super admin only)."""
    if user.role == Role.super_admin.value:
        return requested
    if requested is not None and requested != user.branch_id:
        raise HTTPException(status.HTTP_403_FORBIDDEN, "You can only access your own branch")
    return user.branch_id


def write_branch(user: User, requested: Optional[int] = None) -> int:
    """Branch to attach to a newly created record."""
    if user.role == Role.super_admin.value:
        if requested is None:
            raise HTTPException(422, "branch_id is required for super admin")
        return requested
    if requested is not None and requested != user.branch_id:
        raise HTTPException(status.HTTP_403_FORBIDDEN, "You can only create records in your own branch")
    return user.branch_id


def ensure_branch(user: User, obj_branch_id: int) -> None:
    if user.role != Role.super_admin.value and user.branch_id != obj_branch_id:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Not found")
