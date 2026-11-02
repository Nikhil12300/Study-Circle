from datetime import datetime
from typing import List, Optional
from uuid import UUID
from pydantic import BaseModel, ConfigDict
from app.models.enums import RecordStatus
from app.schemas.user import UserBrief


class LoginRequest(BaseModel):
    username: str  # Can be email or phone
    password: str


class TokenResponse(BaseModel):
    access_token: str
    refresh_token: str
    token_type: str = "bearer"
    expires_in: int


class RefreshTokenRequest(BaseModel):
    refresh_token: str


class BranchAccessItem(BaseModel):
    branch_id: UUID
    branch_name: str
    branch_code: str
    institute_id: UUID
    institute_name: str
    role_code: str
    role_name: str
    permissions: List[str] = []


class CurrentUserProfile(BaseModel):
    id: UUID
    full_name: str
    email: Optional[str] = None
    phone: Optional[str] = None
    status: RecordStatus
    last_login_at: Optional[datetime] = None
    institute_roles: List[dict] = []
    branches: List[BranchAccessItem] = []

    model_config = ConfigDict(from_attributes=True)
