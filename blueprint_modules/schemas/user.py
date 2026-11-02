from datetime import datetime
from typing import List, Optional
from uuid import UUID
from pydantic import BaseModel, ConfigDict, EmailStr, model_validator
from app.models.enums import RecordStatus
from app.schemas.role import UserRoleAssignmentOut


class UserBase(BaseModel):
    full_name: str
    email: Optional[EmailStr] = None
    phone: Optional[str] = None
    status: RecordStatus = RecordStatus.ACTIVE


class UserCreate(UserBase):
    password: str

    @model_validator(mode="after")
    def check_email_or_phone(self):
        if not self.email and not self.phone:
            raise ValueError("Either email or phone must be provided")
        return self


class UserUpdate(BaseModel):
    full_name: Optional[str] = None
    email: Optional[EmailStr] = None
    phone: Optional[str] = None
    password: Optional[str] = None
    status: Optional[RecordStatus] = None


class UserBrief(BaseModel):
    id: UUID
    full_name: str
    email: Optional[EmailStr] = None
    phone: Optional[str] = None
    status: RecordStatus

    model_config = ConfigDict(from_attributes=True)


class UserOut(UserBrief):
    email_verified_at: Optional[datetime] = None
    phone_verified_at: Optional[datetime] = None
    last_login_at: Optional[datetime] = None
    created_at: datetime
    updated_at: datetime
    role_assignments: List[UserRoleAssignmentOut] = []

    model_config = ConfigDict(from_attributes=True)
