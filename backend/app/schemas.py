from __future__ import annotations
from datetime import date
from typing import List, Literal, Optional

from pydantic import BaseModel, EmailStr, Field

RoleName = Literal["super_admin", "branch_admin", "faculty", "student"]
AttendanceStatusName = Literal["present", "absent", "late", "leave"]
PaymentMethodName = Literal["cash", "upi", "card", "bank_transfer", "cheque"]


# ---- auth -------------------------------------------------------------
class LoginIn(BaseModel):
    email: EmailStr
    password: str


class TokenOut(BaseModel):
    access_token: str
    token_type: str = "bearer"


class MeOut(BaseModel):
    id: int
    email: str
    full_name: str
    role: RoleName
    branch_id: Optional[int] = None
    branch_name: Optional[str] = None


class ChangePasswordIn(BaseModel):
    current_password: str
    new_password: str = Field(min_length=8, max_length=72)


# ---- branches ---------------------------------------------------------
class BranchIn(BaseModel):
    code: str = Field(min_length=2, max_length=10)
    name: str = Field(min_length=2, max_length=120)
    city: str = Field(min_length=2, max_length=80)
    address: str = ""
    phone: str = ""


class BranchPatch(BaseModel):
    name: Optional[str] = None
    city: Optional[str] = None
    address: Optional[str] = None
    phone: Optional[str] = None
    is_active: Optional[bool] = None


class BranchOut(BaseModel):
    id: int
    code: str
    name: str
    city: str
    address: str
    phone: str
    is_active: bool


class BranchAdminIn(BaseModel):
    email: EmailStr
    password: str = Field(min_length=8, max_length=72)
    full_name: str = Field(min_length=2, max_length=120)
    phone: str = ""


# ---- students ---------------------------------------------------------
class StudentIn(BaseModel):
    email: EmailStr
    password: str = Field(min_length=8, max_length=72)
    full_name: str = Field(min_length=2, max_length=120)
    phone: str = ""
    class_level: str = ""
    guardian_name: str = ""
    guardian_phone: str = ""
    branch_id: Optional[int] = None


class StudentPatch(BaseModel):
    full_name: Optional[str] = None
    phone: Optional[str] = None
    class_level: Optional[str] = None
    guardian_name: Optional[str] = None
    guardian_phone: Optional[str] = None
    is_active: Optional[bool] = None


class StudentOut(BaseModel):
    id: int
    user_id: int
    branch_id: int
    admission_no: str
    full_name: str
    email: str
    phone: str
    class_level: str
    guardian_name: str
    guardian_phone: str
    joined_on: date
    is_active: bool


# ---- faculty ----------------------------------------------------------
class FacultyIn(BaseModel):
    email: EmailStr
    password: str = Field(min_length=8, max_length=72)
    full_name: str = Field(min_length=2, max_length=120)
    phone: str = ""
    subjects: str = ""
    qualification: str = ""
    branch_id: Optional[int] = None


class FacultyPatch(BaseModel):
    full_name: Optional[str] = None
    phone: Optional[str] = None
    subjects: Optional[str] = None
    qualification: Optional[str] = None
    is_active: Optional[bool] = None


class FacultyOut(BaseModel):
    id: int
    user_id: int
    branch_id: int
    employee_code: str
    full_name: str
    email: str
    phone: str
    subjects: str
    qualification: str
    is_active: bool


# ---- batches ----------------------------------------------------------
class BatchIn(BaseModel):
    name: str = Field(min_length=2, max_length=120)
    class_level: str = ""
    subject: str = ""
    faculty_id: Optional[int] = None
    schedule: str = ""
    start_date: Optional[date] = None
    fee_amount: int = Field(default=0, ge=0)
    branch_id: Optional[int] = None


class BatchPatch(BaseModel):
    name: Optional[str] = None
    class_level: Optional[str] = None
    subject: Optional[str] = None
    faculty_id: Optional[int] = None
    schedule: Optional[str] = None
    fee_amount: Optional[int] = Field(default=None, ge=0)
    is_active: Optional[bool] = None


class BatchOut(BaseModel):
    id: int
    branch_id: int
    name: str
    class_level: str
    subject: str
    faculty_id: Optional[int] = None
    faculty_name: Optional[str] = None
    schedule: str
    start_date: date
    fee_amount: int
    is_active: bool
    student_count: int = 0


class EnrollIn(BaseModel):
    student_id: int


# ---- attendance -------------------------------------------------------
class AttendanceEntry(BaseModel):
    student_id: int
    status: AttendanceStatusName
    note: str = ""


class AttendanceMarkIn(BaseModel):
    batch_id: int
    on_date: date
    records: List[AttendanceEntry] = Field(min_length=1)


class AttendanceOut(BaseModel):
    id: int
    batch_id: int
    student_id: int
    on_date: date
    status: AttendanceStatusName
    note: str


class AttendanceSummary(BaseModel):
    student_id: int
    total: int
    present: int
    absent: int
    late: int
    leave: int
    percentage: float


# ---- fees -------------------------------------------------------------
class InvoiceIn(BaseModel):
    student_id: int
    batch_id: Optional[int] = None
    title: str = Field(min_length=2, max_length=120)
    amount: int = Field(gt=0)
    due_date: date


class BulkInvoiceIn(BaseModel):
    batch_id: int
    title: str = Field(min_length=2, max_length=120)
    due_date: date
    amount: Optional[int] = Field(default=None, gt=0)


class PaymentIn(BaseModel):
    invoice_id: int
    amount: int = Field(gt=0)
    method: PaymentMethodName
    reference: str = ""
    paid_on: Optional[date] = None
    note: str = ""


class PaymentOut(BaseModel):
    id: int
    invoice_id: int
    amount: int
    method: PaymentMethodName
    reference: str
    paid_on: date
    note: str


class InvoiceOut(BaseModel):
    id: int
    branch_id: int
    student_id: int
    student_name: Optional[str] = None
    batch_id: Optional[int] = None
    title: str
    amount: int
    due_date: date
    paid: int
    balance: int
    status: Literal["paid", "partial", "pending", "overdue"]
    payments: List[PaymentOut] = []
