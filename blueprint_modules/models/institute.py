import uuid
from typing import TYPE_CHECKING, List, Optional
from sqlalchemy import String, Text, Enum as SQLEnum
from sqlalchemy.dialects.postgresql import UUID
from sqlalchemy.orm import Mapped, mapped_column, relationship
from app.db.session import Base
from app.models.base import TimestampMixin
from app.models.enums import RecordStatus

if TYPE_CHECKING:
    from app.models.branch import Branch
    from app.models.role import UserRoleAssignment


class Institute(Base, TimestampMixin):
    __tablename__ = "institutes"

    id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True),
        primary_key=True,
        default=uuid.uuid4,
    )
    name: Mapped[str] = mapped_column(String(180), nullable=False)
    legal_name: Mapped[Optional[str]] = mapped_column(String(220), nullable=True)
    email: Mapped[Optional[str]] = mapped_column(String(255), nullable=True)
    phone: Mapped[Optional[str]] = mapped_column(String(30), nullable=True)
    logo_url: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    timezone: Mapped[str] = mapped_column(String(80), nullable=False, default="Asia/Kolkata")
    currency: Mapped[str] = mapped_column(String(3), nullable=False, default="INR")
    status: Mapped[RecordStatus] = mapped_column(
        SQLEnum(RecordStatus, name="record_status", native_enum=True),
        nullable=False,
        default=RecordStatus.ACTIVE,
    )

    # Relationships
    branches: Mapped[List["Branch"]] = relationship("Branch", back_populates="institute", cascade="all, delete-orphan")
    role_assignments: Mapped[List["UserRoleAssignment"]] = relationship("UserRoleAssignment", back_populates="institute")
