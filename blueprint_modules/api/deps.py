import uuid
from typing import Generator, List, Optional
from fastapi import Depends, Header, HTTPException, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from sqlalchemy import select
from sqlalchemy.orm import Session, selectinload
from app.core.config import settings
from app.core.security import decode_access_token
from app.db.session import get_db, set_rls_context
from app.models.enums import RecordStatus
from app.models.user import User
from app.models.branch import Branch
from app.models.role import UserRoleAssignment, Role, Permission

security_scheme = HTTPBearer(auto_error=False)


def get_current_user(
    auth: Optional[HTTPAuthorizationCredentials] = Depends(security_scheme),
    db: Session = Depends(get_db),
) -> User:
    if not auth:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Authentication credentials were not provided",
            headers={"WWW-Authenticate": "Bearer"},
        )

    payload = decode_access_token(auth.credentials)
    if not payload or "sub" not in payload:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid or expired access token",
            headers={"WWW-Authenticate": "Bearer"},
        )

    try:
        user_id = uuid.UUID(payload["sub"])
    except ValueError:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Malformed token subject",
        )

    stmt = (
        select(User)
        .options(
            selectinload(User.role_assignments)
            .selectinload(UserRoleAssignment.role)
            .selectinload(Role.permissions),
            selectinload(User.role_assignments).selectinload(UserRoleAssignment.branch),
            selectinload(User.role_assignments).selectinload(UserRoleAssignment.institute),
        )
        .where(User.id == user_id)
    )
    user = db.execute(stmt).scalar_one_or_none()

    if not user:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="User not found")
    if user.status != RecordStatus.ACTIVE:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="User account is inactive or archived")

    return user


def get_branch_context(
    x_branch_id: Optional[str] = Header(None, alias="X-Branch-ID"),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> Branch:
    """Enforces multi-branch authorization and sets PostgreSQL transaction-local RLS variables.
    Requires X-Branch-ID header for branch-scoped operations.
    """
    if not x_branch_id:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="X-Branch-ID header is required for this operation",
        )

    try:
        branch_uuid = uuid.UUID(x_branch_id)
    except ValueError:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Invalid X-Branch-ID format")

    branch = db.execute(select(Branch).where(Branch.id == branch_uuid)).scalar_one_or_none()
    if not branch or branch.status != RecordStatus.ACTIVE:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Branch not found or inactive")

    # Verify user has permission for this branch:
    # 1. Directly assigned to this branch
    # 2. Or assigned to the branch's institute without a branch restriction (institute-wide role)
    authorized = False
    for assignment in current_user.role_assignments:
        if assignment.institute_id == branch.institute_id:
            if assignment.branch_id is None or assignment.branch_id == branch.id:
                authorized = True
                break

    if not authorized:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Access to the specified branch is not authorized for this account",
        )

    # Set transaction-local RLS variables matching database policies
    set_rls_context(
        db=db,
        branch_ids=branch.id,
        institute_ids=branch.institute_id,
        user_id=current_user.id,
    )

    return branch


def require_permission(required_perm: str):
    """Dependency that checks if the current user has the required permission
    in the context of the active branch or globally in the institute.
    """
    def permission_checker(
        current_user: User = Depends(get_current_user),
        branch: Branch = Depends(get_branch_context),
    ):
        has_perm = False
        for assignment in current_user.role_assignments:
            if assignment.institute_id == branch.institute_id and (
                assignment.branch_id is None or assignment.branch_id == branch.id
            ):
                perm_codes = {p.code for p in assignment.role.permissions}
                if required_perm in perm_codes or assignment.role.code in ("super_admin", "institute_admin"):
                    has_perm = True
                    break

        if not has_perm:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail=f"Permission '{required_perm}' required",
            )
        return True

    return permission_checker
