"""Data model.

Multi-branch rule: every tenant-owned table carries a non-null ``branch_id``.
Only ``users`` of role ``super_admin`` have a null branch (they span all branches).
Money is stored as whole rupees (integers) to avoid float rounding.
"""
from __future__ import annotations
import enum
from datetime import date, datetime, timezone
from typing import Optional

from sqlalchemy import Boolean, Date, DateTime, Float, ForeignKey, Index, Integer, String, Text, UniqueConstraint
from sqlalchemy.orm import Mapped, mapped_column, relationship

from .database import Base


def _now() -> datetime:
    return datetime.now(timezone.utc)


class Role(str, enum.Enum):
    super_admin = "super_admin"
    branch_admin = "branch_admin"
    faculty = "faculty"
    student = "student"
    parent = "parent"


class AttendanceStatus(str, enum.Enum):
    present = "present"
    absent = "absent"
    late = "late"
    leave = "leave"


class PaymentMethod(str, enum.Enum):
    cash = "cash"
    upi = "upi"
    card = "card"
    bank_transfer = "bank_transfer"
    cheque = "cheque"


class Branch(Base):
    __tablename__ = "branches"

    id: Mapped[int] = mapped_column(primary_key=True)
    code: Mapped[str] = mapped_column(String(10), unique=True)
    name: Mapped[str] = mapped_column(String(120))
    city: Mapped[str] = mapped_column(String(80))
    address: Mapped[str] = mapped_column(String(255), default="")
    phone: Mapped[str] = mapped_column(String(20), default="")
    is_active: Mapped[bool] = mapped_column(Boolean, default=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=_now)


class User(Base):
    __tablename__ = "users"

    id: Mapped[int] = mapped_column(primary_key=True)
    email: Mapped[str] = mapped_column(String(255), unique=True, index=True)
    password_hash: Mapped[str] = mapped_column(String(255))
    full_name: Mapped[str] = mapped_column(String(120))
    phone: Mapped[str] = mapped_column(String(20), default="")
    role: Mapped[str] = mapped_column(String(20), index=True)
    branch_id: Mapped[Optional[int]] = mapped_column(ForeignKey("branches.id"), nullable=True, index=True)
    is_active: Mapped[bool] = mapped_column(Boolean, default=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=_now)

    branch: Mapped[Optional[Branch]] = relationship()


class StudentProfile(Base):
    __tablename__ = "student_profiles"
    __table_args__ = (UniqueConstraint("branch_id", "admission_no"),)

    id: Mapped[int] = mapped_column(primary_key=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id"), unique=True)
    parent_user_id: Mapped[Optional[int]] = mapped_column(ForeignKey("users.id"), nullable=True, index=True)
    branch_id: Mapped[int] = mapped_column(ForeignKey("branches.id"), index=True)
    admission_no: Mapped[str] = mapped_column(String(30))
    class_level: Mapped[str] = mapped_column(String(20), default="")
    guardian_name: Mapped[str] = mapped_column(String(120), default="")
    guardian_phone: Mapped[str] = mapped_column(String(20), default="")
    guardian_email: Mapped[Optional[str]] = mapped_column(String(255), nullable=True)
    joined_on: Mapped[date] = mapped_column(Date, default=date.today)

    user: Mapped[User] = relationship(foreign_keys=[user_id], lazy="joined")
    parent_user: Mapped[Optional[User]] = relationship(foreign_keys=[parent_user_id], lazy="joined")


class FacultyProfile(Base):
    __tablename__ = "faculty_profiles"
    __table_args__ = (UniqueConstraint("branch_id", "employee_code"),)

    id: Mapped[int] = mapped_column(primary_key=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id"), unique=True)
    branch_id: Mapped[int] = mapped_column(ForeignKey("branches.id"), index=True)
    employee_code: Mapped[str] = mapped_column(String(30))
    subjects: Mapped[str] = mapped_column(String(255), default="")
    qualification: Mapped[str] = mapped_column(String(255), default="")

    user: Mapped[User] = relationship(lazy="joined")


class Batch(Base):
    __tablename__ = "batches"

    id: Mapped[int] = mapped_column(primary_key=True)
    branch_id: Mapped[int] = mapped_column(ForeignKey("branches.id"), index=True)
    name: Mapped[str] = mapped_column(String(120))
    class_level: Mapped[str] = mapped_column(String(20), default="")
    subject: Mapped[str] = mapped_column(String(80), default="")
    faculty_id: Mapped[Optional[int]] = mapped_column(ForeignKey("faculty_profiles.id"), nullable=True, index=True)
    schedule: Mapped[str] = mapped_column(String(255), default="")
    start_date: Mapped[date] = mapped_column(Date, default=date.today)
    fee_amount: Mapped[int] = mapped_column(Integer, default=0)
    is_active: Mapped[bool] = mapped_column(Boolean, default=True)

    faculty: Mapped[Optional[FacultyProfile]] = relationship(lazy="joined")


class Enrollment(Base):
    __tablename__ = "enrollments"
    __table_args__ = (UniqueConstraint("batch_id", "student_id"),)

    id: Mapped[int] = mapped_column(primary_key=True)
    branch_id: Mapped[int] = mapped_column(ForeignKey("branches.id"), index=True)
    batch_id: Mapped[int] = mapped_column(ForeignKey("batches.id"), index=True)
    student_id: Mapped[int] = mapped_column(ForeignKey("student_profiles.id"), index=True)
    enrolled_on: Mapped[date] = mapped_column(Date, default=date.today)

    student: Mapped[StudentProfile] = relationship(lazy="joined")


class AttendanceRecord(Base):
    __tablename__ = "attendance_records"
    __table_args__ = (
        UniqueConstraint("batch_id", "student_id", "on_date"),
        Index("ix_att_branch_date", "branch_id", "on_date"),
    )

    id: Mapped[int] = mapped_column(primary_key=True)
    branch_id: Mapped[int] = mapped_column(ForeignKey("branches.id"))
    batch_id: Mapped[int] = mapped_column(ForeignKey("batches.id"), index=True)
    student_id: Mapped[int] = mapped_column(ForeignKey("student_profiles.id"), index=True)
    on_date: Mapped[date] = mapped_column(Date)
    status: Mapped[str] = mapped_column(String(10))
    note: Mapped[str] = mapped_column(String(255), default="")
    marked_by: Mapped[int] = mapped_column(ForeignKey("users.id"))
    alert_sent_at: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True), nullable=True)
    alert_channel: Mapped[Optional[str]] = mapped_column(String(20), nullable=True)


class AttendanceNotification(Base):
    __tablename__ = "attendance_notifications"

    id: Mapped[int] = mapped_column(primary_key=True)
    branch_id: Mapped[int] = mapped_column(ForeignKey("branches.id"), index=True)
    student_id: Mapped[int] = mapped_column(ForeignKey("student_profiles.id"), index=True)
    batch_id: Mapped[Optional[int]] = mapped_column(ForeignKey("batches.id"), nullable=True, index=True)
    record_id: Mapped[Optional[int]] = mapped_column(ForeignKey("attendance_records.id"), nullable=True, index=True)
    notification_type: Mapped[str] = mapped_column(String(30))  # "daily_absence", "daily_late", "chronic_defaulter"
    channel: Mapped[str] = mapped_column(String(20), default="whatsapp")  # "whatsapp", "sms"
    recipient_name: Mapped[str] = mapped_column(String(120))
    recipient_phone: Mapped[str] = mapped_column(String(30))
    message_text: Mapped[str] = mapped_column(Text)
    status: Mapped[str] = mapped_column(String(20), default="sent")  # "sent", "failed"
    sent_by_user_id: Mapped[int] = mapped_column(ForeignKey("users.id"))
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=_now)

    branch: Mapped["Branch"] = relationship(lazy="selectin")
    student: Mapped["StudentProfile"] = relationship(lazy="selectin")
    batch: Mapped[Optional["Batch"]] = relationship(lazy="selectin")


class WeeklyDigestNotification(Base):
    __tablename__ = "weekly_digest_notifications"

    id: Mapped[int] = mapped_column(primary_key=True)
    branch_id: Mapped[int] = mapped_column(ForeignKey("branches.id"), index=True)
    student_id: Mapped[int] = mapped_column(ForeignKey("student_profiles.id"), index=True)
    batch_id: Mapped[Optional[int]] = mapped_column(ForeignKey("batches.id"), nullable=True, index=True)
    week_start: Mapped[date] = mapped_column(Date)
    week_end: Mapped[date] = mapped_column(Date)
    channel: Mapped[str] = mapped_column(String(20), default="whatsapp")  # "whatsapp", "sms", "both"
    recipient_name: Mapped[str] = mapped_column(String(120))
    recipient_phone: Mapped[str] = mapped_column(String(30))
    attendance_summary: Mapped[str] = mapped_column(String(120), default="")
    exams_summary: Mapped[str] = mapped_column(String(200), default="")
    message_text: Mapped[str] = mapped_column(Text)
    status: Mapped[str] = mapped_column(String(20), default="sent")  # "sent", "failed"
    sent_by_user_id: Mapped[int] = mapped_column(ForeignKey("users.id"))
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=_now)

    branch: Mapped["Branch"] = relationship(lazy="selectin")
    student: Mapped["StudentProfile"] = relationship(lazy="selectin")
    batch: Mapped[Optional["Batch"]] = relationship(lazy="selectin")


class FeeInvoice(Base):
    __tablename__ = "fee_invoices"

    id: Mapped[int] = mapped_column(primary_key=True)
    branch_id: Mapped[int] = mapped_column(ForeignKey("branches.id"), index=True)
    student_id: Mapped[int] = mapped_column(ForeignKey("student_profiles.id"), index=True)
    batch_id: Mapped[Optional[int]] = mapped_column(ForeignKey("batches.id"), nullable=True)
    title: Mapped[str] = mapped_column(String(120))
    amount: Mapped[int] = mapped_column(Integer)
    due_date: Mapped[date] = mapped_column(Date)
    installment_no: Mapped[Optional[int]] = mapped_column(Integer, nullable=True)
    total_installments: Mapped[Optional[int]] = mapped_column(Integer, nullable=True)
    plan_name: Mapped[Optional[str]] = mapped_column(String(120), nullable=True)
    is_pdc_backed: Mapped[bool] = mapped_column(Boolean, default=False)
    reminder_sent_at: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True), nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=_now)

    payments: Mapped[list["FeePayment"]] = relationship(back_populates="invoice", lazy="selectin")
    pdc: Mapped[Optional["PostDatedCheque"]] = relationship(back_populates="invoice", uselist=False, lazy="selectin")


class PostDatedCheque(Base):
    __tablename__ = "post_dated_cheques"
    __table_args__ = (
        Index("ix_pdc_branch_status", "branch_id", "status"),
        Index("ix_pdc_cheque_date", "cheque_date"),
        Index("ix_pdc_student", "student_id"),
    )

    id: Mapped[int] = mapped_column(primary_key=True)
    branch_id: Mapped[int] = mapped_column(ForeignKey("branches.id"), index=True)
    student_id: Mapped[int] = mapped_column(ForeignKey("student_profiles.id"), index=True)
    invoice_id: Mapped[Optional[int]] = mapped_column(ForeignKey("fee_invoices.id"), nullable=True, index=True)
    payment_id: Mapped[Optional[int]] = mapped_column(ForeignKey("fee_payments.id"), nullable=True)

    cheque_number: Mapped[str] = mapped_column(String(40))
    bank_name: Mapped[str] = mapped_column(String(100))
    bank_branch: Mapped[str] = mapped_column(String(100), default="Surat")
    cheque_date: Mapped[date] = mapped_column(Date)
    amount: Mapped[int] = mapped_column(Integer)
    account_holder: Mapped[str] = mapped_column(String(120))
    status: Mapped[str] = mapped_column(String(20), default="in_hand")  # in_hand, deposited, cleared, bounced, returned, cancelled

    deposited_on: Mapped[Optional[date]] = mapped_column(Date, nullable=True)
    cleared_on: Mapped[Optional[date]] = mapped_column(Date, nullable=True)
    bounced_on: Mapped[Optional[date]] = mapped_column(Date, nullable=True)
    bounce_reason: Mapped[Optional[str]] = mapped_column(String(200), nullable=True)
    bounce_charge: Mapped[int] = mapped_column(Integer, default=0)
    received_by: Mapped[int] = mapped_column(ForeignKey("users.id"))
    notes: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=_now)

    branch: Mapped["Branch"] = relationship(lazy="joined")
    student: Mapped["StudentProfile"] = relationship(lazy="joined")
    invoice: Mapped[Optional["FeeInvoice"]] = relationship(back_populates="pdc", lazy="joined")
    payment: Mapped[Optional["FeePayment"]] = relationship(lazy="joined")
    receiver: Mapped["User"] = relationship(foreign_keys=[received_by], lazy="joined")


class FeePayment(Base):
    __tablename__ = "fee_payments"

    id: Mapped[int] = mapped_column(primary_key=True)
    branch_id: Mapped[int] = mapped_column(ForeignKey("branches.id"), index=True)
    invoice_id: Mapped[int] = mapped_column(ForeignKey("fee_invoices.id"), index=True)
    amount: Mapped[int] = mapped_column(Integer)
    method: Mapped[str] = mapped_column(String(20))
    reference: Mapped[str] = mapped_column(String(80), default="")
    paid_on: Mapped[date] = mapped_column(Date, default=date.today)
    received_by: Mapped[int] = mapped_column(ForeignKey("users.id"))
    note: Mapped[str] = mapped_column(Text, default="")

    invoice: Mapped[FeeInvoice] = relationship(back_populates="payments")


class Exam(Base):
    __tablename__ = "exams"

    id: Mapped[int] = mapped_column(primary_key=True)
    branch_id: Mapped[int] = mapped_column(ForeignKey("branches.id"), index=True)
    batch_id: Mapped[int] = mapped_column(ForeignKey("batches.id"), index=True)
    title: Mapped[str] = mapped_column(String(120))
    exam_type: Mapped[str] = mapped_column(String(30), default="unit_test")
    subject: Mapped[str] = mapped_column(String(80), default="")
    total_marks: Mapped[float] = mapped_column(Float, default=100.0)
    passing_marks: Mapped[float] = mapped_column(Float, default=33.0)
    exam_date: Mapped[date] = mapped_column(Date, default=date.today)
    created_by: Mapped[int] = mapped_column(ForeignKey("users.id"))
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=_now)

    batch: Mapped[Batch] = relationship(lazy="joined")
    results: Mapped[list["ExamResult"]] = relationship(back_populates="exam", cascade="all, delete-orphan", lazy="selectin")
    admit_cards: Mapped[list["AdmitCard"]] = relationship(back_populates="exam", cascade="all, delete-orphan", lazy="selectin")


class ExamResult(Base):
    __tablename__ = "exam_results"
    __table_args__ = (
        UniqueConstraint("exam_id", "student_id"),
        Index("ix_exam_res_student", "student_id"),
    )

    id: Mapped[int] = mapped_column(primary_key=True)
    branch_id: Mapped[int] = mapped_column(ForeignKey("branches.id"), index=True)
    exam_id: Mapped[int] = mapped_column(ForeignKey("exams.id"), index=True)
    student_id: Mapped[int] = mapped_column(ForeignKey("student_profiles.id"), index=True)
    marks_obtained: Mapped[Optional[float]] = mapped_column(Float, nullable=True)
    is_absent: Mapped[bool] = mapped_column(Boolean, default=False)
    remarks: Mapped[str] = mapped_column(String(255), default="")
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=_now)

    exam: Mapped[Exam] = relationship(back_populates="results")
    student: Mapped[StudentProfile] = relationship(lazy="joined")


class AdmitCard(Base):
    __tablename__ = "admit_cards"
    __table_args__ = (
        UniqueConstraint("exam_id", "student_id"),
        Index("ix_admit_card_roll", "roll_number"),
        Index("ix_admit_card_qr", "qr_payload"),
    )

    id: Mapped[int] = mapped_column(primary_key=True)
    branch_id: Mapped[int] = mapped_column(ForeignKey("branches.id"), index=True)
    exam_id: Mapped[int] = mapped_column(ForeignKey("exams.id"), index=True)
    student_id: Mapped[int] = mapped_column(ForeignKey("student_profiles.id"), index=True)
    roll_number: Mapped[str] = mapped_column(String(50))
    center_name: Mapped[str] = mapped_column(String(150), default="Study Circle Academic Campus, Ghod Dod Road, Surat")
    center_code: Mapped[str] = mapped_column(String(30), default="SC-SUR-01")
    room_no: Mapped[str] = mapped_column(String(50), default="Hall 1 - Room 101")
    desk_no: Mapped[str] = mapped_column(String(30), default="D-01")
    reporting_time: Mapped[str] = mapped_column(String(30), default="09:00 AM")
    exam_start_time: Mapped[str] = mapped_column(String(30), default="09:30 AM")
    exam_end_time: Mapped[str] = mapped_column(String(30), default="12:30 PM")
    status: Mapped[str] = mapped_column(String(20), default="active")  # active, provisional, cancelled
    attendance_status: Mapped[str] = mapped_column(String(30), default="eligible")  # eligible, conditionally_permitted, shortage_warning
    attendance_percentage: Mapped[Optional[float]] = mapped_column(Float, nullable=True)
    fee_clearance_status: Mapped[str] = mapped_column(String(30), default="cleared")  # cleared, pending_clearance, exempted
    instructions: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    qr_payload: Mapped[str] = mapped_column(String(150), default="")
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=_now)
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=_now, onupdate=_now)

    branch: Mapped[Branch] = relationship(lazy="joined")
    exam: Mapped[Exam] = relationship(back_populates="admit_cards", lazy="joined")
    student: Mapped[StudentProfile] = relationship(lazy="joined")


class TimetableSlot(Base):
    __tablename__ = "timetable_slots"
    __table_args__ = (
        Index("ix_slot_branch_day", "branch_id", "day_of_week"),
    )

    id: Mapped[int] = mapped_column(primary_key=True)
    branch_id: Mapped[int] = mapped_column(ForeignKey("branches.id"), index=True)
    batch_id: Mapped[int] = mapped_column(ForeignKey("batches.id"), index=True)
    faculty_id: Mapped[Optional[int]] = mapped_column(ForeignKey("faculty_profiles.id"), nullable=True, index=True)
    day_of_week: Mapped[str] = mapped_column(String(15))
    start_time: Mapped[str] = mapped_column(String(10))
    end_time: Mapped[str] = mapped_column(String(10))
    room_name: Mapped[str] = mapped_column(String(80), default="Main Classroom")
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=_now)

    batch: Mapped[Batch] = relationship(lazy="joined")
    faculty: Mapped[Optional[FacultyProfile]] = relationship(lazy="joined")


class SyllabusChapter(Base):
    __tablename__ = "syllabus_chapters"
    __table_args__ = (
        Index("ix_syllabus_batch", "batch_id"),
        Index("ix_syllabus_branch", "branch_id"),
    )

    id: Mapped[int] = mapped_column(primary_key=True)
    branch_id: Mapped[int] = mapped_column(ForeignKey("branches.id"), index=True)
    batch_id: Mapped[int] = mapped_column(ForeignKey("batches.id"), index=True)
    subject: Mapped[str] = mapped_column(String(80))
    chapter_number: Mapped[int] = mapped_column(Integer, default=1)
    chapter_title: Mapped[str] = mapped_column(String(150))
    total_lectures_planned: Mapped[int] = mapped_column(Integer, default=5)
    lectures_completed: Mapped[int] = mapped_column(Integer, default=0)
    status: Mapped[str] = mapped_column(String(30), default="not_started")  # not_started, in_progress, completed, revision_done
    target_completion_date: Mapped[Optional[date]] = mapped_column(Date, nullable=True)
    actual_completion_date: Mapped[Optional[date]] = mapped_column(Date, nullable=True)
    notes: Mapped[str] = mapped_column(String(255), default="")
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=_now)
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=_now, onupdate=_now)

    batch: Mapped[Batch] = relationship(lazy="joined")


class AcademicMilestone(Base):
    __tablename__ = "academic_milestones"
    __table_args__ = (
        Index("ix_milestone_branch", "branch_id"),
    )

    id: Mapped[int] = mapped_column(primary_key=True)
    branch_id: Mapped[int] = mapped_column(ForeignKey("branches.id"), index=True)
    batch_id: Mapped[Optional[int]] = mapped_column(ForeignKey("batches.id"), nullable=True, index=True)
    class_level: Mapped[Optional[str]] = mapped_column(String(20), nullable=True)
    title: Mapped[str] = mapped_column(String(150))
    milestone_type: Mapped[str] = mapped_column(String(40), default="syllabus_deadline")  # syllabus_deadline, term_exam, mock_board, practical_submission, crash_course
    target_date: Mapped[date] = mapped_column(Date)
    status: Mapped[str] = mapped_column(String(30), default="pending")  # pending, achieved, delayed
    description: Mapped[str] = mapped_column(String(255), default="")
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=_now)

    batch: Mapped[Optional[Batch]] = relationship(lazy="joined")


class Assignment(Base):
    __tablename__ = "assignments"
    __table_args__ = (
        Index("ix_asgn_batch", "batch_id"),
        Index("ix_asgn_branch", "branch_id"),
    )

    id: Mapped[int] = mapped_column(primary_key=True)
    branch_id: Mapped[int] = mapped_column(ForeignKey("branches.id"), index=True)
    batch_id: Mapped[int] = mapped_column(ForeignKey("batches.id"), index=True)
    chapter_id: Mapped[Optional[int]] = mapped_column(ForeignKey("syllabus_chapters.id"), nullable=True, index=True)
    title: Mapped[str] = mapped_column(String(150))
    assignment_type: Mapped[str] = mapped_column(String(40), default="dpp")  # dpp, ncert_exercise, pyq_sheet, revision_worksheet
    subject: Mapped[str] = mapped_column(String(80))
    assigned_date: Mapped[date] = mapped_column(Date, default=date.today)
    due_date: Mapped[date] = mapped_column(Date)
    max_marks: Mapped[float] = mapped_column(Float, default=20.0)
    instructions: Mapped[str] = mapped_column(String(500), default="")
    created_by: Mapped[int] = mapped_column(ForeignKey("users.id"))
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=_now)

    batch: Mapped[Batch] = relationship(lazy="joined")
    chapter: Mapped[Optional[SyllabusChapter]] = relationship(lazy="joined")
    submissions: Mapped[list["AssignmentSubmission"]] = relationship(back_populates="assignment", cascade="all, delete-orphan", lazy="selectin")


class AssignmentSubmission(Base):
    __tablename__ = "assignment_submissions"
    __table_args__ = (
        UniqueConstraint("assignment_id", "student_id"),
        Index("ix_asgn_sub_student", "student_id"),
    )

    id: Mapped[int] = mapped_column(primary_key=True)
    branch_id: Mapped[int] = mapped_column(ForeignKey("branches.id"), index=True)
    assignment_id: Mapped[int] = mapped_column(ForeignKey("assignments.id"), index=True)
    student_id: Mapped[int] = mapped_column(ForeignKey("student_profiles.id"), index=True)
    status: Mapped[str] = mapped_column(String(30), default="pending")  # pending, submitted, checked, late
    submitted_on: Mapped[Optional[date]] = mapped_column(Date, nullable=True)
    marks_obtained: Mapped[Optional[float]] = mapped_column(Float, nullable=True)
    faculty_remarks: Mapped[str] = mapped_column(String(255), default="")
    checked_by: Mapped[Optional[int]] = mapped_column(ForeignKey("users.id"), nullable=True)
    checked_on: Mapped[Optional[date]] = mapped_column(Date, nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=_now)

    assignment: Mapped[Assignment] = relationship(back_populates="submissions")
    student: Mapped[StudentProfile] = relationship(lazy="joined")


class Doubt(Base):
    __tablename__ = "doubts"
    __table_args__ = (
        Index("ix_doubt_branch", "branch_id"),
        Index("ix_doubt_batch", "batch_id"),
        Index("ix_doubt_student", "student_id"),
    )

    id: Mapped[int] = mapped_column(primary_key=True)
    branch_id: Mapped[int] = mapped_column(ForeignKey("branches.id"), index=True)
    batch_id: Mapped[int] = mapped_column(ForeignKey("batches.id"), index=True)
    student_id: Mapped[int] = mapped_column(ForeignKey("student_profiles.id"), index=True)
    chapter_id: Mapped[Optional[int]] = mapped_column(ForeignKey("syllabus_chapters.id"), nullable=True, index=True)
    subject: Mapped[str] = mapped_column(String(80))
    title: Mapped[str] = mapped_column(String(200))
    question: Mapped[str] = mapped_column(Text)
    image_url: Mapped[Optional[str]] = mapped_column(String(500), nullable=True)
    status: Mapped[str] = mapped_column(String(30), default="open")  # open, answered, resolved
    urgency: Mapped[str] = mapped_column(String(20), default="normal")  # normal, urgent
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=_now)
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=_now, onupdate=_now)

    branch: Mapped[Branch] = relationship(lazy="joined")
    batch: Mapped[Batch] = relationship(lazy="joined")
    student: Mapped[StudentProfile] = relationship(lazy="joined")
    chapter: Mapped[Optional[SyllabusChapter]] = relationship(lazy="joined")
    replies: Mapped[list["DoubtReply"]] = relationship(
        back_populates="doubt",
        cascade="all, delete-orphan",
        lazy="selectin",
        order_by="DoubtReply.created_at.asc()",
    )


class DoubtReply(Base):
    __tablename__ = "doubt_replies"
    __table_args__ = (
        Index("ix_reply_doubt", "doubt_id"),
    )

    id: Mapped[int] = mapped_column(primary_key=True)
    doubt_id: Mapped[int] = mapped_column(ForeignKey("doubts.id"), index=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id"))
    reply_text: Mapped[str] = mapped_column(Text)
    is_faculty_answer: Mapped[bool] = mapped_column(Boolean, default=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=_now)

    doubt: Mapped[Doubt] = relationship(back_populates="replies")
    user: Mapped[User] = relationship(lazy="joined")


class OMRSheet(Base):
    __tablename__ = "omr_sheets"
    __table_args__ = (
        Index("ix_omr_branch", "branch_id"),
        Index("ix_omr_batch", "batch_id"),
        Index("ix_omr_exam", "exam_id"),
    )

    id: Mapped[int] = mapped_column(primary_key=True)
    branch_id: Mapped[int] = mapped_column(ForeignKey("branches.id"), index=True)
    batch_id: Mapped[int] = mapped_column(ForeignKey("batches.id"), index=True)
    exam_id: Mapped[int] = mapped_column(ForeignKey("exams.id"), index=True)
    title: Mapped[str] = mapped_column(String(150))
    subject: Mapped[str] = mapped_column(String(80))
    num_questions: Mapped[int] = mapped_column(Integer, default=50)  # 20, 50, 100
    options_per_question: Mapped[int] = mapped_column(Integer, default=4)  # 4 (A, B, C, D)
    correct_marks: Mapped[float] = mapped_column(Float, default=1.0)
    negative_marks: Mapped[float] = mapped_column(Float, default=0.0)
    answer_key: Mapped[str] = mapped_column(Text, default="{}")  # JSON string {"1": "A", "2": "C", ...}
    created_by: Mapped[int] = mapped_column(ForeignKey("users.id"))
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=_now)

    branch: Mapped[Branch] = relationship(lazy="joined")
    batch: Mapped[Batch] = relationship(lazy="joined")
    exam: Mapped[Exam] = relationship(lazy="joined")
    submissions: Mapped[list["OMRSubmission"]] = relationship(
        back_populates="omr_sheet",
        cascade="all, delete-orphan",
        lazy="selectin",
        order_by="OMRSubmission.total_score.desc()",
    )


class OMRSubmission(Base):
    __tablename__ = "omr_submissions"
    __table_args__ = (
        UniqueConstraint("omr_sheet_id", "student_id"),
        Index("ix_omr_sub_student", "student_id"),
    )

    id: Mapped[int] = mapped_column(primary_key=True)
    branch_id: Mapped[int] = mapped_column(ForeignKey("branches.id"), index=True)
    omr_sheet_id: Mapped[int] = mapped_column(ForeignKey("omr_sheets.id"), index=True)
    student_id: Mapped[int] = mapped_column(ForeignKey("student_profiles.id"), index=True)
    student_responses: Mapped[str] = mapped_column(Text, default="{}")  # JSON string {"1": "A", "2": "B", ...}
    correct_count: Mapped[int] = mapped_column(Integer, default=0)
    incorrect_count: Mapped[int] = mapped_column(Integer, default=0)
    unattempted_count: Mapped[int] = mapped_column(Integer, default=0)
    total_score: Mapped[float] = mapped_column(Float, default=0.0)
    percentage: Mapped[float] = mapped_column(Float, default=0.0)
    synced_to_exam_result: Mapped[bool] = mapped_column(Boolean, default=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=_now)

    omr_sheet: Mapped[OMRSheet] = relationship(back_populates="submissions")
    student: Mapped[StudentProfile] = relationship(lazy="joined")


class FeedbackSurvey(Base):
    __tablename__ = "feedback_surveys"

    id: Mapped[int] = mapped_column(primary_key=True)
    branch_id: Mapped[Optional[int]] = mapped_column(ForeignKey("branches.id"), nullable=True, index=True)
    title: Mapped[str] = mapped_column(String(160))
    description: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    academic_year: Mapped[str] = mapped_column(String(20), default="2026-2027")
    term: Mapped[str] = mapped_column(String(40), default="Term 1")
    start_date: Mapped[date] = mapped_column(Date)
    end_date: Mapped[date] = mapped_column(Date)
    status: Mapped[str] = mapped_column(String(20), default="active")  # active, closed, draft
    created_by: Mapped[int] = mapped_column(ForeignKey("users.id"))
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=_now)

    branch: Mapped[Optional[Branch]] = relationship(lazy="joined")
    feedbacks: Mapped[list["FacultyFeedback"]] = relationship(
        back_populates="survey",
        cascade="all, delete-orphan",
        lazy="selectin",
    )


class FacultyFeedback(Base):
    __tablename__ = "faculty_feedback"
    __table_args__ = (
        UniqueConstraint("survey_id", "batch_id", "student_id", name="uq_survey_batch_student_feedback"),
        Index("ix_faculty_feedback_faculty", "faculty_id"),
        Index("ix_faculty_feedback_survey", "survey_id"),
    )

    id: Mapped[int] = mapped_column(primary_key=True)
    survey_id: Mapped[int] = mapped_column(ForeignKey("feedback_surveys.id"), index=True)
    branch_id: Mapped[int] = mapped_column(ForeignKey("branches.id"), index=True)
    batch_id: Mapped[int] = mapped_column(ForeignKey("batches.id"), index=True)
    faculty_id: Mapped[int] = mapped_column(ForeignKey("users.id"), index=True)
    student_id: Mapped[int] = mapped_column(ForeignKey("student_profiles.id"), index=True)

    # 5 criteria rated 1-5
    concept_clarity: Mapped[int] = mapped_column(Integer, default=5)
    teaching_pace: Mapped[int] = mapped_column(Integer, default=5)
    doubt_solving: Mapped[int] = mapped_column(Integer, default=5)
    material_quality: Mapped[int] = mapped_column(Integer, default=5)
    discipline_engagement: Mapped[int] = mapped_column(Integer, default=5)
    overall_rating: Mapped[float] = mapped_column(Float, default=5.0)

    # Sentiment / pace categorical
    pace_feedback: Mapped[str] = mapped_column(String(20), default="just_right")  # too_fast, just_right, too_slow
    strengths: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    suggestions: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    is_anonymous: Mapped[bool] = mapped_column(Boolean, default=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=_now)

    survey: Mapped[FeedbackSurvey] = relationship(back_populates="feedbacks")
    branch: Mapped[Branch] = relationship(lazy="joined")
    batch: Mapped[Batch] = relationship(lazy="joined")
    faculty: Mapped[User] = relationship(foreign_keys=[faculty_id], lazy="joined")
    student: Mapped[StudentProfile] = relationship(foreign_keys=[student_id], lazy="joined")


class PTMEvent(Base):
    __tablename__ = "ptm_events"
    __table_args__ = (
        Index("ix_ptm_event_branch_date", "branch_id", "event_date"),
    )

    id: Mapped[int] = mapped_column(primary_key=True)
    branch_id: Mapped[int] = mapped_column(ForeignKey("branches.id"), index=True)
    title: Mapped[str] = mapped_column(String(160))
    description: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    event_date: Mapped[date] = mapped_column(Date)
    start_time: Mapped[str] = mapped_column(String(10), default="09:00")
    end_time: Mapped[str] = mapped_column(String(10), default="14:00")
    slot_duration_minutes: Mapped[int] = mapped_column(Integer, default=15)
    status: Mapped[str] = mapped_column(String(20), default="upcoming")  # upcoming, ongoing, completed, cancelled
    created_by: Mapped[int] = mapped_column(ForeignKey("users.id"))
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=_now)

    branch: Mapped[Branch] = relationship(lazy="joined")
    slots: Mapped[list["PTMSlot"]] = relationship(
        back_populates="event",
        cascade="all, delete-orphan",
        lazy="selectin",
        order_by="PTMSlot.start_time.asc()",
    )


class PTMSlot(Base):
    __tablename__ = "ptm_slots"
    __table_args__ = (
        UniqueConstraint("event_id", "faculty_id", "start_time", name="uq_ptm_event_faculty_slot"),
        Index("ix_ptm_slot_event", "event_id"),
        Index("ix_ptm_slot_faculty", "faculty_id"),
        Index("ix_ptm_slot_student", "student_id"),
    )

    id: Mapped[int] = mapped_column(primary_key=True)
    event_id: Mapped[int] = mapped_column(ForeignKey("ptm_events.id"), index=True)
    branch_id: Mapped[int] = mapped_column(ForeignKey("branches.id"), index=True)
    faculty_id: Mapped[int] = mapped_column(ForeignKey("users.id"), index=True)
    student_id: Mapped[Optional[int]] = mapped_column(ForeignKey("student_profiles.id"), nullable=True, index=True)

    slot_date: Mapped[date] = mapped_column(Date)
    start_time: Mapped[str] = mapped_column(String(10))
    end_time: Mapped[str] = mapped_column(String(10))
    room_name: Mapped[str] = mapped_column(String(80), default="Staff Cabin 1")
    status: Mapped[str] = mapped_column(String(20), default="available")  # available, booked, completed, cancelled

    parent_name: Mapped[Optional[str]] = mapped_column(String(120), nullable=True)
    parent_phone: Mapped[Optional[str]] = mapped_column(String(20), nullable=True)
    parent_notes: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    faculty_remarks: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    strengths: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    areas_of_improvement: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    parent_commitments: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    follow_up_date: Mapped[Optional[date]] = mapped_column(Date, nullable=True)
    alignment_rating: Mapped[Optional[int]] = mapped_column(Integer, nullable=True)
    booked_at: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True), nullable=True)
    reminder_sent_at: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True), nullable=True)
    summary_sent_at: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True), nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=_now)

    event: Mapped[PTMEvent] = relationship(back_populates="slots")
    branch: Mapped[Branch] = relationship(lazy="joined")
    faculty: Mapped[User] = relationship(foreign_keys=[faculty_id], lazy="joined")
    student: Mapped[Optional[StudentProfile]] = relationship(foreign_keys=[student_id], lazy="joined")
    action_items: Mapped[list["PTMActionItem"]] = relationship(
        back_populates="slot",
        cascade="all, delete-orphan",
        lazy="selectin",
        order_by="PTMActionItem.id.asc()",
    )


class PTMActionItem(Base):
    __tablename__ = "ptm_action_items"
    __table_args__ = (
        Index("ix_ptm_action_slot", "slot_id"),
        Index("ix_ptm_action_student", "student_id"),
        Index("ix_ptm_action_faculty", "faculty_id"),
        Index("ix_ptm_action_status", "status"),
    )

    id: Mapped[int] = mapped_column(primary_key=True)
    slot_id: Mapped[int] = mapped_column(ForeignKey("ptm_slots.id", ondelete="CASCADE"), index=True)
    student_id: Mapped[int] = mapped_column(ForeignKey("student_profiles.id", ondelete="CASCADE"), index=True)
    faculty_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), index=True)
    branch_id: Mapped[int] = mapped_column(ForeignKey("branches.id"), index=True)

    title: Mapped[str] = mapped_column(String(200))
    description: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    category: Mapped[str] = mapped_column(String(50), default="academic")  # academic, attendance, homework, test_prep, behavioral, wellness
    assigned_to: Mapped[str] = mapped_column(String(50), default="student")  # student, parent, faculty, counselor
    priority: Mapped[str] = mapped_column(String(20), default="medium")  # high, medium, low
    due_date: Mapped[Optional[date]] = mapped_column(Date, nullable=True)
    status: Mapped[str] = mapped_column(String(20), default="pending")  # pending, in_progress, completed, cancelled
    completed_at: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True), nullable=True)
    completion_remarks: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=_now)

    slot: Mapped[PTMSlot] = relationship(back_populates="action_items")
    student: Mapped[StudentProfile] = relationship(foreign_keys=[student_id], lazy="joined")
    faculty: Mapped[User] = relationship(foreign_keys=[faculty_id], lazy="joined")
    branch: Mapped[Branch] = relationship(foreign_keys=[branch_id], lazy="joined")


class QuestionPaper(Base):
    __tablename__ = "question_papers"
    __table_args__ = (
        Index("ix_qp_branch", "branch_id"),
        Index("ix_qp_subject_class", "subject", "class_level"),
    )

    id: Mapped[int] = mapped_column(primary_key=True)
    branch_id: Mapped[int] = mapped_column(ForeignKey("branches.id"), index=True)
    batch_id: Mapped[Optional[int]] = mapped_column(ForeignKey("batches.id"), nullable=True, index=True)
    title: Mapped[str] = mapped_column(String(180))
    subject: Mapped[str] = mapped_column(String(80))
    class_level: Mapped[str] = mapped_column(String(20))
    chapters_covered: Mapped[str] = mapped_column(String(255), default="")
    total_marks: Mapped[int] = mapped_column(Integer, default=40)
    duration_minutes: Mapped[int] = mapped_column(Integer, default=90)
    difficulty: Mapped[str] = mapped_column(String(30), default="standard_board")  # easy_foundational, standard_board, rigorous_exemplar
    instructions: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    sections_json: Mapped[str] = mapped_column(Text, default="[]")  # JSON containing sections & questions
    answer_key_json: Mapped[str] = mapped_column(Text, default="{}")  # Quick answer key
    status: Mapped[str] = mapped_column(String(20), default="generated")  # draft, generated, published, archived
    created_by: Mapped[int] = mapped_column(ForeignKey("users.id"))
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=_now)

    branch: Mapped[Branch] = relationship(lazy="joined")
    batch: Mapped[Optional[Batch]] = relationship(lazy="joined")
    author: Mapped[User] = relationship(foreign_keys=[created_by], lazy="joined")


class QuestionBankItem(Base):
    __tablename__ = "question_bank"
    __table_args__ = (
        Index("ix_qb_subject_class_ch", "subject", "class_level", "chapter_number"),
    )

    id: Mapped[int] = mapped_column(primary_key=True)
    class_level: Mapped[str] = mapped_column(String(20))
    subject: Mapped[str] = mapped_column(String(80))
    chapter_number: Mapped[int] = mapped_column(Integer, default=1)
    chapter_title: Mapped[str] = mapped_column(String(150))
    question_type: Mapped[str] = mapped_column(String(30))  # mcq, assertion_reason, vsa, sa, la, case_study
    marks: Mapped[int] = mapped_column(Integer, default=1)
    difficulty: Mapped[str] = mapped_column(String(20), default="medium")  # easy, medium, hard
    question_text: Mapped[str] = mapped_column(Text)
    options_json: Mapped[Optional[str]] = mapped_column(Text, nullable=True)  # JSON ["A...", "B...", "C...", "D..."]
    correct_answer: Mapped[str] = mapped_column(String(255))
    solution_text: Mapped[str] = mapped_column(Text)
    step_marking_scheme: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    source: Mapped[str] = mapped_column(String(100), default="CBSE Official / Exemplar")
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=_now)


class StudentInquiry(Base):
    __tablename__ = "student_inquiries"
    __table_args__ = (
        Index("ix_inquiry_branch_status", "branch_id", "status"),
        Index("ix_inquiry_phone", "phone"),
        Index("ix_inquiry_next_followup", "next_followup_date"),
    )

    id: Mapped[int] = mapped_column(primary_key=True)
    branch_id: Mapped[int] = mapped_column(ForeignKey("branches.id"), index=True)
    student_name: Mapped[str] = mapped_column(String(100))
    guardian_name: Mapped[str] = mapped_column(String(100))
    phone: Mapped[str] = mapped_column(String(20))
    email: Mapped[Optional[str]] = mapped_column(String(100), nullable=True)
    current_school: Mapped[str] = mapped_column(String(120), default="")
    class_level: Mapped[str] = mapped_column(String(20))  # "9", "10", "11", "12"
    target_stream: Mapped[str] = mapped_column(String(80), default="CBSE Board Excellence")
    source: Mapped[str] = mapped_column(String(50), default="walk_in")  # walk_in, referral, website, seminar, social_media
    status: Mapped[str] = mapped_column(String(30), default="new")  # new, contacted, demo_scheduled, demo_attended, negotiation, admitted, lost
    loss_reason: Mapped[Optional[str]] = mapped_column(String(150), nullable=True)
    counselor_id: Mapped[Optional[int]] = mapped_column(ForeignKey("users.id"), nullable=True, index=True)
    demo_batch_id: Mapped[Optional[int]] = mapped_column(ForeignKey("batches.id"), nullable=True)
    demo_date: Mapped[Optional[date]] = mapped_column(Date, nullable=True)
    next_followup_date: Mapped[Optional[date]] = mapped_column(Date, nullable=True)
    notes: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    converted_student_id: Mapped[Optional[int]] = mapped_column(ForeignKey("student_profiles.id"), nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=_now)
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=_now, onupdate=_now)

    branch: Mapped[Branch] = relationship(lazy="joined")
    counselor: Mapped[Optional[User]] = relationship(foreign_keys=[counselor_id], lazy="joined")
    demo_batch: Mapped[Optional[Batch]] = relationship(foreign_keys=[demo_batch_id], lazy="joined")
    converted_student: Mapped[Optional[StudentProfile]] = relationship(foreign_keys=[converted_student_id], lazy="joined")
    followups: Mapped[list["InquiryFollowup"]] = relationship(back_populates="inquiry", cascade="all, delete-orphan", lazy="selectin", order_by="desc(InquiryFollowup.created_at)")


class InquiryFollowup(Base):
    __tablename__ = "inquiry_followups"
    __table_args__ = (
        Index("ix_followup_inquiry", "inquiry_id"),
    )

    id: Mapped[int] = mapped_column(primary_key=True)
    inquiry_id: Mapped[int] = mapped_column(ForeignKey("student_inquiries.id", ondelete="CASCADE"), index=True)
    counselor_id: Mapped[int] = mapped_column(ForeignKey("users.id"))
    interaction_type: Mapped[str] = mapped_column(String(30), default="phone_call")  # phone_call, whatsapp, walk_in_visit, demo_feedback
    notes: Mapped[str] = mapped_column(Text)
    outcome: Mapped[str] = mapped_column(String(50), default="Follow-up logged")
    next_followup_date: Mapped[Optional[date]] = mapped_column(Date, nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=_now)

    inquiry: Mapped[StudentInquiry] = relationship(back_populates="followups")
    counselor: Mapped[User] = relationship(lazy="joined")


class StudyMaterial(Base):
    __tablename__ = "study_materials"
    __table_args__ = (
        Index("ix_sm_branch_class_sub", "branch_id", "class_level", "subject"),
        Index("ix_sm_batch", "batch_id"),
        Index("ix_sm_type", "material_type"),
    )

    id: Mapped[int] = mapped_column(primary_key=True)
    branch_id: Mapped[int] = mapped_column(ForeignKey("branches.id"), index=True)
    batch_id: Mapped[Optional[int]] = mapped_column(ForeignKey("batches.id"), nullable=True, index=True)
    class_level: Mapped[str] = mapped_column(String(20), index=True)  # "9", "10", "11", "12"
    subject: Mapped[str] = mapped_column(String(80), index=True)
    chapter_number: Mapped[int] = mapped_column(Integer, default=1)
    chapter_title: Mapped[str] = mapped_column(String(150))
    title: Mapped[str] = mapped_column(String(180))
    material_type: Mapped[str] = mapped_column(String(40), default="revision_notes")  # revision_notes, formula_sheet, pyq_bank, exemplar_solutions, lecture_video, sample_paper
    description: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    file_url: Mapped[str] = mapped_column(String(255))
    file_type: Mapped[str] = mapped_column(String(20), default="pdf")  # pdf, video, doc, link
    file_size_bytes: Mapped[Optional[int]] = mapped_column(Integer, nullable=True)
    video_duration_minutes: Mapped[Optional[int]] = mapped_column(Integer, nullable=True)
    status: Mapped[str] = mapped_column(String(20), default="published")  # published, draft, archived
    downloads_count: Mapped[int] = mapped_column(Integer, default=0)
    views_count: Mapped[int] = mapped_column(Integer, default=0)
    uploaded_by: Mapped[int] = mapped_column(ForeignKey("users.id"))
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=_now)
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=_now, onupdate=_now)

    branch: Mapped[Branch] = relationship(lazy="joined")
    batch: Mapped[Optional[Batch]] = relationship(lazy="joined")
    author: Mapped[User] = relationship(foreign_keys=[uploaded_by], lazy="joined")
    access_logs: Mapped[list["StudyMaterialAccessLog"]] = relationship(back_populates="material", cascade="all, delete-orphan", lazy="selectin")


class StudyMaterialAccessLog(Base):
    __tablename__ = "study_material_access_logs"
    __table_args__ = (
        Index("ix_sm_log_material_student", "material_id", "student_id"),
        Index("ix_sm_log_student", "student_id"),
    )

    id: Mapped[int] = mapped_column(primary_key=True)
    material_id: Mapped[int] = mapped_column(ForeignKey("study_materials.id", ondelete="CASCADE"), index=True)
    student_id: Mapped[int] = mapped_column(ForeignKey("student_profiles.id"), index=True)
    action: Mapped[str] = mapped_column(String(20), default="view")  # view, download, bookmark
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=_now)

    material: Mapped[StudyMaterial] = relationship(back_populates="access_logs")
    student: Mapped[StudentProfile] = relationship(lazy="joined")





