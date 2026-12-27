from __future__ import annotations

import urllib.parse
from datetime import date, datetime, timezone
from typing import List, Optional

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from .. import models as m
from .. import schemas as s
from ..database import get_db
from ..deps import ADMIN_ROLES, ensure_branch, get_current_user, require_roles, write_branch
from ..security import hash_password
from ..services import get_or_404
from .batches import load_batch

router = APIRouter(prefix="/inquiries", tags=["inquiries"])
COUNSELOR_ROLES = (*ADMIN_ROLES, m.Role.faculty.value)


def _clean_phone(phone: Optional[str]) -> str:
    if not phone:
        return ""
    digits = "".join(ch for ch in phone if ch.isdigit())
    if len(digits) == 10:
        return f"91{digits}"
    return digits


def _followup_to_out(f: m.InquiryFollowup) -> s.InquiryFollowupOut:
    return s.InquiryFollowupOut(
        id=f.id,
        inquiry_id=f.inquiry_id,
        counselor_id=f.counselor_id,
        counselor_name=f.counselor.full_name if f.counselor else "Staff Counselor",
        interaction_type=f.interaction_type,
        notes=f.notes,
        outcome=f.outcome,
        next_followup_date=f.next_followup_date,
        created_at=f.created_at,
    )


def _inquiry_to_out(inq: m.StudentInquiry) -> s.InquiryOut:
    today_d = date.today()
    is_due = False
    is_overdue = False

    if inq.next_followup_date and inq.status not in ("admitted", "lost"):
        if inq.next_followup_date == today_d:
            is_due = True
        elif inq.next_followup_date < today_d:
            is_overdue = True

    return s.InquiryOut(
        id=inq.id,
        branch_id=inq.branch_id,
        branch_name=inq.branch.name if inq.branch else "Study Circle",
        branch_phone=inq.branch.phone if inq.branch else "+91 98250 11001",
        student_name=inq.student_name,
        guardian_name=inq.guardian_name,
        phone=inq.phone,
        email=inq.email,
        current_school=inq.current_school,
        class_level=inq.class_level,
        target_stream=inq.target_stream,
        source=inq.source,
        status=inq.status,
        loss_reason=inq.loss_reason,
        counselor_id=inq.counselor_id,
        counselor_name=inq.counselor.full_name if inq.counselor else None,
        demo_batch_id=inq.demo_batch_id,
        demo_batch_name=inq.demo_batch.name if inq.demo_batch else None,
        demo_date=inq.demo_date,
        next_followup_date=inq.next_followup_date,
        is_followup_due=is_due,
        is_followup_overdue=is_overdue,
        notes=inq.notes,
        converted_student_id=inq.converted_student_id,
        created_at=inq.created_at,
        updated_at=inq.updated_at,
        followups_count=len(inq.followups),
        followups=[_followup_to_out(f) for f in inq.followups],
    )


@router.get("", response_model=List[s.InquiryOut])
def list_inquiries(
    branch_id: Optional[int] = Query(None),
    status_filter: Optional[str] = Query(None, alias="status"),
    class_level: Optional[str] = Query(None),
    counselor_id: Optional[int] = Query(None),
    followup_filter: Optional[str] = Query(None, alias="followup"),  # all, today, overdue, upcoming
    search: Optional[str] = Query(None),
    limit: int = Query(200, le=500),
    user: m.User = Depends(require_roles(*COUNSELOR_ROLES)),
    db: Session = Depends(get_db),
):
    """List prospective student inquiries filtered by branch, stage, and follow-up status."""
    q = select(m.StudentInquiry).order_by(m.StudentInquiry.created_at.desc())

    if user.role in ADMIN_ROLES:
        effective_branch = user.branch_id or branch_id
        if effective_branch:
            q = q.where(m.StudentInquiry.branch_id == effective_branch)
    elif user.role == m.Role.faculty.value:
        q = q.where(m.StudentInquiry.branch_id == user.branch_id)

    if status_filter:
        q = q.where(m.StudentInquiry.status == status_filter)
    if class_level:
        q = q.where(m.StudentInquiry.class_level == class_level)
    if counselor_id:
        q = q.where(m.StudentInquiry.counselor_id == counselor_id)

    today_d = date.today()
    if followup_filter == "today":
        q = q.where(m.StudentInquiry.next_followup_date == today_d, m.StudentInquiry.status.notin_(["admitted", "lost"]))
    elif followup_filter == "overdue":
        q = q.where(m.StudentInquiry.next_followup_date < today_d, m.StudentInquiry.status.notin_(["admitted", "lost"]))
    elif followup_filter == "upcoming":
        q = q.where(m.StudentInquiry.next_followup_date > today_d, m.StudentInquiry.status.notin_(["admitted", "lost"]))

    inquiries = list(db.scalars(q.limit(limit)))

    if search:
        s_low = search.strip().lower()
        inquiries = [
            i for i in inquiries
            if s_low in i.student_name.lower()
            or s_low in i.guardian_name.lower()
            or s_low in i.phone.lower()
            or s_low in (i.current_school or "").lower()
            or s_low in (i.target_stream or "").lower()
        ]

    return [_inquiry_to_out(i) for i in inquiries]


@router.get("/kpis", response_model=s.InquiryKpisOut)
def get_inquiry_kpis(
    branch_id: Optional[int] = Query(None),
    user: m.User = Depends(require_roles(*COUNSELOR_ROLES)),
    db: Session = Depends(get_db),
):
    """Pipeline analytics and follow-up urgency metrics."""
    q = select(m.StudentInquiry)
    if user.role in ADMIN_ROLES:
        effective_branch = user.branch_id or branch_id
        if effective_branch:
            q = q.where(m.StudentInquiry.branch_id == effective_branch)
    else:
        q = q.where(m.StudentInquiry.branch_id == user.branch_id)

    rows = list(db.scalars(q))
    total = len(rows)

    new_leads = sum(1 for r in rows if r.status == "new")
    contacted = sum(1 for r in rows if r.status == "contacted")
    demo_sched = sum(1 for r in rows if r.status == "demo_scheduled")
    demo_att = sum(1 for r in rows if r.status == "demo_attended")
    negotiation = sum(1 for r in rows if r.status == "negotiation")
    admitted = sum(1 for r in rows if r.status == "admitted")
    lost = sum(1 for r in rows if r.status == "lost")

    conversion_rate = round((admitted / total) * 100, 1) if total > 0 else 0.0

    today_d = date.today()
    due_today = sum(1 for r in rows if r.next_followup_date == today_d and r.status not in ("admitted", "lost"))
    overdue = sum(1 for r in rows if r.next_followup_date and r.next_followup_date < today_d and r.status not in ("admitted", "lost"))

    return s.InquiryKpisOut(
        total_inquiries=total,
        new_leads_count=new_leads,
        contacted_count=contacted,
        demo_scheduled_count=demo_sched,
        demo_attended_count=demo_att,
        negotiation_count=negotiation,
        admitted_count=admitted,
        lost_count=lost,
        conversion_rate_pct=conversion_rate,
        followups_due_today=due_today,
        followups_overdue=overdue,
    )


@router.post("", response_model=s.InquiryOut, status_code=status.HTTP_201_CREATED)
def create_inquiry(
    body: s.InquiryIn,
    user: m.User = Depends(require_roles(*COUNSELOR_ROLES)),
    db: Session = Depends(get_db),
):
    """Capture a walk-in counseling or web inquiry lead."""
    bid = write_branch(user, body.branch_id)
    counselor_id = body.counselor_id or user.id

    inq = m.StudentInquiry(
        branch_id=bid,
        student_name=body.student_name.strip(),
        guardian_name=body.guardian_name.strip(),
        phone=body.phone.strip(),
        email=body.email.strip() if body.email else None,
        current_school=body.current_school.strip(),
        class_level=body.class_level.strip(),
        target_stream=body.target_stream.strip(),
        source=body.source.strip(),
        status="new",
        counselor_id=counselor_id,
        next_followup_date=body.next_followup_date,
        notes=body.notes.strip() if body.notes else None,
    )
    db.add(inq)
    db.flush()

    # Log initial walk-in / inquiry creation followup
    first_followup = m.InquiryFollowup(
        inquiry_id=inq.id,
        counselor_id=user.id,
        interaction_type="walk_in_visit" if inq.source == "walk_in" else "phone_call",
        notes=f"Initial inquiry logged. Source: {inq.source.title()}. Notes: {inq.notes or 'No initial remarks'}",
        outcome="Lead Captured",
        next_followup_date=body.next_followup_date,
    )
    db.add(first_followup)
    db.commit()
    db.refresh(inq)

    return _inquiry_to_out(inq)


@router.get("/{inquiry_id}", response_model=s.InquiryOut)
def get_inquiry(
    inquiry_id: int,
    user: m.User = Depends(require_roles(*COUNSELOR_ROLES)),
    db: Session = Depends(get_db),
):
    inq = get_or_404(db, m.StudentInquiry, inquiry_id, "Inquiry")
    ensure_branch(user, inq.branch_id)
    return _inquiry_to_out(inq)


@router.patch("/{inquiry_id}", response_model=s.InquiryOut)
def update_inquiry(
    inquiry_id: int,
    body: s.InquiryPatch,
    user: m.User = Depends(require_roles(*COUNSELOR_ROLES)),
    db: Session = Depends(get_db),
):
    inq = get_or_404(db, m.StudentInquiry, inquiry_id, "Inquiry")
    ensure_branch(user, inq.branch_id)

    data = body.model_dump(exclude_unset=True)
    for field, val in data.items():
        setattr(inq, field, val)

    db.commit()
    db.refresh(inq)
    return _inquiry_to_out(inq)


@router.delete("/{inquiry_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_inquiry(
    inquiry_id: int,
    user: m.User = Depends(require_roles(*ADMIN_ROLES)),
    db: Session = Depends(get_db),
):
    inq = get_or_404(db, m.StudentInquiry, inquiry_id, "Inquiry")
    ensure_branch(user, inq.branch_id)
    db.delete(inq)
    db.commit()
    return None


@router.post("/{inquiry_id}/followups", response_model=s.InquiryOut, status_code=status.HTTP_201_CREATED)
def add_inquiry_followup(
    inquiry_id: int,
    body: s.InquiryFollowupIn,
    user: m.User = Depends(require_roles(*COUNSELOR_ROLES)),
    db: Session = Depends(get_db),
):
    """Log counselor interaction (phone call, WhatsApp message, walk-in meeting)."""
    inq = get_or_404(db, m.StudentInquiry, inquiry_id, "Inquiry")
    ensure_branch(user, inq.branch_id)

    followup = m.InquiryFollowup(
        inquiry_id=inq.id,
        counselor_id=user.id,
        interaction_type=body.interaction_type,
        notes=body.notes.strip(),
        outcome=body.outcome.strip(),
        next_followup_date=body.next_followup_date,
    )
    db.add(followup)

    if body.next_followup_date:
        inq.next_followup_date = body.next_followup_date

    if body.update_status:
        inq.status = body.update_status
    elif inq.status == "new":
        inq.status = "contacted"

    db.commit()
    db.refresh(inq)
    return _inquiry_to_out(inq)


@router.post("/{inquiry_id}/schedule-demo", response_model=s.InquiryDemoInviteOut)
def schedule_demo_lecture(
    inquiry_id: int,
    body: s.InquiryScheduleDemoIn,
    user: m.User = Depends(require_roles(*COUNSELOR_ROLES)),
    db: Session = Depends(get_db),
):
    """Schedule trial demo class and generate personalized WhatsApp invitation."""
    inq = get_or_404(db, m.StudentInquiry, inquiry_id, "Inquiry")
    ensure_branch(user, inq.branch_id)
    batch = load_batch(db, user, body.demo_batch_id)
    branch = inq.branch

    inq.demo_batch_id = batch.id
    inq.demo_date = body.demo_date
    inq.status = "demo_scheduled"
    inq.next_followup_date = body.demo_date

    # Add follow-up entry
    f = m.InquiryFollowup(
        inquiry_id=inq.id,
        counselor_id=user.id,
        interaction_type="phone_call",
        notes=f"Demo lecture scheduled for {batch.name} on {body.demo_date}. Notes: {body.notes or 'None'}",
        outcome="Demo Scheduled",
        next_followup_date=body.demo_date,
    )
    db.add(f)
    db.commit()

    demo_date_str = body.demo_date.strftime("%A, %d %B %Y")
    clean_p = _clean_phone(inq.phone)
    msg = (
        f"🌟 *STUDY CIRCLE SURAT • DEMO CLASS INVITATION*\n\n"
        f"Dear {inq.guardian_name},\n\n"
        f"We are delighted to invite *{inq.student_name}* for an exclusive CBSE Demo Lecture at Study Circle ({branch.name} Campus).\n\n"
        f"📋 *Demo Class Details*:\n"
        f"• Batch: *{batch.name}* (Class {batch.class_level}th • {batch.subject})\n"
        f"• Date: *{demo_date_str}*\n"
        f"• Timing: *{batch.schedule}*\n"
        f"• Faculty: *{batch.faculty.user.full_name if batch.faculty else 'Senior CBSE Expert'}*\n"
        f"• Campus: *Study Circle, {branch.address}*\n\n"
        f"Please arrive 10 minutes prior to class with notebook and stationery. For directions, reach our counseling desk at {branch.phone}.\n\n"
        f"Warm regards,\n"
        f"Admissions Office • Study Circle Surat"
    )
    wa_url = (
        f"https://api.whatsapp.com/send?phone={clean_p}&text={urllib.parse.quote(msg)}"
        if clean_p
        else f"https://api.whatsapp.com/send?text={urllib.parse.quote(msg)}"
    )

    return s.InquiryDemoInviteOut(
        inquiry_id=inq.id,
        student_name=inq.student_name,
        guardian_phone=inq.phone,
        demo_date=body.demo_date,
        demo_batch_name=batch.name,
        branch_name=branch.name,
        branch_address=branch.address,
        whatsapp_message=msg,
        whatsapp_url=wa_url,
    )


@router.post("/{inquiry_id}/convert-admission", response_model=s.InquiryAdmissionConfirmationOut, status_code=status.HTTP_201_CREATED)
def convert_inquiry_to_admission(
    inquiry_id: int,
    body: s.InquiryConvertAdmissionIn,
    user: m.User = Depends(require_roles(*ADMIN_ROLES)),
    db: Session = Depends(get_db),
):
    """1-Click Conversion: Converts prospective lead into officially enrolled Student with User Account and Fee Ledger."""
    inq = get_or_404(db, m.StudentInquiry, inquiry_id, "Inquiry")
    ensure_branch(user, inq.branch_id)
    batch = load_batch(db, user, body.batch_id)
    branch = inq.branch

    # 1. Generate unique email/login identifier for the student
    clean_digits = "".join(ch for ch in inq.phone if ch.isdigit())
    base_user = inq.student_name.lower().replace(" ", ".")[:10]
    candidate_email = inq.email or f"{base_user}.{clean_digits[-4:]}@student.studycircle.in"

    existing_user = db.scalar(select(m.User).where(m.User.email == candidate_email))
    if existing_user:
        student_user = existing_user
    else:
        student_user = m.User(
            email=candidate_email,
            password_hash=hash_password("StudyCircle@2026"),
            full_name=inq.student_name,
            role=m.Role.student.value,
            branch_id=inq.branch_id,
            is_active=True,
        )
        db.add(student_user)
        db.flush()

    # 2. Generate or assign admission number
    year = date.today().year % 100
    adm_no = body.admission_no or f"SC-{branch.code}-{year}-{student_user.id:04d}"

    parent_user = None
    if body.guardian_email:
        p_email = body.guardian_email.lower()
        parent_user = db.scalar(select(m.User).where(func.lower(m.User.email) == p_email))
        if not parent_user:
            parent_pw = body.parent_password or "Welcome@123"
            parent_user = m.User(
                email=p_email,
                password_hash=hash_password(parent_pw),
                full_name=inq.guardian_name or f"Parent of {inq.student_name}",
                phone=inq.phone or "",
                role=m.Role.parent.value,
                branch_id=inq.branch_id,
                is_active=True,
            )
            db.add(parent_user)
            db.flush()

    sp = db.scalar(select(m.StudentProfile).where(m.StudentProfile.user_id == student_user.id))
    if not sp:
        sp = m.StudentProfile(
            user_id=student_user.id,
            parent_user_id=parent_user.id if parent_user else None,
            branch_id=inq.branch_id,
            admission_no=adm_no,
            class_level=inq.class_level,
            guardian_name=inq.guardian_name,
            guardian_phone=inq.phone,
            guardian_email=body.guardian_email.lower() if body.guardian_email else None,
        )
        db.add(sp)
        db.flush()
    elif parent_user and not sp.parent_user_id:
        sp.parent_user_id = parent_user.id
        sp.guardian_email = body.guardian_email.lower()
        db.flush()

    # 3. Enroll student in target batch
    existing_enr = db.scalar(
        select(m.Enrollment).where(m.Enrollment.batch_id == batch.id, m.Enrollment.student_id == sp.id)
    )
    if not existing_enr:
        enr = m.Enrollment(
            branch_id=inq.branch_id,
            batch_id=batch.id,
            student_id=sp.id,
            enrolled_on=date.today(),
        )
        db.add(enr)

    # 4. Create initial admission fee invoice if specified
    if body.admission_fee and body.admission_fee > 0:
        inv = m.FeeInvoice(
            branch_id=inq.branch_id,
            student_id=sp.id,
            batch_id=batch.id,
            title=f"Admission & First Term Tuition Fee - {batch.name}",
            amount=body.admission_fee,
            due_date=date.today(),
        )
        db.add(inv)
        db.flush()

        if body.initial_payment and body.initial_payment > 0:
            pay = m.FeePayment(
                branch_id=inq.branch_id,
                invoice_id=inv.id,
                amount=body.initial_payment,
                method=body.payment_method or "upi",
                reference=f"Adm Conversion Pay - {inq.student_name}",
                received_by=user.id,
            )
            db.add(pay)

    # 5. Update inquiry status to admitted and link converted student
    inq.status = "admitted"
    inq.converted_student_id = sp.id
    inq.next_followup_date = None

    # Log conversion in follow-up timeline
    conv_f = m.InquiryFollowup(
        inquiry_id=inq.id,
        counselor_id=user.id,
        interaction_type="walk_in_visit",
        notes=f"Converted to Admission! Enrolled in batch {batch.name} with Admission No: {adm_no}.",
        outcome="Enrolled / Admitted",
    )
    db.add(conv_f)

    db.commit()

    # 6. Build WhatsApp Welcome & Confirmation message
    clean_p = _clean_phone(inq.phone)
    msg = (
        f"🎉 *OFFICIAL ADMISSION CONFIRMATION • STUDY CIRCLE SURAT*\n\n"
        f"Dear {inq.guardian_name},\n\n"
        f"Congratulations! We are delighted to formally welcome *{inq.student_name}* to the Study Circle family ({branch.name} Campus).\n\n"
        f"📋 *Admission Summary*:\n"
        f"• Admission No: *{adm_no}*\n"
        f"• Allocated Batch: *{batch.name}* (Class {batch.class_level}th • {batch.subject})\n"
        f"• Lecture Schedule: *{batch.schedule}*\n"
        f"• Campus: *Study Circle, {branch.address}*\n\n"
        f"📱 *Student Portal Access*:\n"
        f"• Portal URL: http://localhost:5173/login\n"
        f"• Login Email: *{student_user.email}*\n"
        f"• Default Password: *StudyCircle@2026*\n\n"
        f"For any curriculum or books inquiries, contact our campus desk at {branch.phone}.\n\n"
        f"Wishing {inq.student_name} academic excellence in CBSE examinations!\n\n"
        f"Warm regards,\n"
        f"Study Circle Surat Directorate"
    )
    wa_url = (
        f"https://api.whatsapp.com/send?phone={clean_p}&text={urllib.parse.quote(msg)}"
        if clean_p
        else f"https://api.whatsapp.com/send?text={urllib.parse.quote(msg)}"
    )

    return s.InquiryAdmissionConfirmationOut(
        inquiry_id=inq.id,
        student_id=sp.id,
        admission_no=adm_no,
        student_name=inq.student_name,
        batch_name=batch.name,
        branch_name=branch.name,
        guardian_phone=inq.phone,
        whatsapp_welcome_message=msg,
        whatsapp_url=wa_url,
    )
