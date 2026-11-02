from datetime import datetime
from typing import List, Optional
from uuid import UUID
from pydantic import BaseModel, ConfigDict


class PermissionOut(BaseModel):
    id: UUID
    code: str
    description: Optional[str] = None

    model_config = ConfigDict(from_attributes=True)


class RoleBase(BaseModel):
    code: str
    name: str
    description: Optional[str] = None


class RoleCreate(RoleBase):
    permission_ids: Optional[List[UUID]] = None


class RoleOut(RoleBase):
    id: UUID
    permissions: List[PermissionOut] = []

    model_config = ConfigDict(from_attributes=True)


class UserRoleAssignmentCreate(BaseModel):
    institute_id: UUID
    branch_id: Optional[UUID] = None
    role_id: UUID


class UserRoleAssignmentOut(BaseModel):
    id: UUID
    user_id: UUID
    institute_id: UUID
    branch_id: Optional[UUID] = None
    role_id: UUID
    created_at: datetime
    role: Optional[RoleOut] = None

    model_config = ConfigDict(from_attributes=True)
