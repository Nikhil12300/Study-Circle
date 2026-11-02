from datetime import datetime
from typing import Optional
from uuid import UUID
from pydantic import BaseModel, ConfigDict, EmailStr
from app.models.enums import RecordStatus


class InstituteBase(BaseModel):
    name: str
    legal_name: Optional[str] = None
    email: Optional[EmailStr] = None
    phone: Optional[str] = None
    logo_url: Optional[str] = None
    timezone: str = "Asia/Kolkata"
    currency: str = "INR"
    status: RecordStatus = RecordStatus.ACTIVE


class InstituteCreate(InstituteBase):
    pass


class InstituteUpdate(BaseModel):
    name: Optional[str] = None
    legal_name: Optional[str] = None
    email: Optional[EmailStr] = None
    phone: Optional[str] = None
    logo_url: Optional[str] = None
    timezone: Optional[str] = None
    currency: Optional[str] = None
    status: Optional[RecordStatus] = None


class InstituteOut(InstituteBase):
    id: UUID
    created_at: datetime
    updated_at: datetime

    model_config = ConfigDict(from_attributes=True)
