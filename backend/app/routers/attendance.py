from __future__ import annotations
from datetime import date, datetime, timezone
from typing import List, Optional
import urllib.parse

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy import desc, select
from sqlalchemy.orm import Session

from .. import models as m
from .. import schemas as s
from ..database import get_db
from ..deps import ADMIN_ROLES, ensure_branch, get_current_user, read_branch, require_roles
from ..services import faculty_profile_for, get_or_404, student_profile_for
from .batches import load_batch

router = APIRouter(prefix="/attendance", tags=["attendance"])
FACULTY = m.Role.faculty.value
STUDENT = m.Role.student.value
PARENT = m.Role.parent.value


def _out(r: m.AttendanceRecord) -> s.AttendanceOut:
    return s.AttendanceOut(id=r.id, batch_id=r.batch_id, student_id=r.student_id, on_date=r.on_date, status=r.status, note=r.note)


def summarize(student_id: int, records: List[m.AttendanceRecord]) -> s.AttendanceSummary:
    c = {k: 0 for k in ("present", "absent", "late", "leave")}
    for r in records:
        c[r.status] += 1
    total = len(records)
    attended = c["present"] + c["late"]  # late still counts as attended
    pct = round(100 * attended / total, 1) if total else 0.0
    return s.AttendanceSummary(student_id=student_id, total=total, percentage=pct, **c)


@router.post("/mark", response_model=List[s.AttendanceOut])
def mark_attendance(body: s.AttendanceMarkIn, user: m.User = Depends(require_roles(*ADMIN_ROLES, FACULTY)), db: Session = Depends(get_db)):
    """Create or overwrite attendance for one batch on one date (idempotent per student)."""
    if body.on_date > date.today():
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "Cannot mark attendance for a future date")
    batch = load_batch(db, user, body.batch_id)  # faculty may only mark their own batches
    enrolled = set(db.scalars(select(m.Enrollment.student_id).where(m.Enrollment.batch_id == batch.id)))
    ids = [r.student_id for r in body.records]
    if len(ids) != len(set(ids)):
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "Duplicate student in records")
    unknown = set(ids) - enrolled
    if unknown:
        raise HTTPException(status.HTTP_400_BAD_REQUEST, f"Students not enrolled in this batch: {sorted(unknown)}")
    existing = {
        r.student_id: r
        for r in db.scalars(select(m.AttendanceRecord).where(m.AttendanceRecord.batch_id == batch.id, m.AttendanceRecord.on_date == body.on_date))
    }
    out = []
    for e in body.records:
        rec = existing.get(e.student_id)
        if rec:
            rec.status, rec.note, rec.marked_by = e.status, e.note, user.id
        else:
            rec = m.AttendanceRecord(branch_id=batch.branch_id, batch_id=batch.id, student_id=e.student_id,
                                     on_date=body.on_date, status=e.status, note=e.note, marked_by=user.id)
            db.add(rec)
        out.append(rec)
    db.commit()
    return [_out(r) for r in out]


@router.get("", response_model=List[s.AttendanceOut])
def get_attendance(batch_id: int, on_date: date, user: m.User = Depends(require_roles(*ADMIN_ROLES, FACULTY)), db: Session = Depends(get_db)):
    batch = load_batch(db, user, batch_id)
    rows = db.scalars(select(m.AttendanceRecord).where(m.AttendanceRecord.batch_id == batch.id, m.AttendanceRecord.on_date == on_date))
    return [_out(r) for r in rows]


@router.get("/me", response_model=s.AttendanceSummary)
def my_summary(batch_id: Optional[int] = None, user: m.User = Depends(require_roles(STUDENT, PARENT)), db: Session = Depends(get_db)):
    sp = student_profile_for(db, user)
    if not sp:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Student profile not found")
    stmt = select(m.AttendanceRecord).where(m.AttendanceRecord.student_id == sp.id)
    if batch_id:
        stmt = stmt.where(m.AttendanceRecord.batch_id == batch_id)
    return summarize(sp.id, list(db.scalars(stmt)))


@router.get("/me/history", response_model=List[s.AttendanceOut])
def my_history(limit: int = 60, user: m.User = Depends(require_roles(STUDENT, PARENT)), db: Session = Depends(get_db)):
    sp = student_profile_for(db, user)
    if not sp:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Student profile not found")
    stmt = select(m.AttendanceRecord).where(m.AttendanceRecord.student_id == sp.id).order_by(m.AttendanceRecord.on_date.desc()).limit(min(limit, 365))
    return [_out(r) for r in db.scalars(stmt)]


@router.get("/student/{student_id}", response_model=s.AttendanceSummary)
def student_summary(
    student_id: int,
    batch_id: Optional[int] = None,
    date_from: Optional[date] = None,
    date_to: Optional[date] = None,
    user: m.User = Depends(require_roles(*ADMIN_ROLES, FACULTY)),
    db: Session = Depends(get_db),
):
    sp = get_or_404(db, m.StudentProfile, student_id, "Student")
    ensure_branch(user, sp.branch_id)
    stmt = select(m.AttendanceRecord).where(m.AttendanceRecord.student_id == sp.id)
    if user.role == FACULTY:
        fp = faculty_profile_for(db, user)
        stmt = stmt.where(m.AttendanceRecord.batch_id.in_(select(m.Batch.id).where(m.Batch.faculty_id == (fp.id if fp else -1))))
    if batch_id:
        stmt = stmt.where(m.AttendanceRecord.batch_id == batch_id)
    if date_from:
        stmt = stmt.where(m.AttendanceRecord.on_date >= date_from)
    if date_to:
        stmt = stmt.where(m.AttendanceRecord.on_date <= date_to)
    return summarize(sp.id, list(db.scalars(stmt)))


def _clean_phone(phone: Optional[str]) -> str:
    if not phone:
        return ""
    digits = "".join(ch for ch in str(phone) if ch.isdigit())
    if len(digits) == 10:
        return f"91{digits}"
    return digits


def _build_attendance_alert(rec: m.AttendanceRecord, batch: m.Batch, sp: m.StudentProfile, branch: m.Branch) -> s.AttendanceAlertOut:
    g_name = sp.guardian_name or "Parent"
    s_name = sp.user.full_name if sp.user else "Student"
    adm_no = sp.admission_no or ""
    b_name = branch.name or "Study Circle"
    b_phone = branch.phone or "+91 98250 11001"
    clean_p = _clean_phone(sp.guardian_phone)
    date_str = rec.on_date.strftime("%d %b %Y")

    if rec.status == "absent":
        msg = (
            f"Dear {g_name},\n\n"
            f"Greetings from Study Circle ({b_name})!\n"
            f"This is an official notice to inform you that your ward *{s_name}* (Adm No: *{adm_no}*) was marked *ABSENT* today ({date_str}) for the *{batch.name}* ({batch.subject}) lecture.\n\n"
            f"Regular attendance is critical for CBSE board performance. If this was an uninformed leave or for any clarification, kindly contact our branch desk at {b_phone}.\n\n"
            f"Regards,\n"
            f"Study Circle Attendance Desk"
        )
        sms_text = (
            f"Study Circle Alert: Your ward {s_name} (Adm: {adm_no}) was marked ABSENT on {date_str} "
            f"for {batch.name} ({batch.subject}). For queries call {b_phone}."
        )
    else:
        msg = (
            f"Dear {g_name},\n\n"
            f"Greetings from Study Circle ({b_name})!\n"
            f"This is to inform you that your ward *{s_name}* (Adm No: *{adm_no}*) arrived *LATE* today ({date_str}) for the *{batch.name}* ({batch.subject}) lecture.\n\n"
            f"Kindly ensure punctuality for uninterrupted classroom learning.\n"
            f"Branch Contact: {b_phone}\n\n"
            f"Regards,\n"
            f"Study Circle Attendance Desk"
        )
        sms_text = (
            f"Study Circle Alert: Your ward {s_name} (Adm: {adm_no}) arrived LATE on {date_str} "
            f"for {batch.name}. Kindly ensure punctuality. Branch: {b_phone}."
        )

    wa_url = (
        f"https://api.whatsapp.com/send?phone={clean_p}&text={urllib.parse.quote(msg)}"
        if clean_p
        else f"https://api.whatsapp.com/send?text={urllib.parse.quote(msg)}"
    )
    sms_url = f"sms:{clean_p}?body={urllib.parse.quote(sms_text)}" if clean_p else f"sms:?body={urllib.parse.quote(sms_text)}"

    return s.AttendanceAlertOut(
        record_id=rec.id,
        batch_id=batch.id,
        batch_name=batch.name,
        class_level=batch.class_level,
        subject=batch.subject,
        student_id=sp.id,
        student_name=s_name,
        admission_no=adm_no,
        guardian_name=g_name,
        guardian_phone=sp.guardian_phone or "",
        on_date=rec.on_date,
        status=rec.status,
        note=rec.note or "",
        branch_name=b_name,
        branch_phone=b_phone,
        formatted_message=msg,
        whatsapp_url=wa_url,
        sms_text=sms_text,
        sms_url=sms_url,
        alert_sent_at=rec.alert_sent_at,
        alert_channel=rec.alert_channel,
    )


def _build_defaulter_alert(
    sp: m.StudentProfile,
    branch: m.Branch,
    total_classes: int,
    present_count: int,
    late_count: int,
    absent_count: int,
    streak: int,
    last_absent: Optional[date],
    last_notif: Optional[datetime],
) -> s.AttendanceDefaulterOut:
    g_name = sp.guardian_name or "Parent"
    s_name = sp.user.full_name if sp.user else "Student"
    adm_no = sp.admission_no or ""
    b_name = branch.name or "Study Circle"
    b_phone = branch.phone or "+91 98250 11001"
    clean_p = _clean_phone(sp.guardian_phone)

    attended = present_count + late_count
    pct = round(100.0 * attended / total_classes, 1) if total_classes > 0 else 100.0
    is_defaulter = pct < 75.0 or streak >= 3

    if pct < 60.0 or streak >= 3:
        risk_level = "critical"
    elif pct < 75.0 or streak >= 2:
        risk_level = "warning"
    else:
        risk_level = "normal"

    streak_str = f"• Recent Consecutive Absences: *{streak} days in a row*\n" if streak > 1 else ""
    wa_msg = (
        f"⚠️ *URGENT: CBSE ATTENDANCE DEFAULTER WARNING*\n\n"
        f"Dear {g_name},\n\n"
        f"Greetings from *Study Circle ({b_name})*.\n"
        f"This is an official academic notice regarding the attendance record of your ward *{s_name}* (Class {sp.class_level}th CBSE • Adm No: *{adm_no}*).\n\n"
        f"📊 *Attendance Analytics*:\n"
        f"• Current Attendance: *{pct}%* (CBSE Minimum Required: *75.0%*)\n"
        f"• Total Classes Held: *{total_classes}*\n"
        f"• Classes Attended: *{attended}*\n"
        f"• Unexcused Absences: *{absent_count} Missed Lectures*\n"
        f"{streak_str}\n"
        f"🚨 *Important CBSE Regulation*:\n"
        f"As per CBSE Board Examination Bye-Laws, a minimum of 75% attendance is mandatory to appear in board and term examinations. Defaulters risk debarment from CBSE practicals and final examinations.\n\n"
        f"Please schedule an urgent consultation with our academic coordinator at {b_phone} to address this attendance shortfall immediately.\n\n"
        f"Sincerely,\n"
        f"Academic Dean & Attendance Committee\n"
        f"Study Circle ({b_name} Campus)"
    )

    sms_msg = (
        f"Study Circle Alert: Ward {s_name} attendance dropped to {pct}%, below CBSE 75% threshold "
        f"({absent_count} classes missed). Urgent parent review required. Call {b_phone}."
    )

    wa_url = (
        f"https://api.whatsapp.com/send?phone={clean_p}&text={urllib.parse.quote(wa_msg)}"
        if clean_p
        else f"https://api.whatsapp.com/send?text={urllib.parse.quote(wa_msg)}"
    )
    sms_url = f"sms:{clean_p}?body={urllib.parse.quote(sms_msg)}" if clean_p else f"sms:?body={urllib.parse.quote(sms_msg)}"

    return s.AttendanceDefaulterOut(
        student_id=sp.id,
        student_name=s_name,
        admission_no=adm_no,
        class_level=sp.class_level,
        branch_id=branch.id,
        branch_name=b_name,
        guardian_name=g_name,
        guardian_phone=sp.guardian_phone or "",
        total_classes=total_classes,
        attended_classes=attended,
        absent_count=absent_count,
        late_count=late_count,
        attendance_pct=pct,
        consecutive_absent_streak=streak,
        is_cbse_defaulter=is_defaulter,
        risk_level=risk_level,
        last_absent_date=last_absent,
        last_notification_sent_at=last_notif,
        whatsapp_message=wa_msg,
        whatsapp_url=wa_url,
        sms_message=sms_msg,
        sms_url=sms_url,
    )


@router.get("/alerts", response_model=List[s.AttendanceAlertOut])
def get_attendance_alerts(
    batch_id: int,
    on_date: Optional[date] = None,
    user: m.User = Depends(require_roles(*ADMIN_ROLES, FACULTY)),
    db: Session = Depends(get_db),
):
    """Retrieve WhatsApp & SMS alert messages for absent and late students in a batch on a given date."""
    target_date = on_date or date.today()
    batch = load_batch(db, user, batch_id)
    branch = db.get(m.Branch, batch.branch_id)

    records = list(
        db.scalars(
            select(m.AttendanceRecord)
            .where(
                m.AttendanceRecord.batch_id == batch.id,
                m.AttendanceRecord.on_date == target_date,
                m.AttendanceRecord.status.in_(["absent", "late"]),
            )
        )
    )
    if not records:
        return []

    students = {
        sp.id: sp
        for sp in db.scalars(
            select(m.StudentProfile).where(
                m.StudentProfile.id.in_([r.student_id for r in records])
            )
        )
    }

    alerts = []
    for r in records:
        sp = students.get(r.student_id)
        if sp:
            alerts.append(_build_attendance_alert(r, batch, sp, branch))
    return alerts


@router.get("/branch-alerts", response_model=List[s.AttendanceAlertOut])
def get_branch_attendance_alerts(
    branch_id: Optional[int] = None,
    on_date: Optional[date] = None,
    user: m.User = Depends(require_roles(*ADMIN_ROLES)),
    db: Session = Depends(get_db),
):
    """Retrieve all absent and late attendance alerts for an entire branch on a date."""
    target_date = on_date or date.today()
    scope = read_branch(user, branch_id)

    q = (
        select(m.AttendanceRecord, m.Batch, m.StudentProfile, m.Branch)
        .join(m.Batch, m.Batch.id == m.AttendanceRecord.batch_id)
        .join(m.StudentProfile, m.StudentProfile.id == m.AttendanceRecord.student_id)
        .join(m.Branch, m.Branch.id == m.AttendanceRecord.branch_id)
        .where(
            m.AttendanceRecord.on_date == target_date,
            m.AttendanceRecord.status.in_(["absent", "late"]),
        )
    )
    if scope is not None:
        q = q.where(m.AttendanceRecord.branch_id == scope)

    rows = db.execute(q).unique().all()
    return [_build_attendance_alert(r, b, sp, br) for r, b, sp, br in rows]


@router.post("/alerts/{record_id}/dispatch", response_model=s.AttendanceAlertOut)
def dispatch_single_attendance_alert(
    record_id: int,
    payload: s.DispatchAttendanceAlertIn,
    user: m.User = Depends(require_roles(*ADMIN_ROLES, FACULTY)),
    db: Session = Depends(get_db),
):
    """Mark a single attendance alert dispatched via WhatsApp or SMS and record in notification audit log."""
    rec = get_or_404(db, m.AttendanceRecord, record_id)
    batch = get_or_404(db, m.Batch, rec.batch_id)
    sp = get_or_404(db, m.StudentProfile, rec.student_id)
    branch = get_or_404(db, m.Branch, rec.branch_id)

    ensure_branch(user, rec.branch_id)
    now_ts = datetime.now(timezone.utc)

    rec.alert_sent_at = now_ts
    rec.alert_channel = payload.channel

    alert = _build_attendance_alert(rec, batch, sp, branch)
    msg_body = alert.formatted_message if payload.channel == "whatsapp" else alert.sms_text
    if payload.custom_note:
        msg_body = f"{msg_body}\nTeacher Note: {payload.custom_note}"

    notif = m.AttendanceNotification(
        branch_id=rec.branch_id,
        student_id=sp.id,
        batch_id=batch.id,
        record_id=rec.id,
        notification_type="daily_absence" if rec.status == "absent" else "daily_late",
        channel=payload.channel,
        recipient_name=sp.guardian_name or "Parent",
        recipient_phone=sp.guardian_phone or "",
        message_text=msg_body,
        status="sent",
        sent_by_user_id=user.id,
        created_at=now_ts,
    )
    db.add(notif)
    db.commit()
    db.refresh(rec)

    return _build_attendance_alert(rec, batch, sp, branch)


@router.post("/alerts/broadcast", response_model=s.BroadcastAttendanceAlertsOut)
def broadcast_attendance_alerts(
    payload: s.BroadcastAttendanceAlertsIn,
    user: m.User = Depends(require_roles(*ADMIN_ROLES, FACULTY)),
    db: Session = Depends(get_db),
):
    """Bulk dispatch / record attendance alerts for a batch or branch."""
    target_date = payload.on_date or date.today()
    q = (
        select(m.AttendanceRecord, m.Batch, m.StudentProfile, m.Branch)
        .join(m.Batch, m.Batch.id == m.AttendanceRecord.batch_id)
        .join(m.StudentProfile, m.StudentProfile.id == m.AttendanceRecord.student_id)
        .join(m.Branch, m.Branch.id == m.AttendanceRecord.branch_id)
        .where(
            m.AttendanceRecord.on_date == target_date,
            m.AttendanceRecord.status.in_(["absent", "late"]),
        )
    )

    if payload.batch_id:
        batch = load_batch(db, user, payload.batch_id)
        q = q.where(m.AttendanceRecord.batch_id == batch.id)
    else:
        scope = read_branch(user, payload.branch_id)
        if scope is not None:
            q = q.where(m.AttendanceRecord.branch_id == scope)

    if not payload.force_all:
        q = q.where(m.AttendanceRecord.alert_sent_at.is_(None))

    rows = db.execute(q).unique().all()
    now_ts = datetime.now(timezone.utc)

    for r, b, sp, br in rows:
        r.alert_sent_at = now_ts
        r.alert_channel = payload.channel
        alert_obj = _build_attendance_alert(r, b, sp, br)
        msg_body = alert_obj.formatted_message if payload.channel == "whatsapp" else alert_obj.sms_text
        notif = m.AttendanceNotification(
            branch_id=r.branch_id,
            student_id=sp.id,
            batch_id=b.id,
            record_id=r.id,
            notification_type="daily_absence" if r.status == "absent" else "daily_late",
            channel=payload.channel,
            recipient_name=sp.guardian_name or "Parent",
            recipient_phone=sp.guardian_phone or "",
            message_text=msg_body,
            status="sent",
            sent_by_user_id=user.id,
            created_at=now_ts,
        )
        db.add(notif)

    db.commit()

    # Re-fetch all alerts on that day to return complete list
    all_q = (
        select(m.AttendanceRecord, m.Batch, m.StudentProfile, m.Branch)
        .join(m.Batch, m.Batch.id == m.AttendanceRecord.batch_id)
        .join(m.StudentProfile, m.StudentProfile.id == m.AttendanceRecord.student_id)
        .join(m.Branch, m.Branch.id == m.AttendanceRecord.branch_id)
        .where(
            m.AttendanceRecord.on_date == target_date,
            m.AttendanceRecord.status.in_(["absent", "late"]),
        )
    )
    if payload.batch_id:
        all_q = all_q.where(m.AttendanceRecord.batch_id == payload.batch_id)
    elif payload.branch_id:
        all_q = all_q.where(m.AttendanceRecord.branch_id == payload.branch_id)

    all_rows = db.execute(all_q).unique().all()
    alert_list = [_build_attendance_alert(r, b, sp, br) for r, b, sp, br in all_rows]

    return s.BroadcastAttendanceAlertsOut(
        total_alerts=len(alert_list),
        dispatched_count=len(rows),
        channel=payload.channel,
        alerts=alert_list,
    )


def _compute_defaulters(
    db: Session,
    user: m.User,
    branch_id: Optional[int] = None,
    class_level: Optional[str] = None,
    risk_level: Optional[str] = "all",
) -> List[s.AttendanceDefaulterOut]:
    scope = read_branch(user, branch_id)

    # 1. Fetch active students
    s_stmt = (
        select(m.StudentProfile, m.Branch)
        .join(m.Branch, m.Branch.id == m.StudentProfile.branch_id)
        .join(m.User, m.User.id == m.StudentProfile.user_id)
        .where(m.User.is_active.is_(True))
    )
    if scope is not None:
        s_stmt = s_stmt.where(m.StudentProfile.branch_id == scope)
    if class_level:
        s_stmt = s_stmt.where(m.StudentProfile.class_level == class_level)

    students = db.execute(s_stmt).unique().all()
    if not students:
        return []

    s_ids = [sp.id for sp, _ in students]

    # 2. Fetch all attendance records for these students
    att_stmt = (
        select(m.AttendanceRecord)
        .where(m.AttendanceRecord.student_id.in_(s_ids))
        .order_by(m.AttendanceRecord.on_date.desc())
    )
    att_records = db.scalars(att_stmt).all()

    # Group records by student_id
    records_by_student = {}
    for r in att_records:
        records_by_student.setdefault(r.student_id, []).append(r)

    # 3. Fetch latest chronic_defaulter notifications
    notif_stmt = (
        select(m.AttendanceNotification.student_id, m.AttendanceNotification.created_at)
        .where(
            m.AttendanceNotification.student_id.in_(s_ids),
            m.AttendanceNotification.notification_type == "chronic_defaulter",
        )
        .order_by(m.AttendanceNotification.created_at.desc())
    )
    latest_notifs = {}
    for sid, dt in db.execute(notif_stmt).all():
        if sid not in latest_notifs:
            latest_notifs[sid] = dt

    out_list = []
    for sp, br in students:
        recs = records_by_student.get(sp.id, [])
        total = len(recs)
        present = sum(1 for r in recs if r.status == "present")
        late = sum(1 for r in recs if r.status == "late")
        absent = sum(1 for r in recs if r.status == "absent")

        # Calculate streak: consecutive absences starting from the latest date
        streak = 0
        for r in recs:  # ordered on_date desc
            if r.status == "absent":
                streak += 1
            else:
                break

        last_absent = next((r.on_date for r in recs if r.status == "absent"), None)
        last_notif = latest_notifs.get(sp.id)

        item = _build_defaulter_alert(
            sp=sp,
            branch=br,
            total_classes=total,
            present_count=present,
            late_count=late,
            absent_count=absent,
            streak=streak,
            last_absent=last_absent,
            last_notif=last_notif,
        )

        if risk_level == "critical" and item.risk_level != "critical":
            continue
        if risk_level == "warning" and item.risk_level != "warning":
            continue
        if risk_level == "defaulters_only" and not item.is_cbse_defaulter:
            continue

        out_list.append(item)

    # Sort so most critical students appear first
    out_list.sort(key=lambda d: (d.risk_level != "critical", d.attendance_pct, -d.consecutive_absent_streak))
    return out_list


@router.get("/defaulters", response_model=List[s.AttendanceDefaulterOut])
def get_attendance_defaulters(
    branch_id: Optional[int] = Query(None),
    class_level: Optional[str] = Query(None),
    risk_level: Optional[str] = Query("all"),  # "all", "critical", "warning", "defaulters_only"
    user: m.User = Depends(require_roles(*ADMIN_ROLES, FACULTY)),
    db: Session = Depends(get_db),
):
    """Retrieve students with attendance below 75% CBSE threshold or consecutive absent streaks."""
    return _compute_defaulters(db, user, branch_id=branch_id, class_level=class_level, risk_level=risk_level)


@router.get("/defaulters/summary", response_model=s.DefaulterSummaryOut)
def get_defaulter_summary(
    branch_id: Optional[int] = Query(None),
    user: m.User = Depends(require_roles(*ADMIN_ROLES, FACULTY)),
    db: Session = Depends(get_db),
):
    """Aggregate CBSE attendance defaulter stats for dashboard."""
    defaulters = _compute_defaulters(db, user, branch_id=branch_id, risk_level="all")
    tot = len(defaulters)
    def_count = sum(1 for d in defaulters if d.is_cbse_defaulter)
    crit_count = sum(1 for d in defaulters if d.risk_level == "critical")
    warn_count = sum(1 for d in defaulters if d.risk_level == "warning")

    today_start = datetime.now(timezone.utc).replace(hour=0, minute=0, second=0, microsecond=0)
    notif_stmt = select(m.AttendanceNotification).where(
        m.AttendanceNotification.created_at >= today_start
    )
    scope = read_branch(user, branch_id)
    if scope is not None:
        notif_stmt = notif_stmt.where(m.AttendanceNotification.branch_id == scope)
    today_notifs = len(db.scalars(notif_stmt).all())

    return s.DefaulterSummaryOut(
        total_students=tot,
        total_defaulters=def_count,
        critical_risk_count=crit_count,
        warning_risk_count=warn_count,
        notified_today_count=today_notifs,
        cbse_threshold_pct=75.0,
    )


@router.post("/defaulters/{student_id}/notify", response_model=s.AttendanceDefaulterOut)
def notify_defaulter_parent(
    student_id: int,
    payload: s.DispatchAttendanceAlertIn,
    user: m.User = Depends(require_roles(*ADMIN_ROLES)),
    db: Session = Depends(get_db),
):
    """Trigger official CBSE attendance defaulter escalation letter to parent via WhatsApp or SMS."""
    sp = get_or_404(db, m.StudentProfile, student_id)
    ensure_branch(user, sp.branch_id)
    branch = get_or_404(db, m.Branch, sp.branch_id)

    recs = db.scalars(
        select(m.AttendanceRecord)
        .where(m.AttendanceRecord.student_id == sp.id)
        .order_by(m.AttendanceRecord.on_date.desc())
    ).all()

    total = len(recs)
    present = sum(1 for r in recs if r.status == "present")
    late = sum(1 for r in recs if r.status == "late")
    absent = sum(1 for r in recs if r.status == "absent")

    streak = 0
    for r in recs:
        if r.status == "absent":
            streak += 1
        else:
            break

    last_absent = next((r.on_date for r in recs if r.status == "absent"), None)
    now_ts = datetime.now(timezone.utc)

    alert_out = _build_defaulter_alert(
        sp=sp,
        branch=branch,
        total_classes=total,
        present_count=present,
        late_count=late,
        absent_count=absent,
        streak=streak,
        last_absent=last_absent,
        last_notif=now_ts,
    )

    msg_body = alert_out.whatsapp_message if payload.channel == "whatsapp" else alert_out.sms_message
    if payload.custom_note:
        msg_body = f"{msg_body}\nPrincipal Note: {payload.custom_note}"

    notif = m.AttendanceNotification(
        branch_id=branch.id,
        student_id=sp.id,
        batch_id=None,
        record_id=None,
        notification_type="chronic_defaulter",
        channel=payload.channel,
        recipient_name=sp.guardian_name or "Parent",
        recipient_phone=sp.guardian_phone or "",
        message_text=msg_body,
        status="sent",
        sent_by_user_id=user.id,
        created_at=now_ts,
    )
    db.add(notif)
    db.commit()

    return alert_out


@router.get("/notifications/history", response_model=List[s.AttendanceNotificationOut])
def get_attendance_notification_history(
    branch_id: Optional[int] = Query(None),
    channel: Optional[str] = Query(None),
    notification_type: Optional[str] = Query(None),
    student_id: Optional[int] = Query(None),
    limit: int = Query(50, le=200),
    user: m.User = Depends(require_roles(*ADMIN_ROLES)),
    db: Session = Depends(get_db),
):
    """Retrieve audit trail of sent WhatsApp & SMS attendance alerts."""
    scope = read_branch(user, branch_id)
    stmt = (
        select(m.AttendanceNotification)
        .order_by(desc(m.AttendanceNotification.created_at))
        .limit(limit)
    )
    if scope is not None:
        stmt = stmt.where(m.AttendanceNotification.branch_id == scope)
    if channel:
        stmt = stmt.where(m.AttendanceNotification.channel == channel)
    if notification_type:
        stmt = stmt.where(m.AttendanceNotification.notification_type == notification_type)
    if student_id:
        stmt = stmt.where(m.AttendanceNotification.student_id == student_id)

    rows = db.scalars(stmt).all()
    out = []
    for notif in rows:
        sp = notif.student
        s_name = sp.user.full_name if (sp and sp.user) else "Student"
        adm_no = sp.admission_no if sp else ""
        b_name = notif.batch.name if notif.batch else None
        out.append(
            s.AttendanceNotificationOut(
                id=notif.id,
                branch_id=notif.branch_id,
                student_id=notif.student_id,
                student_name=s_name,
                admission_no=adm_no,
                batch_id=notif.batch_id,
                batch_name=b_name,
                notification_type=notif.notification_type,
                channel=notif.channel,
                recipient_name=notif.recipient_name,
                recipient_phone=notif.recipient_phone,
                message_text=notif.message_text,
                status=notif.status,
                created_at=notif.created_at,
            )
        )
    return out

