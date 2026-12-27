"""Weekly Academic Performance Digest router for Study Circle.

Compiles automated weekly summaries for CBSE 9th-12th students:
- Roll call lecture attendance over the week.
- Periodic tests and weekly quizzes taken and scored.
- Upcoming exam schedule for the next 7 days.
- AI-synthesized teacher note & actionable guidance.
- Pre-encoded WhatsApp progress message and SMS texts.
- One-click or batch dispatch with audit logging.
"""

from datetime import date, datetime, timedelta, timezone
from typing import List, Optional
import urllib.parse

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy import desc, select
from sqlalchemy.orm import Session

from ..database import get_db
from ..deps import ADMIN_ROLES, ensure_branch, get_current_user, read_branch, require_roles
from ..services import student_profile_for
from ..models import (
    AttendanceRecord,
    Batch,
    Branch,
    Enrollment,
    Exam,
    ExamResult,
    Role,
    StudentProfile,
    User,
    WeeklyDigestNotification,
)
from .. import schemas as s

router = APIRouter(prefix="/digests", tags=["weekly-digests"])

FACULTY_OR_ADMIN = (*ADMIN_ROLES, Role.faculty.value)


def _clean_phone(phone: Optional[str]) -> str:
    if not phone:
        return ""
    clean = "".join(ch for ch in str(phone) if ch.isdigit() or ch == "+")
    if clean and not clean.startswith("+") and len(clean) == 10:
        clean = f"+91{clean}"
    return clean


def _compute_grade(pct: Optional[float], is_absent: bool = False) -> str:
    if is_absent:
        return "AB"
    if pct is None:
        return "—"
    if pct >= 90:
        return "A1"
    if pct >= 80:
        return "A2"
    if pct >= 70:
        return "B1"
    if pct >= 60:
        return "B2"
    if pct >= 50:
        return "C1"
    if pct >= 40:
        return "C2"
    if pct >= 33:
        return "D"
    return "E"


def _compute_student_weekly_digest(
    db: Session,
    sp: StudentProfile,
    week_start: date,
    week_end: date,
    custom_note: Optional[str] = None,
) -> s.StudentWeeklyDigestItem:
    user = sp.user
    student_name = user.full_name if user else "Student"
    branch = db.get(Branch, sp.branch_id)
    branch_name = branch.name if branch else "Study Circle Surat"
    branch_phone = branch.phone if branch else "+91 98250 11223"

    # 1. Weekly Attendance
    records = (
        db.query(AttendanceRecord)
        .filter(
            AttendanceRecord.student_id == sp.id,
            AttendanceRecord.on_date >= week_start,
            AttendanceRecord.on_date <= week_end,
        )
        .all()
    )
    total_classes = len(records)
    present_count = sum(1 for r in records if r.status == "present")
    late_count = sum(1 for r in records if r.status == "late")
    absent_count = sum(1 for r in records if r.status == "absent")
    attended = present_count + late_count

    if total_classes > 0:
        attendance_pct = round((attended / total_classes) * 100, 1)
    else:
        attendance_pct = 100.0

    if total_classes == 0:
        status_label = "No Classes Scheduled"
    elif attendance_pct >= 90:
        status_label = "Exemplary Attendance"
    elif attendance_pct >= 75:
        status_label = "CBSE Board Compliant"
    else:
        status_label = "Defaulter Risk (<75%)"

    attendance_summary = s.WeeklyAttendanceSummary(
        total_classes=total_classes,
        present=present_count,
        late=late_count,
        absent=absent_count,
        percentage=attendance_pct,
        status_label=status_label,
    )

    # 2. Weekly Exam & Quiz Results
    student_batch_ids = [
        row[0]
        for row in db.query(Enrollment.batch_id)
        .filter(Enrollment.student_id == sp.id)
        .all()
    ]
    exam_results = (
        db.query(ExamResult, Exam)
        .join(Exam, ExamResult.exam_id == Exam.id)
        .filter(
            ExamResult.student_id == sp.id,
            Exam.exam_date >= week_start,
            Exam.exam_date <= week_end,
        )
        .order_by(Exam.exam_date.asc())
        .all()
    )

    weekly_exams: List[s.WeeklyExamSummaryItem] = []
    for er, ex in exam_results:
        pct_val = (
            round((er.marks_obtained / ex.total_marks) * 100, 1)
            if er.marks_obtained is not None and ex.total_marks > 0 and not er.is_absent
            else None
        )
        weekly_exams.append(
            s.WeeklyExamSummaryItem(
                exam_id=ex.id,
                title=ex.title,
                subject=ex.subject,
                exam_date=ex.exam_date,
                marks_obtained=er.marks_obtained,
                total_marks=ex.total_marks,
                percentage=pct_val,
                grade=_compute_grade(pct_val, bool(er.is_absent)),
                is_absent=bool(er.is_absent),
            )
        )

    # 3. Upcoming Exams in Next 7 Days
    upcoming_limit = week_end + timedelta(days=7)
    upcoming_exams_query = []
    if student_batch_ids:
        upcoming_exams_query = (
            db.query(Exam)
            .filter(
                Exam.batch_id.in_(student_batch_ids),
                Exam.exam_date > week_end,
                Exam.exam_date <= upcoming_limit,
            )
            .order_by(Exam.exam_date.asc())
            .all()
        )

    upcoming_exams = [
        s.UpcomingExamSummaryItem(
            exam_id=ue.id,
            title=ue.title,
            subject=ue.subject,
            exam_date=ue.exam_date,
            total_marks=ue.total_marks,
        )
        for ue in upcoming_exams_query
    ]

    # 4. Synthesize Faculty Note
    if custom_note and custom_note.strip():
        faculty_note = custom_note.strip()
    else:
        graded_pcts = [we.percentage for we in weekly_exams if we.percentage is not None]
        avg_score = (sum(graded_pcts) / len(graded_pcts)) if graded_pcts else None

        if avg_score is not None and avg_score >= 85:
            faculty_note = "Outstanding academic mastery this week! Keep maintaining high precision in numericals and step marking."
        elif avg_score is not None and avg_score >= 70:
            faculty_note = "Good conceptual consistency. Focus on revision for upcoming assessments and clarify any pending doubts."
        elif avg_score is not None and avg_score < 60:
            faculty_note = "Requires targeted revision in weak topics. Recommended to attend faculty doubt clinics on Tuesday/Thursday."
        elif attendance_pct < 75 and total_classes > 0:
            faculty_note = f"Attendance dropped to {attendance_pct}%. CBSE mandates 75% minimum roll call for board exam eligibility."
        elif total_classes > 0 and attended == total_classes:
            faculty_note = "100% attendance maintained this week. Consistent lecture presence will ensure solid board foundation."
        else:
            faculty_note = "Regular study schedule recommended. Maintain formula summaries and complete chapter assignments."

    # 5. Build WhatsApp Message
    exam_lines = []
    for we in weekly_exams:
        if we.is_absent:
            exam_lines.append(f"• {we.title} ({we.subject}): *Absent*")
        elif we.marks_obtained is not None:
            exam_lines.append(f"• {we.title} ({we.subject}): *{we.marks_obtained}/{we.total_marks}* ({we.percentage}%, Grade {we.grade or '—'})")
        else:
            exam_lines.append(f"• {we.title} ({we.subject}): *Marks Pending*")

    weekly_exams_text = "\n".join(exam_lines) if exam_lines else "• No periodic tests conducted this week."

    upcoming_lines = [
        f"• {ue.title} ({ue.subject}) — {ue.exam_date.strftime('%d %b %Y')}"
        for ue in upcoming_exams
    ]
    upcoming_exams_text = "\n".join(upcoming_lines) if upcoming_lines else "• No exams scheduled in the next 7 days."

    start_str = week_start.strftime("%d %b %Y")
    end_str = week_end.strftime("%d %b %Y")

    wa_msg = (
        f"*Study Circle CBSE — Weekly Academic Digest*\n\n"
        f"Student: *{student_name}* (Adm: {sp.admission_no})\n"
        f"Class: Class {sp.class_level} • {branch_name}\n"
        f"Week: {start_str} to {end_str}\n\n"
        f"📅 *Roll Call Attendance:*\n"
        f"• Attended: *{attended} / {total_classes}* lectures ({attendance_pct}%)\n"
        f"• Weekly Status: *{status_label}*\n\n"
        f"📝 *Weekly Tests & Quizzes:*\n"
        f"{weekly_exams_text}\n\n"
        f"⏳ *Upcoming Exams (Next 7 Days):*\n"
        f"{upcoming_exams_text}\n\n"
        f"💡 *CBSE Faculty Note:*\n"
        f"{faculty_note}\n\n"
        f"Academic Desk: {branch_phone}\n"
        f"— Study Circle Surat"
    )

    clean_p = _clean_phone(sp.guardian_phone)
    wa_url = (
        f"https://api.whatsapp.com/send?phone={clean_p}&text={urllib.parse.quote(wa_msg)}"
        if clean_p
        else f"https://api.whatsapp.com/send?text={urllib.parse.quote(wa_msg)}"
    )

    # 6. Concise SMS Message
    test_short = f"{len(weekly_exams)} tests" if weekly_exams else "No tests"
    sms_msg = (
        f"Study Circle Weekly Digest for {student_name}: Attendance {attended}/{total_classes} ({attendance_pct}%). "
        f"Tests: {test_short}. Note: {faculty_note[:60]}... Desk: {branch_phone}"
    )

    # 7. Check last notification
    last_log = (
        db.query(WeeklyDigestNotification)
        .filter(
            WeeklyDigestNotification.student_id == sp.id,
            WeeklyDigestNotification.week_start == week_start,
            WeeklyDigestNotification.week_end == week_end,
        )
        .order_by(WeeklyDigestNotification.created_at.desc())
        .first()
    )

    return s.StudentWeeklyDigestItem(
        student_id=sp.id,
        student_name=student_name,
        admission_no=sp.admission_no,
        class_level=sp.class_level,
        branch_name=branch_name,
        branch_phone=branch_phone,
        guardian_name=sp.guardian_name,
        guardian_phone=sp.guardian_phone,
        week_start=week_start,
        week_end=week_end,
        attendance=attendance_summary,
        weekly_exams=weekly_exams,
        upcoming_exams=upcoming_exams,
        faculty_note=faculty_note,
        whatsapp_message=wa_msg,
        whatsapp_url=wa_url,
        sms_message=sms_msg,
        last_sent_at=last_log.created_at if last_log else None,
        last_channel=last_log.channel if last_log else None,
    )


@router.get("/preview", response_model=s.WeeklyDigestBatchPreviewOut)
def preview_weekly_digest(
    batch_id: Optional[int] = Query(None),
    week_start: Optional[date] = Query(None),
    week_end: Optional[date] = Query(None),
    custom_note: Optional[str] = Query(None),
    db: Session = Depends(get_db),
    user: User = Depends(require_roles(*FACULTY_OR_ADMIN)),
):
    if not week_end:
        week_end = date.today()
    if not week_start:
        week_start = week_end - timedelta(days=6)

    if week_start > week_end:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="week_start cannot be after week_end",
        )

    batch = None
    if batch_id:
        batch = db.get(Batch, batch_id)
        if not batch:
            raise HTTPException(status_code=404, detail="Batch not found")
        ensure_branch(user, batch.branch_id)
        students = (
            db.query(StudentProfile)
            .join(Enrollment, Enrollment.student_id == StudentProfile.id)
            .filter(Enrollment.batch_id == batch.id)
            .all()
        )
    else:
        q = db.query(StudentProfile).join(User, StudentProfile.user_id == User.id).filter(User.is_active.is_(True))
        if user.role != Role.super_admin.value:
            q = q.filter(StudentProfile.branch_id == user.branch_id)
        students = q.all()

    student_items: List[s.StudentWeeklyDigestItem] = []
    total_tests = 0
    total_att_pct = 0.0

    for sp in students:
        digest = _compute_student_weekly_digest(
            db=db,
            sp=sp,
            week_start=week_start,
            week_end=week_end,
            custom_note=custom_note,
        )
        student_items.append(digest)
        total_tests += len(digest.weekly_exams)
        total_att_pct += digest.attendance.percentage

    avg_att = (
        round(total_att_pct / len(student_items), 1)
        if student_items
        else 100.0
    )

    return s.WeeklyDigestBatchPreviewOut(
        batch_id=batch.id if batch else None,
        batch_name=batch.name if batch else "All Branch Batches",
        class_level=batch.class_level if batch else None,
        week_start=week_start,
        week_end=week_end,
        total_students=len(student_items),
        avg_attendance_pct=avg_att,
        total_tests_conducted=total_tests,
        students=student_items,
    )


@router.get("/students/{student_id}", response_model=s.StudentWeeklyDigestItem)
def get_student_weekly_digest(
    student_id: int,
    week_start: Optional[date] = Query(None),
    week_end: Optional[date] = Query(None),
    custom_note: Optional[str] = Query(None),
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
):
    sp = db.get(StudentProfile, student_id)
    if not sp:
        raise HTTPException(status_code=404, detail="Student profile not found")

    if user.role in (Role.student.value, Role.parent.value):
        my_sp = student_profile_for(db, user)
        if not my_sp or my_sp.id != sp.id:
            raise HTTPException(status_code=403, detail="Forbidden")
    else:
        ensure_branch(user, sp.branch_id)

    if not week_end:
        week_end = date.today()
    if not week_start:
        week_start = week_end - timedelta(days=6)

    return _compute_student_weekly_digest(
        db=db,
        sp=sp,
        week_start=week_start,
        week_end=week_end,
        custom_note=custom_note,
    )


@router.post("/dispatch", response_model=s.WeeklyDigestDispatchOut)
def dispatch_weekly_digest(
    payload: s.WeeklyDigestDispatchIn,
    db: Session = Depends(get_db),
    user: User = Depends(require_roles(*FACULTY_OR_ADMIN)),
):
    week_end = payload.week_end or date.today()
    week_start = payload.week_start or (week_end - timedelta(days=6))

    if week_start > week_end:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="week_start cannot be after week_end",
        )

    # Determine student profiles
    if payload.student_ids:
        students = (
            db.query(StudentProfile)
            .filter(StudentProfile.id.in_(payload.student_ids))
            .all()
        )
    elif payload.batch_id:
        batch = db.get(Batch, payload.batch_id)
        if not batch:
            raise HTTPException(status_code=404, detail="Batch not found")
        ensure_branch(user, batch.branch_id)
        students = (
            db.query(StudentProfile)
            .join(Enrollment, Enrollment.student_id == StudentProfile.id)
            .filter(Enrollment.batch_id == batch.id)
            .all()
        )
    else:
        q = db.query(StudentProfile).join(User, StudentProfile.user_id == User.id).filter(User.is_active.is_(True))
        if user.role != Role.super_admin.value:
            q = q.filter(StudentProfile.branch_id == user.branch_id)
        students = q.all()

    now = datetime.now(timezone.utc)
    records: List[s.WeeklyDigestDispatchRecordItem] = []
    dispatched_count = 0
    failed_count = 0

    for sp in students:
        # Enforce branch scope
        if user.role != Role.super_admin.value and sp.branch_id != user.branch_id:
            continue

        try:
            digest = _compute_student_weekly_digest(
                db=db,
                sp=sp,
                week_start=week_start,
                week_end=week_end,
                custom_note=payload.custom_note,
            )

            msg_text = (
                digest.sms_message
                if payload.channel == "sms"
                else digest.whatsapp_message
            )

            # Create notification audit record
            notif = WeeklyDigestNotification(
                branch_id=sp.branch_id,
                student_id=sp.id,
                batch_id=payload.batch_id,
                week_start=week_start,
                week_end=week_end,
                channel=payload.channel,
                recipient_name=sp.guardian_name,
                recipient_phone=sp.guardian_phone,
                attendance_summary=f"{digest.attendance.present + digest.attendance.late}/{digest.attendance.total_classes} ({digest.attendance.percentage}%)",
                exams_summary=f"{len(digest.weekly_exams)} tests ({digest.attendance.status_label})",
                message_text=msg_text,
                status="sent",
                sent_by_user_id=user.id,
                created_at=now,
            )
            db.add(notif)
            dispatched_count += 1
            records.append(
                s.WeeklyDigestDispatchRecordItem(
                    student_id=sp.id,
                    student_name=digest.student_name,
                    guardian_name=sp.guardian_name,
                    guardian_phone=sp.guardian_phone,
                    channel=payload.channel,
                    status="sent",
                    whatsapp_url=digest.whatsapp_url,
                )
            )
        except Exception:
            failed_count += 1
            records.append(
                s.WeeklyDigestDispatchRecordItem(
                    student_id=sp.id,
                    student_name=sp.user.full_name if sp.user else "Student",
                    guardian_name=sp.guardian_name,
                    guardian_phone=sp.guardian_phone,
                    channel=payload.channel,
                    status="failed",
                    whatsapp_url=None,
                )
            )

    db.commit()

    return s.WeeklyDigestDispatchOut(
        total_targeted=len(students),
        dispatched_count=dispatched_count,
        failed_count=failed_count,
        dispatched_at=now,
        records=records,
    )


@router.get("/history", response_model=List[s.WeeklyDigestHistoryItem])
def get_weekly_digest_history(
    batch_id: Optional[int] = Query(None),
    channel: Optional[str] = Query(None),
    limit: int = Query(50, ge=1, le=200),
    db: Session = Depends(get_db),
    user: User = Depends(require_roles(*FACULTY_OR_ADMIN)),
):
    q = db.query(WeeklyDigestNotification).order_by(
        WeeklyDigestNotification.created_at.desc()
    )

    if user.role != Role.super_admin.value:
        q = q.filter(WeeklyDigestNotification.branch_id == user.branch_id)

    if batch_id:
        q = q.filter(WeeklyDigestNotification.batch_id == batch_id)

    if channel:
        q = q.filter(WeeklyDigestNotification.channel == channel)

    logs = q.limit(limit).all()

    items: List[s.WeeklyDigestHistoryItem] = []
    for lg in logs:
        st_user = lg.student.user if lg.student else None
        sender = db.get(User, lg.sent_by_user_id)
        items.append(
            s.WeeklyDigestHistoryItem(
                id=lg.id,
                student_id=lg.student_id,
                student_name=st_user.full_name if st_user else "Student",
                admission_no=lg.student.admission_no if lg.student else "—",
                batch_name=lg.batch.name if lg.batch else "—",
                week_start=lg.week_start,
                week_end=lg.week_end,
                channel=lg.channel,
                recipient_name=lg.recipient_name,
                recipient_phone=lg.recipient_phone,
                attendance_summary=lg.attendance_summary,
                exams_summary=lg.exams_summary,
                message_text=lg.message_text,
                status=lg.status,
                sent_by_name=sender.full_name if sender else "Staff",
                created_at=lg.created_at,
            )
        )

    return items
