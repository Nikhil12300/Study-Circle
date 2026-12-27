from __future__ import annotations
from datetime import date, datetime
from typing import Dict, List, Literal, Optional

from pydantic import BaseModel, EmailStr, Field

RoleName = Literal["super_admin", "branch_admin", "faculty", "student", "parent"]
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


class ForgotPasswordIn(BaseModel):
    email: EmailStr


class ResetPasswordIn(BaseModel):
    token: str
    new_password: str = Field(min_length=8, max_length=72)


class MessageOut(BaseModel):
    message: str
    reset_token: Optional[str] = None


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
    guardian_email: Optional[EmailStr] = None
    parent_password: Optional[str] = Field(default=None, min_length=8, max_length=72)
    branch_id: Optional[int] = None


class StudentPatch(BaseModel):
    full_name: Optional[str] = None
    phone: Optional[str] = None
    class_level: Optional[str] = None
    guardian_name: Optional[str] = None
    guardian_phone: Optional[str] = None
    guardian_email: Optional[str] = None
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
    guardian_email: Optional[str] = None
    parent_user_id: Optional[int] = None
    parent_email: Optional[str] = None
    has_parent_account: bool = False
    joined_on: date
    is_active: bool


class ParentCredentialsIn(BaseModel):
    guardian_email: EmailStr
    password: str = Field(min_length=8, max_length=72)
    guardian_name: Optional[str] = None
    guardian_phone: Optional[str] = None


class ParentCredentialsOut(BaseModel):
    student_id: int
    parent_user_id: int
    parent_email: str
    parent_name: str
    message: str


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


class AttendanceAlertOut(BaseModel):
    record_id: int
    batch_id: int
    batch_name: str
    class_level: str
    subject: str
    student_id: int
    student_name: str
    admission_no: str
    guardian_name: str
    guardian_phone: str
    on_date: date
    status: Literal["absent", "late"]
    note: str
    branch_name: str
    branch_phone: str
    formatted_message: str
    whatsapp_url: str
    sms_text: str = ""
    sms_url: str = ""
    alert_sent_at: Optional[datetime] = None
    alert_channel: Optional[str] = None


class AttendanceDefaulterOut(BaseModel):
    student_id: int
    student_name: str
    admission_no: str
    class_level: str
    branch_id: int
    branch_name: str
    guardian_name: str
    guardian_phone: str
    total_classes: int
    attended_classes: int
    absent_count: int
    late_count: int
    attendance_pct: float
    consecutive_absent_streak: int
    is_cbse_defaulter: bool
    risk_level: Literal["critical", "warning", "normal"]
    last_absent_date: Optional[date] = None
    last_notification_sent_at: Optional[datetime] = None
    whatsapp_message: str
    whatsapp_url: str




    sms_message: str
    sms_url: str


class DefaulterSummaryOut(BaseModel):
    total_students: int
    total_defaulters: int
    critical_risk_count: int
    warning_risk_count: int
    notified_today_count: int
    cbse_threshold_pct: float = 75.0


class AttendanceNotificationOut(BaseModel):
    id: int
    branch_id: int
    student_id: int
    student_name: str
    admission_no: str
    batch_id: Optional[int] = None
    batch_name: Optional[str] = None
    notification_type: str
    channel: str
    recipient_name: str
    recipient_phone: str
    message_text: str
    status: str
    created_at: datetime


class DispatchAttendanceAlertIn(BaseModel):
    channel: Literal["whatsapp", "sms"] = "whatsapp"
    custom_note: Optional[str] = None


class BroadcastAttendanceAlertsIn(BaseModel):
    batch_id: Optional[int] = None
    branch_id: Optional[int] = None
    on_date: Optional[date] = None
    channel: Literal["whatsapp", "sms"] = "whatsapp"
    force_all: bool = False


class BroadcastAttendanceAlertsOut(BaseModel):
    total_alerts: int
    dispatched_count: int
    channel: str
    alerts: List[AttendanceAlertOut]


# ---- fees -------------------------------------------------------------
class InvoiceIn(BaseModel):
    student_id: int
    batch_id: Optional[int] = None
    title: str = Field(min_length=2, max_length=120)
    amount: int = Field(gt=0)
    due_date: date
    installment_no: Optional[int] = None
    total_installments: Optional[int] = None
    plan_name: Optional[str] = None
    is_pdc_backed: bool = False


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
    admission_no: Optional[str] = None
    guardian_name: Optional[str] = None
    guardian_phone: Optional[str] = None
    batch_id: Optional[int] = None
    batch_name: Optional[str] = None
    branch_name: Optional[str] = None
    branch_phone: Optional[str] = None
    title: str
    amount: int
    due_date: date
    paid: int
    balance: int
    status: Literal["paid", "partial", "pending", "overdue"]
    installment_no: Optional[int] = None
    total_installments: Optional[int] = None
    plan_name: Optional[str] = None
    is_pdc_backed: bool = False
    pdc_id: Optional[int] = None
    pdc_status: Optional[str] = None
    pdc_cheque_no: Optional[str] = None
    reminder_sent_at: Optional[datetime] = None
    payments: List[PaymentOut] = []


PDCStatus = Literal["in_hand", "deposited", "cleared", "bounced", "returned", "cancelled"]


class PDCIn(BaseModel):
    student_id: int
    invoice_id: Optional[int] = None
    cheque_number: str = Field(min_length=2, max_length=40)
    bank_name: str = Field(min_length=2, max_length=100)
    bank_branch: str = "Surat"
    cheque_date: date
    amount: int = Field(gt=0)
    account_holder: str = Field(min_length=2, max_length=120)
    notes: Optional[str] = ""


class PDCPatch(BaseModel):
    status: Optional[PDCStatus] = None
    cheque_number: Optional[str] = None
    bank_name: Optional[str] = None
    bank_branch: Optional[str] = None
    cheque_date: Optional[date] = None
    amount: Optional[int] = None
    account_holder: Optional[str] = None
    notes: Optional[str] = None
    deposited_on: Optional[date] = None
    cleared_on: Optional[date] = None
    bounced_on: Optional[date] = None
    bounce_reason: Optional[str] = None
    bounce_charge: Optional[int] = None


class PDCOut(BaseModel):
    id: int
    branch_id: int
    branch_name: str
    student_id: int
    student_name: str
    admission_no: str
    guardian_phone: Optional[str] = None
    invoice_id: Optional[int] = None
    invoice_title: Optional[str] = None
    invoice_balance: Optional[int] = None
    payment_id: Optional[int] = None
    cheque_number: str
    bank_name: str
    bank_branch: str
    cheque_date: date
    amount: int
    account_holder: str
    status: PDCStatus
    deposited_on: Optional[date] = None
    cleared_on: Optional[date] = None
    bounced_on: Optional[date] = None
    bounce_reason: Optional[str] = None
    bounce_charge: int = 0
    received_by_name: str
    notes: Optional[str] = None
    created_at: datetime
    days_until_maturity: int
    is_matured: bool


class PDCBounceNoticeOut(BaseModel):
    pdc_id: int
    student_name: str
    guardian_name: str
    guardian_phone: str
    cheque_number: str
    bank_name: str
    amount: int
    bounce_reason: str
    bounce_charge: int
    total_payable: int
    whatsapp_message: str
    whatsapp_url: str






class PDCKpiSummaryOut(BaseModel):
    total_pdcs: int
    in_hand_count: int
    in_hand_amount: int
    maturing_next_7_days_count: int
    maturing_next_7_days_amount: int
    deposited_count: int
    deposited_amount: int
    cleared_count: int
    cleared_amount: int
    bounced_count: int
    bounced_amount: int


# ---- Smart Fee Installment Scheduler -----------------------------------
class InstallmentPlanItemIn(BaseModel):
    installment_no: int
    title: str
    amount: int
    due_date: date
    is_pdc_backed: bool = False
    cheque_number: Optional[str] = None
    bank_name: Optional[str] = None
    account_holder: Optional[str] = None
    cheque_date: Optional[date] = None


class GenerateInstallmentScheduleIn(BaseModel):
    student_id: int
    batch_id: Optional[int] = None
    plan_name: str
    total_amount: int = Field(gt=0)
    plan_type: Literal["full", "2_term", "3_term", "quarterly", "custom"] = "3_term"
    first_due_date: Optional[date] = None
    custom_installments: Optional[List[InstallmentPlanItemIn]] = None


class InstallmentScheduleOut(BaseModel):
    student_id: int
    student_name: str
    admission_no: str
    plan_name: str
    total_amount: int
    installments_count: int
    invoices: List[InvoiceOut] = []
    total_paid: int = 0
    total_balance: int = 0


class FeeReminderOut(BaseModel):
    invoice_id: int
    student_id: int
    student_name: str
    admission_no: str
    class_level: str
    branch_id: int
    branch_name: str
    branch_phone: str
    guardian_name: str
    guardian_phone: str
    invoice_title: str
    batch_name: Optional[str] = None
    total_amount: int
    paid_amount: int
    balance_amount: int
    due_date: date
    days_until_due: int
    status: Literal["pending", "partial", "overdue", "paid"]
    reminder_type: Literal["upcoming", "due_today", "overdue", "balance_summary"]
    whatsapp_message: str
    whatsapp_url: str




    sms_message: str
    sms_url: str
    reminder_sent_at: Optional[datetime] = None


class FeeRemindersSummaryOut(BaseModel):
    total_unpaid_invoices: int
    total_overdue_invoices: int
    total_upcoming_invoices: int
    total_outstanding_amount: int
    reminders_sent_today: int


class BroadcastFeeRemindersIn(BaseModel):
    branch_id: Optional[int] = None
    batch_id: Optional[int] = None
    filter_type: Literal["all_unpaid", "overdue", "upcoming_7d"] = "all_unpaid"
    channel: Literal["whatsapp", "sms"] = "whatsapp"
    force_all: bool = False


class BroadcastFeeRemindersOut(BaseModel):
    total_target_invoices: int
    reminders_dispatched: int
    channel: str
    reminders: List[FeeReminderOut]


class StudentBalanceSummaryOut(BaseModel):
    student_id: int
    student_name: str
    admission_no: str
    class_level: str
    guardian_name: str
    guardian_phone: str
    branch_name: str
    branch_phone: str
    total_billed: int
    total_paid: int
    total_balance: int
    invoices_count: int
    unpaid_invoices_count: int
    whatsapp_message: str
    whatsapp_url: str






class WhatsAppReceiptOut(BaseModel):
    receipt_no: str
    payment_id: int
    invoice_id: int
    paid_on: date
    amount: int
    method: str
    reference: str
    student_name: str
    guardian_name: str
    guardian_phone: str
    whatsapp_message: str
    whatsapp_url: str






class FeeReceiptOut(BaseModel):
    receipt_no: str
    payment_id: int
    invoice_id: int
    paid_on: date
    amount: int
    method: str
    reference: str
    note: str
    received_by_name: str

    # Branch details
    branch_name: str
    branch_code: str
    branch_address: str
    branch_phone: str

    # Student & Guardian details
    student_id: int
    student_name: str
    admission_no: str
    class_level: str
    guardian_name: str
    guardian_phone: str

    # Invoice details
    invoice_title: str
    invoice_amount: int
    total_paid: int
    remaining_balance: int
    batch_name: Optional[str] = None


# ---- exams & marks ---------------------------------------------------
ExamTypeName = Literal["unit_test", "term_exam", "prelim", "mock_board", "weekly_quiz"]


class ExamIn(BaseModel):
    batch_id: int
    title: str = Field(min_length=2, max_length=120)
    exam_type: ExamTypeName = "unit_test"
    subject: str = Field(min_length=1, max_length=80)
    total_marks: float = Field(gt=0, default=100.0)
    passing_marks: float = Field(ge=0, default=33.0)
    exam_date: date = Field(default_factory=date.today)
    branch_id: Optional[int] = None


class ExamPatch(BaseModel):
    title: Optional[str] = None
    exam_type: Optional[ExamTypeName] = None
    subject: Optional[str] = None
    total_marks: Optional[float] = None
    passing_marks: Optional[float] = None
    exam_date: Optional[date] = None


class ExamResultEntry(BaseModel):
    student_id: int
    marks_obtained: Optional[float] = None
    is_absent: bool = False
    remarks: str = ""


class ExamMarksBulkIn(BaseModel):
    results: List[ExamResultEntry]


class ExamResultOut(BaseModel):
    id: Optional[int] = None
    exam_id: int
    student_id: int
    student_name: str
    admission_no: str
    class_level: str
    marks_obtained: Optional[float] = None
    is_absent: bool = False
    remarks: str = ""
    percentage: Optional[float] = None
    grade: Optional[str] = None
    passed: Optional[bool] = None


class ExamOut(BaseModel):
    id: int
    branch_id: int
    batch_id: int
    batch_name: str
    class_level: str
    title: str
    exam_type: str
    subject: str
    total_marks: float
    passing_marks: float
    exam_date: date
    created_by: int
    students_count: int = 0
    graded_count: int = 0
    batch_avg: Optional[float] = None
    highest_marks: Optional[float] = None
    pass_percentage: Optional[float] = None


class ExamDetailOut(ExamOut):
    results: List[ExamResultOut] = []


class StudentExamRecordOut(BaseModel):
    exam_id: int
    exam_title: str
    exam_type: str
    subject: str
    batch_id: int
    batch_name: str
    class_level: str
    exam_date: date
    total_marks: float
    passing_marks: float
    marks_obtained: Optional[float] = None
    is_absent: bool = False
    remarks: str = ""
    percentage: Optional[float] = None
    grade: Optional[str] = None
    passed: Optional[bool] = None
    batch_avg: Optional[float] = None
    highest_marks: Optional[float] = None


# ---- CBSE Hall Tickets & Admit Cards ---------------------------------
class GenerateBatchAdmitCardsIn(BaseModel):
    room_prefix: str = "Room 101 (Hall A)"
    desks_per_room: int = 25
    additional_rooms: List[str] = ["Room 102 (Hall B)", "Room 103 (Hall C)"]
    reporting_time: str = "09:00 AM"
    exam_start_time: str = "09:30 AM"
    exam_end_time: str = "12:30 PM"
    center_name: Optional[str] = None
    center_code: Optional[str] = None
    roll_prefix: Optional[str] = None
    custom_instructions: Optional[str] = None


class AdmitCardPatch(BaseModel):
    room_no: Optional[str] = None
    desk_no: Optional[str] = None
    reporting_time: Optional[str] = None
    exam_start_time: Optional[str] = None
    exam_end_time: Optional[str] = None
    status: Optional[str] = None
    attendance_status: Optional[str] = None
    fee_clearance_status: Optional[str] = None
    instructions: Optional[str] = None


class AdmitCardOut(BaseModel):
    id: int
    branch_id: int
    branch_name: str
    branch_code: str
    branch_phone: str
    branch_address: str
    exam_id: int
    exam_title: str
    exam_type: str
    subject: str
    total_marks: float
    passing_marks: float
    exam_date: date
    student_id: int
    student_name: str
    admission_no: str
    class_level: str
    batch_name: str
    guardian_name: str
    guardian_phone: str
    roll_number: str
    center_name: str
    center_code: str
    room_no: str
    desk_no: str
    reporting_time: str
    exam_start_time: str
    exam_end_time: str
    status: str
    attendance_status: str
    attendance_percentage: Optional[float] = None
    fee_clearance_status: str
    instructions: Optional[str] = None
    qr_payload: str
    created_at: datetime


class AdmitCardBatchSummaryOut(BaseModel):
    exam_id: int
    exam_title: str
    batch_name: str
    class_level: str
    exam_date: date
    total_generated: int
    eligible_count: int
    conditional_count: int
    admit_cards: List[AdmitCardOut]


class AdmitCardVerificationOut(BaseModel):
    is_valid: bool
    card: Optional[AdmitCardOut] = None
    message: str


# ---- student progress report card ------------------------------------
class ReportCardAttendance(BaseModel):
    total_classes: int
    present: int
    late: int
    absent: int
    leave: int
    percentage: float
    board_eligible: bool


class ReportCardScholasticItem(BaseModel):
    exam_id: int
    title: str
    exam_type: str
    subject: str
    batch_name: str
    exam_date: date
    total_marks: float
    passing_marks: float
    marks_obtained: Optional[float] = None
    is_absent: bool = False
    percentage: Optional[float] = None
    grade: Optional[str] = None
    passed: Optional[bool] = None
    batch_avg: Optional[float] = None
    highest_marks: Optional[float] = None
    remarks: str = ""


class ReportCardOverall(BaseModel):
    total_max_marks: float
    total_scored: float
    aggregate_percentage: float
    overall_grade: str
    result_status: str
    tests_taken: int
    tests_passed: int
    tests_absent: int


class ReportCardStudentInfo(BaseModel):
    id: int
    full_name: str
    admission_no: str
    class_level: str
    guardian_name: str
    guardian_phone: str
    email: str
    phone: str
    branch_name: str
    branch_code: str
    branch_address: str
    branch_phone: str
    enrolled_batches: List[str] = []


class SubjectAnalyticsItem(BaseModel):
    subject: str
    tests_count: int
    total_marks: float
    scored_marks: float
    percentage: float
    grade: str
    trend: Literal["improving", "steady", "declining"]


class StudentAIExamAnalyticsOut(BaseModel):
    student_id: int
    student_name: str
    admission_no: str
    class_level: str
    branch_name: str
    branch_phone: str
    guardian_name: str
    guardian_phone: str
    aggregate_percentage: float
    overall_grade: str
    percentile_rank: float
    batch_rank: int
    batch_total_students: int
    readiness_score: int
    readiness_tier: str
    attendance_pct: float
    board_eligible: bool
    subject_breakdown: List[SubjectAnalyticsItem] = []
    strengths: List[str] = []
    growth_areas: List[str] = []
    faculty_recommendations: List[str] = []
    whatsapp_progress_message: str
    whatsapp_url: str


class BatchExamAnalyticsOut(BaseModel):
    batch_id: int
    batch_name: str
    subject: str
    class_level: str
    total_students: int
    exams_count: int
    batch_average_pct: float
    highest_pct: float
    lowest_pct: float
    pass_rate_pct: float
    topper_name: str
    topper_admission_no: str
    topper_pct: float
    needs_attention_count: int


class StudentReportCardOut(BaseModel):
    academic_session: str = "2026–2027"
    generated_on: date
    student: ReportCardStudentInfo
    attendance: ReportCardAttendance
    scholastic: List[ReportCardScholasticItem]
    overall: ReportCardOverall
    ai_analytics: Optional[StudentAIExamAnalyticsOut] = None


# ---- timetable & room scheduling --------------------------------------
DayOfWeekName = Literal["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"]


class TimetableSlotIn(BaseModel):
    batch_id: int
    day_of_week: DayOfWeekName
    start_time: str = Field(pattern=r"^\d{2}:\d{2}$")
    end_time: str = Field(pattern=r"^\d{2}:\d{2}$")
    room_name: str = Field(min_length=1, max_length=80, default="Main Classroom")
    faculty_id: Optional[int] = None


class TimetableSlotPatch(BaseModel):
    day_of_week: Optional[DayOfWeekName] = None
    start_time: Optional[str] = Field(None, pattern=r"^\d{2}:\d{2}$")
    end_time: Optional[str] = Field(None, pattern=r"^\d{2}:\d{2}$")
    room_name: Optional[str] = None
    faculty_id: Optional[int] = None


class TimetableSlotOut(BaseModel):
    id: int
    branch_id: int
    batch_id: int
    batch_name: str
    class_level: str
    subject: str
    day_of_week: str
    start_time: str
    end_time: str
    room_name: str
    faculty_id: Optional[int] = None
    faculty_name: Optional[str] = None
    student_count: int = 0


class TimetableConflictCheckOut(BaseModel):
    has_conflict: bool
    conflicts: List[str] = []


# ---- CBSE syllabus & academic milestone tracker ------------------------
ChapterStatus = Literal["not_started", "in_progress", "completed", "revision_done"]
MilestoneType = Literal["syllabus_deadline", "term_exam", "mock_board", "practical_submission", "crash_course"]
MilestoneStatus = Literal["pending", "achieved", "delayed"]


class SyllabusChapterIn(BaseModel):
    batch_id: int
    subject: str = Field(min_length=1, max_length=80)
    chapter_number: int = Field(ge=1, le=100)
    chapter_title: str = Field(min_length=1, max_length=150)
    total_lectures_planned: int = Field(default=5, ge=1, le=50)
    lectures_completed: int = Field(default=0, ge=0, le=50)
    status: ChapterStatus = "not_started"
    target_completion_date: Optional[date] = None
    actual_completion_date: Optional[date] = None
    notes: Optional[str] = ""


class SyllabusChapterPatch(BaseModel):
    lectures_completed: Optional[int] = Field(None, ge=0, le=50)
    status: Optional[ChapterStatus] = None
    target_completion_date: Optional[date] = None
    actual_completion_date: Optional[date] = None
    notes: Optional[str] = None


class SyllabusChapterOut(BaseModel):
    id: int
    branch_id: int
    batch_id: int
    batch_name: str
    class_level: str
    subject: str
    chapter_number: int
    chapter_title: str
    total_lectures_planned: int
    lectures_completed: int
    status: ChapterStatus
    target_completion_date: Optional[date] = None
    actual_completion_date: Optional[date] = None
    notes: str = ""
    is_delayed: bool = False


class BatchSyllabusSummaryOut(BaseModel):
    batch_id: int
    batch_name: str
    class_level: str
    subject: str
    faculty_name: Optional[str] = None
    total_chapters: int
    completed_chapters: int
    in_progress_chapters: int
    not_started_chapters: int
    revision_done_chapters: int
    completion_percentage: float
    pacing_status: str
    current_topic: Optional[str] = None
    chapters: List[SyllabusChapterOut] = []


class AcademicMilestoneIn(BaseModel):
    branch_id: Optional[int] = None
    batch_id: Optional[int] = None
    class_level: Optional[str] = None
    title: str = Field(min_length=1, max_length=150)
    milestone_type: MilestoneType = "syllabus_deadline"
    target_date: date
    status: MilestoneStatus = "pending"
    description: Optional[str] = ""


class AcademicMilestonePatch(BaseModel):
    title: Optional[str] = None
    milestone_type: Optional[MilestoneType] = None
    target_date: Optional[date] = None
    status: Optional[MilestoneStatus] = None
    description: Optional[str] = None


class AcademicMilestoneOut(BaseModel):
    id: int
    branch_id: int
    batch_id: Optional[int] = None
    batch_name: Optional[str] = None
    class_level: Optional[str] = None
    title: str
    milestone_type: str
    target_date: date
    status: str
    description: str = ""
    days_remaining: int = 0


class SyllabusMilestoneReminderOut(BaseModel):
    milestone_id: int
    milestone_title: str
    milestone_type: str
    target_date: date
    days_remaining: int
    student_id: int
    student_name: str
    admission_no: str
    class_level: str
    guardian_name: str
    guardian_phone: str
    branch_name: str
    branch_phone: str
    batch_name: Optional[str] = None
    formatted_message: str
    whatsapp_url: str


# ---- Chapter-wise NCERT Homework & DPP Tracker -------------------------
AssignmentType = Literal["dpp", "ncert_exercise", "pyq_sheet", "revision_worksheet"]
SubmissionStatus = Literal["pending", "submitted", "checked", "late"]


class AssignmentIn(BaseModel):
    batch_id: int
    chapter_id: Optional[int] = None
    title: str = Field(min_length=1, max_length=150)
    assignment_type: AssignmentType = "dpp"
    subject: str = Field(min_length=1, max_length=80)
    assigned_date: date = Field(default_factory=date.today)
    due_date: date
    max_marks: float = Field(default=20.0, ge=1.0, le=100.0)
    instructions: Optional[str] = ""


class AssignmentPatch(BaseModel):
    title: Optional[str] = None
    chapter_id: Optional[int] = None
    due_date: Optional[date] = None
    max_marks: Optional[float] = None
    instructions: Optional[str] = None


class AssignmentSubmissionItemIn(BaseModel):
    student_id: int
    status: SubmissionStatus = "checked"
    marks_obtained: Optional[float] = None
    faculty_remarks: Optional[str] = ""


class BulkCheckSubmissionsIn(BaseModel):
    submissions: List[AssignmentSubmissionItemIn]


class AssignmentSubmissionOut(BaseModel):
    id: int
    assignment_id: int
    student_id: int
    student_name: str
    admission_no: str
    class_level: str
    guardian_name: str
    guardian_phone: str
    status: SubmissionStatus
    submitted_on: Optional[date] = None
    marks_obtained: Optional[float] = None
    faculty_remarks: str = ""
    checked_by: Optional[int] = None
    checked_on: Optional[date] = None
    is_overdue: bool = False


class AssignmentOut(BaseModel):
    id: int
    branch_id: int
    batch_id: int
    batch_name: str
    class_level: str
    chapter_id: Optional[int] = None
    chapter_title: Optional[str] = None
    title: str
    assignment_type: str
    subject: str
    assigned_date: date
    due_date: date
    max_marks: float
    instructions: str = ""
    total_students: int = 0
    submitted_count: int = 0
    checked_count: int = 0
    pending_count: int = 0
    late_count: int = 0
    completion_rate: float = 0.0
    is_past_due: bool = False
    submissions: Optional[List[AssignmentSubmissionOut]] = None


class MissingHomeworkAlertOut(BaseModel):
    assignment_id: int
    assignment_title: str
    assignment_type: str
    subject: str
    batch_name: str
    due_date: date
    student_id: int
    student_name: str
    admission_no: str
    guardian_name: str
    guardian_phone: str
    branch_name: str
    branch_phone: str
    formatted_message: str
    whatsapp_url: str


# ---- Student Doubt Forum & Faculty Q&A Desk ----------------------------
DoubtStatus = Literal["open", "answered", "resolved"]
DoubtUrgency = Literal["normal", "urgent"]


class DoubtIn(BaseModel):
    batch_id: int
    chapter_id: Optional[int] = None
    subject: str = Field(min_length=1, max_length=80)
    title: str = Field(min_length=2, max_length=200)
    question: str = Field(min_length=5)
    image_url: Optional[str] = None
    urgency: DoubtUrgency = "normal"


class DoubtPatch(BaseModel):
    status: Optional[DoubtStatus] = None
    title: Optional[str] = None
    question: Optional[str] = None
    urgency: Optional[DoubtUrgency] = None


class DoubtReplyIn(BaseModel):
    reply_text: str = Field(min_length=1)


class DoubtReplyOut(BaseModel):
    id: int
    doubt_id: int
    user_id: int
    author_name: str
    author_role: str
    reply_text: str
    is_faculty_answer: bool
    created_at: datetime


class DoubtOut(BaseModel):
    id: int
    branch_id: int
    branch_name: str
    batch_id: int
    batch_name: str
    class_level: str
    student_id: int
    student_name: str
    admission_no: str
    chapter_id: Optional[int] = None
    chapter_title: Optional[str] = None
    subject: str
    title: str
    question: str
    image_url: Optional[str] = None
    status: DoubtStatus
    urgency: DoubtUrgency
    created_at: datetime
    updated_at: datetime
    reply_count: int = 0
    replies: List[DoubtReplyOut] = []
    whatsapp_share_url: Optional[str] = None


# ---- Offline OMR Sheet Generator & Automated Scanner -------------------
class OMRSheetIn(BaseModel):
    batch_id: int
    exam_id: int
    title: str = Field(min_length=2, max_length=150)
    subject: str = Field(min_length=1, max_length=80)
    num_questions: int = Field(ge=5, le=100, default=50)
    options_per_question: int = Field(ge=2, le=5, default=4)
    correct_marks: float = Field(gt=0, default=1.0)
    negative_marks: float = Field(ge=0, default=0.0)
    answer_key: dict[str, str] = {}


class OMRSheetPatch(BaseModel):
    title: Optional[str] = None
    correct_marks: Optional[float] = None
    negative_marks: Optional[float] = None
    answer_key: Optional[dict[str, str]] = None


class OMRStudentResponseIn(BaseModel):
    student_id: int
    responses: dict[str, str] = {}
    is_absent: bool = False


class OMRBulkScanIn(BaseModel):
    submissions: List[OMRStudentResponseIn]
    sync_to_exam_results: bool = True


class OMRSubmissionOut(BaseModel):
    id: int
    omr_sheet_id: int
    student_id: int
    student_name: str
    admission_no: str
    class_level: str
    guardian_name: str
    guardian_phone: str
    student_responses: dict[str, str]
    correct_count: int
    incorrect_count: int
    unattempted_count: int
    total_score: float
    max_score: float
    percentage: float
    synced_to_exam_result: bool
    created_at: datetime


class OMRQuestionAnalysisOut(BaseModel):
    question_num: int
    correct_option: str
    total_attempts: int
    correct_attempts: int
    accuracy_percentage: float
    option_distribution: dict[str, int]


class OMRSheetOut(BaseModel):
    id: int
    branch_id: int
    branch_name: str
    batch_id: int
    batch_name: str
    class_level: str
    exam_id: int
    exam_title: str
    exam_date: date
    title: str
    subject: str
    num_questions: int
    options_per_question: int
    correct_marks: float
    negative_marks: float
    max_possible_marks: float
    answer_key: dict[str, str]
    total_students: int = 0
    evaluated_count: int = 0
    batch_average_score: float = 0.0
    batch_highest_score: float = 0.0
    created_at: datetime
    submissions: Optional[List[OMRSubmissionOut]] = None
    item_analysis: Optional[List[OMRQuestionAnalysisOut]] = None


# ---- Student Feedback & Faculty Review System ---------------------------
class FeedbackSurveyIn(BaseModel):
    branch_id: Optional[int] = None
    title: str = Field(min_length=2, max_length=160)
    description: Optional[str] = ""
    academic_year: str = "2026-2027"
    term: str = "Term 1"
    start_date: date
    end_date: date
    status: Literal["active", "closed", "draft"] = "active"


class FeedbackSurveyPatch(BaseModel):
    title: Optional[str] = None
    description: Optional[str] = None
    status: Optional[Literal["active", "closed", "draft"]] = None
    end_date: Optional[date] = None


class FeedbackSurveyOut(BaseModel):
    id: int
    branch_id: Optional[int] = None
    branch_name: str = "All Branches"
    title: str
    description: Optional[str] = ""
    academic_year: str
    term: str
    start_date: date
    end_date: date
    status: str
    created_at: datetime
    total_responses: int = 0
    average_rating: float = 0.0


class FacultyFeedbackIn(BaseModel):
    survey_id: int
    batch_id: int
    concept_clarity: int = Field(ge=1, le=5)
    teaching_pace: int = Field(ge=1, le=5)
    doubt_solving: int = Field(ge=1, le=5)
    material_quality: int = Field(ge=1, le=5)
    discipline_engagement: int = Field(ge=1, le=5)
    pace_feedback: Literal["too_fast", "just_right", "too_slow"] = "just_right"
    strengths: Optional[str] = ""
    suggestions: Optional[str] = ""
    is_anonymous: bool = True


class FacultyFeedbackOut(BaseModel):
    id: int
    survey_id: int
    survey_title: str
    branch_id: int
    branch_name: str
    batch_id: int
    batch_name: str
    faculty_id: int
    faculty_name: str
    subject: str
    concept_clarity: int
    teaching_pace: int
    doubt_solving: int
    material_quality: int
    discipline_engagement: int
    overall_rating: float
    pace_feedback: str
    strengths: Optional[str] = None
    suggestions: Optional[str] = None
    is_anonymous: bool = True
    student_name: Optional[str] = None
    created_at: datetime


class FacultyCommentOut(BaseModel):
    strengths: Optional[str] = None
    suggestions: Optional[str] = None
    overall_rating: float
    pace_feedback: str
    created_at: datetime


class FacultyScorecardOut(BaseModel):
    faculty_id: int
    faculty_name: str
    branch_id: int
    branch_name: str
    subject: str
    batches: List[str] = []
    total_reviews: int
    overall_score: float
    concept_clarity_avg: float
    teaching_pace_avg: float
    doubt_solving_avg: float
    material_quality_avg: float
    discipline_engagement_avg: float
    pace_sentiment: dict[str, int] = {}
    anonymous_comments: List[FacultyCommentOut] = []


class BatchPendingFeedbackOut(BaseModel):
    survey_id: int
    survey_title: str
    batch_id: int
    batch_name: str
    class_level: str
    subject: str
    faculty_id: int
    faculty_name: str
    is_submitted: bool


# ---- Parent PTM (Parent-Teacher Meeting) Scheduler ----------------------
PTMStatus = Literal["upcoming", "ongoing", "completed", "cancelled"]
PTMSlotStatus = Literal["available", "booked", "completed", "cancelled"]


class PTMEventIn(BaseModel):
    branch_id: Optional[int] = None
    title: str = Field(min_length=2, max_length=160)
    description: Optional[str] = ""
    event_date: date
    start_time: str = "09:00"
    end_time: str = "14:00"
    slot_duration_minutes: int = Field(default=15, ge=5, le=60)
    status: PTMStatus = "upcoming"


class PTMEventPatch(BaseModel):
    title: Optional[str] = None
    description: Optional[str] = None
    status: Optional[PTMStatus] = None
    event_date: Optional[date] = None
    start_time: Optional[str] = None
    end_time: Optional[str] = None


class GenerateSlotsIn(BaseModel):
    faculty_ids: Optional[List[int]] = None
    room_prefix: str = "Meeting Cabin"


class PTMSlotBookIn(BaseModel):
    student_id: Optional[int] = None
    parent_name: Optional[str] = ""
    parent_phone: Optional[str] = ""
    parent_notes: Optional[str] = ""


class PTMSlotRemarksIn(BaseModel):
    faculty_remarks: str = Field(min_length=1)
    status: Literal["completed", "booked", "cancelled"] = "completed"


class PTMSlotOut(BaseModel):
    id: int
    event_id: int
    event_title: str
    branch_id: int
    branch_name: str
    faculty_id: int
    faculty_name: str
    faculty_subject: str
    student_id: Optional[int] = None
    student_name: Optional[str] = None
    admission_no: Optional[str] = None
    class_level: Optional[str] = None
    slot_date: date
    start_time: str
    end_time: str
    room_name: str
    status: PTMSlotStatus
    parent_name: Optional[str] = None
    parent_phone: Optional[str] = None
    parent_notes: Optional[str] = None
    faculty_remarks: Optional[str] = None
    strengths: Optional[str] = None
    areas_of_improvement: Optional[str] = None
    parent_commitments: Optional[str] = None
    follow_up_date: Optional[date] = None
    alignment_rating: Optional[int] = None
    booked_at: Optional[datetime] = None
    reminder_sent_at: Optional[datetime] = None
    summary_sent_at: Optional[datetime] = None
    action_items_count: int = 0
    pending_action_items_count: int = 0
    created_at: datetime


PTMActionItemStatus = Literal["pending", "in_progress", "completed", "cancelled"]
PTMActionItemPriority = Literal["high", "medium", "low"]
PTMActionItemAssignee = Literal["student", "parent", "faculty", "counselor"]
PTMActionItemCategory = Literal["academic", "attendance", "homework", "test_prep", "behavioral", "wellness"]


class PTMActionItemIn(BaseModel):
    title: str = Field(min_length=2, max_length=200)
    description: Optional[str] = ""
    category: PTMActionItemCategory = "academic"
    assigned_to: PTMActionItemAssignee = "student"
    priority: PTMActionItemPriority = "medium"
    due_date: Optional[date] = None


class PTMActionItemPatch(BaseModel):
    title: Optional[str] = None
    description: Optional[str] = None
    category: Optional[PTMActionItemCategory] = None
    assigned_to: Optional[PTMActionItemAssignee] = None
    priority: Optional[PTMActionItemPriority] = None
    due_date: Optional[date] = None
    status: Optional[PTMActionItemStatus] = None
    completion_remarks: Optional[str] = None


class PTMActionItemOut(BaseModel):
    id: int
    slot_id: int
    student_id: int
    student_name: str
    admission_no: str
    faculty_id: int
    faculty_name: str
    branch_id: int
    branch_name: str
    title: str
    description: Optional[str] = None
    category: str
    assigned_to: str
    priority: str
    due_date: Optional[date] = None
    status: str
    completed_at: Optional[datetime] = None
    completion_remarks: Optional[str] = None
    created_at: datetime
    is_overdue: bool = False


class PTMConsultationMinutesIn(BaseModel):
    faculty_remarks: Optional[str] = ""
    strengths: Optional[str] = ""
    areas_of_improvement: Optional[str] = ""
    parent_commitments: Optional[str] = ""
    follow_up_date: Optional[date] = None
    alignment_rating: Optional[int] = Field(None, ge=1, le=5)
    status: Literal["completed", "booked", "cancelled"] = "completed"
    action_items: Optional[List[PTMActionItemIn]] = []


class PTMConsultationRecordOut(BaseModel):
    slot_id: int
    event_id: int
    event_title: str
    slot_date: date
    start_time: str
    end_time: str
    room_name: str
    branch_name: str
    faculty_id: int
    faculty_name: str
    faculty_subject: str
    student_id: int
    student_name: str
    admission_no: str
    class_level: str
    parent_name: str
    parent_phone: str
    parent_notes: Optional[str] = None
    faculty_remarks: Optional[str] = None
    strengths: Optional[str] = None
    areas_of_improvement: Optional[str] = None
    parent_commitments: Optional[str] = None
    follow_up_date: Optional[date] = None
    alignment_rating: Optional[int] = None
    status: str
    summary_sent_at: Optional[datetime] = None
    action_items: List[PTMActionItemOut] = []


class PTMConsultationSummaryDispatchOut(BaseModel):
    slot_id: int
    student_name: str
    admission_no: str
    parent_name: str
    parent_phone: str
    message_text: str
    whatsapp_url: str
    summary_sent_at: Optional[datetime] = None


class PTMReminderOut(BaseModel):
    slot_id: int
    event_id: int
    event_title: str
    branch_id: int
    branch_name: str
    student_id: int
    student_name: str
    admission_no: str
    class_level: str
    parent_name: str
    parent_phone: str
    faculty_name: str
    faculty_subject: str
    slot_date: date
    start_time: str
    end_time: str
    room_name: str
    parent_notes: Optional[str] = None
    message_text: str
    whatsapp_url: str
    reminder_sent_at: Optional[datetime] = None


class BroadcastRemindersOut(BaseModel):
    event_id: int
    event_title: str
    total_booked: int
    reminders_dispatched: int
    reminders: List[PTMReminderOut] = []


class PTMEventOut(BaseModel):
    id: int
    branch_id: int
    branch_name: str
    title: str
    description: Optional[str] = ""
    event_date: date
    start_time: str
    end_time: str
    slot_duration_minutes: int
    status: PTMStatus
    total_slots: int = 0
    booked_slots: int = 0
    available_slots: int = 0
    completed_slots: int = 0
    created_at: datetime
    slots: Optional[List[PTMSlotOut]] = None


# ---- AI-Assisted Question Paper & Quiz Generator ------------------------
PaperDifficulty = Literal["easy_foundational", "standard_board", "rigorous_exemplar"]


class QuestionItem(BaseModel):
    number: int
    question_type: str
    marks: int
    question_text: str
    options: Optional[List[str]] = None
    correct_answer: str
    solution_text: str
    step_marking_scheme: Optional[str] = None


class SectionItem(BaseModel):
    section_name: str
    section_title: str
    marks_per_question: int
    questions: List[QuestionItem] = []
    total_section_marks: int = 0


class CustomBlueprintSectionIn(BaseModel):
    section_name: str
    section_title: str
    question_type: str = "mcq"  # "mcq", "vsa", "sa", "la", "case_study", "assertion_reason"
    marks_per_question: int = 1
    question_count: int = 5
    internal_choice_count: int = 0


class UpdateQuestionIn(BaseModel):
    question_text: Optional[str] = None
    options: Optional[List[str]] = None
    correct_answer: Optional[str] = None
    solution_text: Optional[str] = None
    step_marking_scheme: Optional[str] = None


class GeneratePaperIn(BaseModel):
    branch_id: Optional[int] = None
    batch_id: Optional[int] = None
    title: str = Field(min_length=2, max_length=180)
    subject: str = Field(min_length=1, max_length=80)
    class_level: str = Field(min_length=1, max_length=20)
    chapter_numbers: List[int] = []
    total_marks: int = Field(default=40, ge=10, le=100)
    duration_minutes: int = Field(default=90, ge=15, le=240)
    difficulty: PaperDifficulty = "standard_board"
    instructions: Optional[str] = None
    custom_blueprint: Optional[List[CustomBlueprintSectionIn]] = None


class QuestionPaperOut(BaseModel):
    id: int
    branch_id: int
    branch_name: str
    batch_id: Optional[int] = None
    batch_name: Optional[str] = None
    title: str
    subject: str
    class_level: str
    chapters_covered: str
    total_marks: int
    duration_minutes: int
    difficulty: str
    instructions: Optional[str] = None
    sections: List[SectionItem] = []
    answer_key: dict[str, str] = {}
    total_questions: int = 0
    status: str
    created_by_name: str
    created_at: datetime


class QuestionBankItemOut(BaseModel):
    id: int
    class_level: str
    subject: str
    chapter_number: int
    chapter_title: str
    question_type: str
    marks: int
    difficulty: str
    question_text: str
    options: Optional[List[str]] = None
    correct_answer: str
    solution_text: str
    step_marking_scheme: Optional[str] = None
    source: str


# ---- weekly student academic digest (WhatsApp & SMS) ----------------
class WeeklyExamSummaryItem(BaseModel):
    exam_id: int
    title: str
    subject: str
    exam_date: date
    marks_obtained: Optional[float] = None
    total_marks: float
    percentage: Optional[float] = None
    grade: Optional[str] = None
    is_absent: bool = False


class UpcomingExamSummaryItem(BaseModel):
    exam_id: int
    title: str
    subject: str
    exam_date: date
    total_marks: float


class WeeklyAttendanceSummary(BaseModel):
    total_classes: int
    present: int
    late: int
    absent: int
    percentage: float
    status_label: str


class StudentWeeklyDigestItem(BaseModel):
    student_id: int
    student_name: str
    admission_no: str
    class_level: str
    branch_name: str
    branch_phone: str
    guardian_name: str
    guardian_phone: str
    week_start: date
    week_end: date
    attendance: WeeklyAttendanceSummary
    weekly_exams: List[WeeklyExamSummaryItem] = []
    upcoming_exams: List[UpcomingExamSummaryItem] = []
    faculty_note: str
    whatsapp_message: str
    whatsapp_url: str




    sms_message: str
    last_sent_at: Optional[datetime] = None
    last_channel: Optional[str] = None


class WeeklyDigestBatchPreviewOut(BaseModel):
    batch_id: Optional[int] = None
    batch_name: Optional[str] = None
    class_level: Optional[str] = None
    week_start: date
    week_end: date
    total_students: int
    avg_attendance_pct: float
    total_tests_conducted: int
    students: List[StudentWeeklyDigestItem] = []


class WeeklyDigestDispatchIn(BaseModel):
    student_ids: Optional[List[int]] = None
    batch_id: Optional[int] = None
    week_start: Optional[date] = None
    week_end: Optional[date] = None
    channel: str = "whatsapp"  # "whatsapp", "sms", "both"
    custom_note: Optional[str] = None


class WeeklyDigestDispatchRecordItem(BaseModel):
    student_id: int
    student_name: str
    guardian_name: str
    guardian_phone: str
    channel: str
    status: str
    whatsapp_url: Optional[str] = None


class WeeklyDigestDispatchOut(BaseModel):
    total_targeted: int
    dispatched_count: int
    failed_count: int
    dispatched_at: datetime
    records: List[WeeklyDigestDispatchRecordItem] = []


class WeeklyDigestHistoryItem(BaseModel):
    id: int
    student_id: int
    student_name: str
    admission_no: str
    batch_name: Optional[str] = None
    week_start: date
    week_end: date
    channel: str
    recipient_name: str
    recipient_phone: str
    attendance_summary: str
    exams_summary: str
    message_text: str
    status: str
    sent_by_name: str
    created_at: datetime


# ---- Student Performance Trends & Predictive Board Analytics ---------
class MonthlyTrajectoryPoint(BaseModel):
    month_key: str  # e.g. "2026-08"
    month_label: str  # e.g. "Aug 2026"
    student_avg_pct: Optional[float] = None
    cohort_avg_pct: Optional[float] = None
    tests_count: int = 0


class SubjectMasteryItem(BaseModel):
    subject: str
    student_avg_pct: float
    cohort_avg_pct: float
    highest_pct: float
    tests_taken: int
    trajectory: Literal["improving", "steady", "declining"]
    status: str  # "Mastery (90%+)", "Proficient (75-89%)", "Developing (60-74%)", "Critical (<60%)"


class PredictiveBoardModelOut(BaseModel):
    projected_percentage: float
    range_min: float
    range_max: float
    projected_grade: str
    confidence_level: str  # "High Confidence", "Moderate Confidence", "Developing Data"
    tier_label: str  # e.g. "CBSE Board Distinction (Projected 85%+)"
    consistency_score: int  # 0 to 100
    attendance_factor: str  # e.g. "+1.0% Consistency bonus (92% attendance)"
    key_drivers: List[str] = []


class StudentQuartileStanding(BaseModel):
    cohort_rank: int
    cohort_total: int
    percentile_rank: float
    quartile: str  # "Quartile 1 (Top 25%)", "Quartile 2 (25-50%)", "Quartile 3 (50-75%)", "Quartile 4 (75-100%)"
    badge_label: str  # "CBSE Board Rankers Circle", "Core Board Ready", "Remedial Track"


class StudentPerformanceTrendsOut(BaseModel):
    student_id: int
    student_name: str
    admission_no: str
    class_level: str
    branch_name: str
    cumulative_avg_pct: float
    total_tests_taken: int
    attendance_pct: float
    trajectory_points: List[MonthlyTrajectoryPoint] = []
    subject_mastery: List[SubjectMasteryItem] = []
    predictive_board: PredictiveBoardModelOut
    quartile_standing: StudentQuartileStanding


class StudentComparisonItem(BaseModel):
    student_id: int
    student_name: str
    admission_no: str
    class_level: str
    cumulative_avg_pct: float
    attendance_pct: float
    tests_taken: int
    projected_board_pct: float
    projected_grade: str
    subject_scores: Dict[str, float] = {}


class StudentsSideBySideComparisonOut(BaseModel):
    student_a: StudentComparisonItem
    student_b: StudentComparisonItem
    common_subjects: List[str] = []
    cohort_averages: Dict[str, float] = {}


# ---- Student Inquiries & Admission CRM -------------------------------
class InquiryIn(BaseModel):
    student_name: str
    guardian_name: str
    phone: str
    email: Optional[str] = None
    current_school: str = ""
    class_level: str  # "9", "10", "11", "12"
    target_stream: str = "CBSE Board Excellence"
    source: str = "walk_in"
    branch_id: Optional[int] = None
    counselor_id: Optional[int] = None
    notes: Optional[str] = None
    next_followup_date: Optional[date] = None


class InquiryPatch(BaseModel):
    student_name: Optional[str] = None
    guardian_name: Optional[str] = None
    phone: Optional[str] = None
    email: Optional[str] = None
    current_school: Optional[str] = None
    class_level: Optional[str] = None
    target_stream: Optional[str] = None
    source: Optional[str] = None
    status: Optional[str] = None
    loss_reason: Optional[str] = None
    counselor_id: Optional[int] = None
    demo_batch_id: Optional[int] = None
    demo_date: Optional[date] = None
    next_followup_date: Optional[date] = None
    notes: Optional[str] = None


class InquiryFollowupIn(BaseModel):
    interaction_type: str = "phone_call"  # phone_call, whatsapp, walk_in_visit, demo_feedback
    notes: str
    outcome: str = "Follow-up logged"
    next_followup_date: Optional[date] = None
    update_status: Optional[str] = None


class InquiryScheduleDemoIn(BaseModel):
    demo_batch_id: int
    demo_date: date
    notes: Optional[str] = None


class InquiryConvertAdmissionIn(BaseModel):
    batch_id: int
    admission_no: Optional[str] = None
    admission_fee: Optional[float] = None
    initial_payment: Optional[float] = None
    payment_method: Optional[str] = "upi"
    guardian_email: Optional[EmailStr] = None
    parent_password: Optional[str] = None


class InquiryFollowupOut(BaseModel):
    id: int
    inquiry_id: int
    counselor_id: int
    counselor_name: str
    interaction_type: str
    notes: str
    outcome: str
    next_followup_date: Optional[date] = None
    created_at: datetime


class InquiryOut(BaseModel):
    id: int
    branch_id: int
    branch_name: str
    branch_phone: str
    student_name: str
    guardian_name: str
    phone: str
    email: Optional[str] = None
    current_school: str
    class_level: str
    target_stream: str
    source: str
    status: str
    loss_reason: Optional[str] = None
    counselor_id: Optional[int] = None
    counselor_name: Optional[str] = None
    demo_batch_id: Optional[int] = None
    demo_batch_name: Optional[str] = None
    demo_date: Optional[date] = None
    next_followup_date: Optional[date] = None
    is_followup_due: bool = False
    is_followup_overdue: bool = False
    notes: Optional[str] = None
    converted_student_id: Optional[int] = None
    created_at: datetime
    updated_at: datetime
    followups_count: int = 0
    followups: List[InquiryFollowupOut] = []


class InquiryKpisOut(BaseModel):
    total_inquiries: int
    new_leads_count: int
    contacted_count: int
    demo_scheduled_count: int
    demo_attended_count: int
    negotiation_count: int
    admitted_count: int
    lost_count: int
    conversion_rate_pct: float
    followups_due_today: int
    followups_overdue: int


class InquiryAdmissionConfirmationOut(BaseModel):
    inquiry_id: int
    student_id: int
    admission_no: str
    student_name: str
    batch_name: str
    branch_name: str
    guardian_phone: str
    whatsapp_welcome_message: str
    whatsapp_url: str


class InquiryDemoInviteOut(BaseModel):
    inquiry_id: int
    student_name: str
    guardian_phone: str
    demo_date: date
    demo_batch_name: str
    branch_name: str
    branch_address: str
    whatsapp_message: str
    whatsapp_url: str


# ---- Faculty Lecture Notes & NCERT Study Material Vault -------------
class StudyMaterialIn(BaseModel):
    class_level: str
    subject: str
    chapter_number: int = 1
    chapter_title: str
    title: str
    material_type: str = "revision_notes"  # revision_notes, formula_sheet, pyq_bank, exemplar_solutions, lecture_video, sample_paper
    description: Optional[str] = None
    file_url: str
    file_type: str = "pdf"  # pdf, video, doc, link
    file_size_bytes: Optional[int] = None
    video_duration_minutes: Optional[int] = None
    batch_id: Optional[int] = None
    branch_id: Optional[int] = None
    status: str = "published"


class StudyMaterialPatch(BaseModel):
    class_level: Optional[str] = None
    subject: Optional[str] = None
    chapter_number: Optional[int] = None
    chapter_title: Optional[str] = None
    title: Optional[str] = None
    material_type: Optional[str] = None
    description: Optional[str] = None
    file_url: Optional[str] = None
    file_type: Optional[str] = None
    file_size_bytes: Optional[int] = None
    video_duration_minutes: Optional[int] = None
    batch_id: Optional[int] = None
    status: Optional[str] = None


class StudyMaterialOut(BaseModel):
    id: int
    branch_id: int
    branch_name: str
    batch_id: Optional[int] = None
    batch_name: Optional[str] = None
    class_level: str
    subject: str
    chapter_number: int
    chapter_title: str
    title: str
    material_type: str
    description: Optional[str] = None
    file_url: str
    file_type: str
    file_size_bytes: Optional[int] = None
    video_duration_minutes: Optional[int] = None
    status: str
    downloads_count: int
    views_count: int
    uploaded_by: int
    author_name: str
    created_at: datetime
    updated_at: datetime
    is_bookmarked: bool = False


class StudyMaterialKpisOut(BaseModel):
    total_materials: int
    revision_notes_count: int
    formula_sheets_count: int
    pyq_banks_count: int
    lecture_videos_count: int
    total_downloads: int
    total_views: int


class StudyMaterialAccessIn(BaseModel):
    action: str = "view"  # view, download, bookmark


class StudyMaterialAccessLogOut(BaseModel):
    id: int
    material_id: int
    student_id: int
    student_name: str
    action: str
    created_at: datetime








