from __future__ import annotations
from datetime import date, datetime, timedelta, timezone
from typing import List, Optional
import urllib.parse

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from .. import models as m
from .. import schemas as s
from ..database import get_db
from ..deps import ADMIN_ROLES, ensure_branch, get_current_user, read_branch, require_roles
from ..services import get_or_404, invoice_out, student_profile_for
from .batches import load_batch

router = APIRouter(prefix="/fees", tags=["fees"])
STUDENT = m.Role.student.value
PARENT = m.Role.parent.value


@router.post("/invoices", response_model=s.InvoiceOut, status_code=201)
def create_invoice(body: s.InvoiceIn, user: m.User = Depends(require_roles(*ADMIN_ROLES)), db: Session = Depends(get_db)):
    sp = get_or_404(db, m.StudentProfile, body.student_id, "Student")
    ensure_branch(user, sp.branch_id)
    if body.batch_id is not None:
        b = load_batch(db, user, body.batch_id)
        if b.branch_id != sp.branch_id:
            raise HTTPException(status.HTTP_400_BAD_REQUEST, "Batch belongs to a different branch")
    inv = m.FeeInvoice(
        branch_id=sp.branch_id,
        student_id=sp.id,
        batch_id=body.batch_id,
        title=body.title,
        amount=body.amount,
        due_date=body.due_date,
        installment_no=body.installment_no,
        total_installments=body.total_installments,
        plan_name=body.plan_name,
        is_pdc_backed=body.is_pdc_backed or False,
    )
    db.add(inv)
    db.commit()
    return invoice_out(inv, sp.user.full_name, sp=sp)


@router.post("/invoices/bulk")
def bulk_invoices(body: s.BulkInvoiceIn, user: m.User = Depends(require_roles(*ADMIN_ROLES)), db: Session = Depends(get_db)):
    """Bill every enrolled student of a batch once per title (re-running skips already-billed students)."""
    batch = load_batch(db, user, body.batch_id)
    amount = body.amount if body.amount is not None else batch.fee_amount
    if amount <= 0:
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "Provide an amount or set a fee on the batch")
    student_ids = list(db.scalars(select(m.Enrollment.student_id).where(m.Enrollment.batch_id == batch.id)))
    already = set(db.scalars(select(m.FeeInvoice.student_id).where(m.FeeInvoice.batch_id == batch.id, m.FeeInvoice.title == body.title)))
    created = 0
    for sid in student_ids:
        if sid in already:
            continue
        db.add(m.FeeInvoice(branch_id=batch.branch_id, student_id=sid, batch_id=batch.id, title=body.title, amount=amount, due_date=body.due_date))
        created += 1
    db.commit()
    return {"created": created, "skipped": len(student_ids) - created, "amount": amount}


@router.get("/invoices", response_model=List[s.InvoiceOut])
def list_invoices(
    branch_id: Optional[int] = None,
    student_id: Optional[int] = None,
    batch_id: Optional[int] = None,
    status_filter: Optional[str] = Query(None, alias="status", pattern="^(paid|partial|pending|overdue|unpaid)$"),
    limit: int = Query(100, ge=1, le=500),
    offset: int = Query(0, ge=0),
    user: m.User = Depends(require_roles(*ADMIN_ROLES)),
    db: Session = Depends(get_db),
):
    stmt = (
        select(m.FeeInvoice, m.StudentProfile, m.Branch, m.Batch)
        .join(m.StudentProfile, m.StudentProfile.id == m.FeeInvoice.student_id)
        .join(m.Branch, m.Branch.id == m.FeeInvoice.branch_id)
        .outerjoin(m.Batch, m.Batch.id == m.FeeInvoice.batch_id)
    )
    scope = read_branch(user, branch_id)
    if scope is not None:
        stmt = stmt.where(m.FeeInvoice.branch_id == scope)
    if student_id:
        stmt = stmt.where(m.FeeInvoice.student_id == student_id)
    if batch_id:
        stmt = stmt.where(m.FeeInvoice.batch_id == batch_id)
    stmt = stmt.order_by(m.FeeInvoice.due_date.desc(), m.FeeInvoice.id.desc())
    rows = db.execute(stmt).unique().all()
    out = [
        invoice_out(
            inv,
            sp=sp,
            batch_name=b.name if b else None,
            branch_name=br.name,
            branch_phone=br.phone,
        )
        for inv, sp, br, b in rows
    ]
    if status_filter == "unpaid":
        out = [i for i in out if i.status != "paid"]
    elif status_filter:
        out = [i for i in out if i.status == status_filter]
    return out[offset: offset + limit]


@router.get("/invoices/{invoice_id}", response_model=s.InvoiceOut)
def get_invoice(invoice_id: int, user: m.User = Depends(require_roles(*ADMIN_ROLES)), db: Session = Depends(get_db)):
    inv = get_or_404(db, m.FeeInvoice, invoice_id, "Invoice")
    ensure_branch(user, inv.branch_id)
    sp = db.get(m.StudentProfile, inv.student_id)
    br = db.get(m.Branch, inv.branch_id)
    b = db.get(m.Batch, inv.batch_id) if inv.batch_id else None
    return invoice_out(
        inv,
        sp=sp,
        batch_name=b.name if b else None,
        branch_name=br.name if br else None,
        branch_phone=br.phone if br else None,
    )


@router.post("/payments", response_model=s.InvoiceOut, status_code=201)
def record_payment(body: s.PaymentIn, user: m.User = Depends(require_roles(*ADMIN_ROLES)), db: Session = Depends(get_db)):
    stmt = select(m.FeeInvoice).where(m.FeeInvoice.id == body.invoice_id)
    if db.bind and db.bind.dialect.name == "postgresql":
        stmt = stmt.with_for_update()
    inv = db.scalar(stmt)
    if not inv:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Invoice not found")
    ensure_branch(user, inv.branch_id)

    # Calculate current paid atomically
    already_paid = db.scalar(
        select(func.coalesce(func.sum(m.FeePayment.amount), 0)).where(m.FeePayment.invoice_id == inv.id)
    ) or 0
    balance = inv.amount - already_paid
    if body.amount > balance:
        raise HTTPException(status.HTTP_400_BAD_REQUEST, f"Payment exceeds outstanding balance of {balance}")

    pay = m.FeePayment(
        branch_id=inv.branch_id,
        invoice_id=inv.id,
        amount=body.amount,
        method=body.method,
        reference=body.reference,
        paid_on=body.paid_on or date.today(),
        received_by=user.id,
        note=body.note,
    )
    db.add(pay)
    db.commit()
    db.refresh(inv)
    sp = db.get(m.StudentProfile, inv.student_id)
    br = db.get(m.Branch, inv.branch_id)
    b = db.get(m.Batch, inv.batch_id) if inv.batch_id else None
    return invoice_out(
        inv,
        sp=sp,
        batch_name=b.name if b else None,
        branch_name=br.name if br else None,
        branch_phone=br.phone if br else None,
    )


@router.get("/payments/{payment_id}/receipt", response_model=s.FeeReceiptOut)
def get_payment_receipt(payment_id: int, user: m.User = Depends(get_current_user), db: Session = Depends(get_db)):
    pay = get_or_404(db, m.FeePayment, payment_id, "Payment")
    inv = get_or_404(db, m.FeeInvoice, pay.invoice_id, "Invoice")
    sp = get_or_404(db, m.StudentProfile, inv.student_id, "Student")
    branch = get_or_404(db, m.Branch, inv.branch_id, "Branch")
    cashier = db.get(m.User, pay.received_by)
    batch = db.get(m.Batch, inv.batch_id) if inv.batch_id else None

    # Access control
    if user.role in (m.Role.student.value, m.Role.parent.value):
        my_sp = student_profile_for(db, user)
        if not my_sp or my_sp.id != sp.id:
            raise HTTPException(status.HTTP_404_NOT_FOUND, "Receipt not found")
    elif user.role in ADMIN_ROLES:
        ensure_branch(user, inv.branch_id)
    else:
        raise HTTPException(status.HTTP_403_FORBIDDEN, "Not authorized to view fee receipts")

    total_paid_overall = sum(p.amount for p in inv.payments)
    remaining_balance = max(inv.amount - total_paid_overall, 0)
    receipt_no = f"SC-{branch.code}-{pay.id:05d}"

    return s.FeeReceiptOut(
        receipt_no=receipt_no,
        payment_id=pay.id,
        invoice_id=inv.id,
        paid_on=pay.paid_on,
        amount=pay.amount,
        method=pay.method,
        reference=pay.reference or "—",
        note=pay.note or "",
        received_by_name=cashier.full_name if cashier else "Study Circle Desk",
        branch_name=branch.name,
        branch_code=branch.code,
        branch_address=branch.address or "Surat, Gujarat",
        branch_phone=branch.phone or "+91 98250 11001",
        student_id=sp.id,
        student_name=sp.user.full_name if sp.user else "Student",
        admission_no=sp.admission_no,
        class_level=sp.class_level,
        guardian_name=sp.guardian_name,
        guardian_phone=sp.guardian_phone,
        invoice_title=inv.title,
        invoice_amount=inv.amount,
        total_paid=total_paid_overall,
        remaining_balance=remaining_balance,
        batch_name=batch.name if batch else None,
    )


@router.get("/me", response_model=List[s.InvoiceOut])
def my_invoices(user: m.User = Depends(require_roles(STUDENT, PARENT)), db: Session = Depends(get_db)):
    sp = student_profile_for(db, user)
    if not sp:
        return []
    br = db.get(m.Branch, sp.branch_id)
    rows = db.scalars(select(m.FeeInvoice).where(m.FeeInvoice.student_id == sp.id).order_by(m.FeeInvoice.due_date.desc()))
    return [
        invoice_out(
            i,
            sp=sp,
            branch_name=br.name if br else None,
            branch_phone=br.phone if br else None,
        )
        for i in rows
    ]


# ---- Fee Installment Due Date WhatsApp & SMS Alerts ---------------------
def _clean_phone(phone: Optional[str]) -> str:
    if not phone:
        return ""
    digits = "".join(ch for ch in str(phone) if ch.isdigit())
    if len(digits) == 10:
        return f"91{digits}"
    return digits


def _build_fee_reminder(
    inv: m.FeeInvoice,
    sp: m.StudentProfile,
    branch: m.Branch,
    batch: Optional[m.Batch] = None,
) -> s.FeeReminderOut:
    g_name = sp.guardian_name or "Parent"
    s_name = sp.user.full_name if sp.user else "Student"
    adm_no = sp.admission_no or ""
    b_name = branch.name or "Study Circle"
    b_phone = branch.phone or "+91 98250 11001"
    clean_p = _clean_phone(sp.guardian_phone)

    paid = sum(p.amount for p in inv.payments)
    balance = max(inv.amount - paid, 0)
    today = date.today()
    days_left = (inv.due_date - today).days

    if paid >= inv.amount:
        inv_status = "paid"
    elif days_left < 0:
        inv_status = "overdue"
    elif paid > 0:
        inv_status = "partial"
    else:
        inv_status = "pending"

    if inv_status == "overdue":
        rem_type = "overdue"
    elif days_left == 0:
        rem_type = "due_today"
    else:
        rem_type = "upcoming"

    due_date_str = inv.due_date.strftime("%d %b %Y")
    batch_str = f" ({batch.name})" if batch else ""

    if rem_type == "overdue":
        wa_msg = (
            f"🚨 *OVERDUE FEE INSTALLMENT NOTICE*\n\n"
            f"Dear {g_name},\n\n"
            f"Greetings from *Study Circle ({b_name})*.\n"
            f"This is an urgent reminder that the tuition fee installment for your ward *{s_name}* (Class {sp.class_level}th • Adm: *{adm_no}*) is currently *OVERDUE*.\n\n"
            f"📋 *Installment Details*:\n"
            f"• Invoice / Item: *{inv.title}*{batch_str}\n"
            f"• Due Date: *{due_date_str}* ({abs(days_left)} days overdue)\n"
            f"• Total Amount: *₹{inv.amount:,}*\n"
            f"• Paid So Far: *₹{paid:,}*\n"
            f"• Outstanding Balance: *₹{balance:,}*\n\n"
            f"Kindly clear the pending balance to avoid interruption of academic test series, LMS access, and coaching materials.\n\n"
            f"Payment options (UPI / Cash / Cheque / Bank Transfer) are available at our branch desk: {b_phone} ({branch.address or 'Surat'}).\n\n"
            f"Warm regards,\n"
            f"Accounts Department • Study Circle"
        )
        sms_msg = (
            f"Study Circle Alert: Fee installment of Rs {balance:,} for ward {s_name} (Adm: {adm_no}) "
            f"is OVERDUE since {due_date_str}. Please clear at campus desk {b_phone}."
        )
    elif rem_type == "due_today":
        wa_msg = (
            f"📅 *FEE INSTALLMENT DUE TODAY*\n\n"
            f"Dear {g_name},\n\n"
            f"Greetings from *Study Circle ({b_name})*.\n"
            f"This is a gentle reminder that the tuition fee installment for *{s_name}* (Class {sp.class_level}th • Adm: *{adm_no}*) is due *TODAY* (*{due_date_str}*).\n\n"
            f"• Item: *{inv.title}*{batch_str}\n"
            f"• Outstanding Amount: *₹{balance:,}* (Total: ₹{inv.amount:,})\n\n"
            f"For online payments or queries, contact our branch desk at {b_phone}.\n\n"
            f"Regards,\n"
            f"Study Circle Accounts Office"
        )
        sms_msg = (
            f"Study Circle: Fee installment of Rs {balance:,} for ward {s_name} is due TODAY ({due_date_str}). "
            f"Kindly clear dues. Desk: {b_phone}."
        )
    else:
        wa_msg = (
            f"🔔 *UPCOMING FEE INSTALLMENT REMINDER*\n\n"
            f"Dear {g_name},\n\n"
            f"Greetings from *Study Circle ({b_name})*.\n"
            f"This is an advance notice that the upcoming fee installment for *{s_name}* (Class {sp.class_level}th • Adm: *{adm_no}*) is scheduled for *{due_date_str}* (in {days_left} days).\n\n"
            f"• Item: *{inv.title}*{batch_str}\n"
            f"• Payable Amount: *₹{balance:,}*\n\n"
            f"You may pay via UPI / Netbanking or visit our branch counter ({b_phone}).\n\n"
            f"Thank you,\n"
            f"Study Circle Academic Accounts"
        )
        sms_msg = (
            f"Study Circle: Upcoming fee installment of Rs {balance:,} for ward {s_name} is due on {due_date_str}. "
            f"Contact {b_phone} for assistance."
        )

    wa_url = (
        f"https://api.whatsapp.com/send?phone={clean_p}&text={urllib.parse.quote(wa_msg)}"
        if clean_p
        else f"https://api.whatsapp.com/send?text={urllib.parse.quote(wa_msg)}"
    )
    sms_url = f"sms:{clean_p}?body={urllib.parse.quote(sms_msg)}" if clean_p else f"sms:?body={urllib.parse.quote(sms_msg)}"

    return s.FeeReminderOut(
        invoice_id=inv.id,
        student_id=sp.id,
        student_name=s_name,
        admission_no=adm_no,
        class_level=sp.class_level,
        branch_id=branch.id,
        branch_name=b_name,
        branch_phone=b_phone,
        guardian_name=g_name,
        guardian_phone=sp.guardian_phone or "",
        invoice_title=inv.title,
        batch_name=batch.name if batch else None,
        total_amount=inv.amount,
        paid_amount=paid,
        balance_amount=balance,
        due_date=inv.due_date,
        days_until_due=days_left,
        status=inv_status,
        reminder_type=rem_type,
        whatsapp_message=wa_msg,
        whatsapp_url=wa_url,
        sms_message=sms_msg,
        sms_url=sms_url,
        reminder_sent_at=inv.reminder_sent_at,
    )


def _compute_fee_reminders(
    db: Session,
    user: m.User,
    branch_id: Optional[int] = None,
    batch_id: Optional[int] = None,
    filter_type: Optional[str] = "all_unpaid",
    student_id: Optional[int] = None,
) -> List[s.FeeReminderOut]:
    stmt = (
        select(m.FeeInvoice, m.StudentProfile, m.Branch, m.Batch)
        .join(m.StudentProfile, m.StudentProfile.id == m.FeeInvoice.student_id)
        .join(m.Branch, m.Branch.id == m.FeeInvoice.branch_id)
        .outerjoin(m.Batch, m.Batch.id == m.FeeInvoice.batch_id)
    )
    scope = read_branch(user, branch_id)
    if scope is not None:
        stmt = stmt.where(m.FeeInvoice.branch_id == scope)
    if student_id:
        stmt = stmt.where(m.FeeInvoice.student_id == student_id)
    if batch_id:
        stmt = stmt.where(m.FeeInvoice.batch_id == batch_id)

    stmt = stmt.order_by(m.FeeInvoice.due_date.asc(), m.FeeInvoice.id.desc())
    rows = db.execute(stmt).unique().all()

    today = date.today()
    out = []
    for inv, sp, br, b in rows:
        paid = sum(p.amount for p in inv.payments)
        balance = max(inv.amount - paid, 0)
        if balance <= 0:
            continue  # fully paid, no reminder needed

        days_left = (inv.due_date - today).days

        if filter_type == "overdue" and days_left >= 0:
            continue
        if filter_type == "upcoming_7d" and (days_left < 0 or days_left > 7):
            continue

        out.append(_build_fee_reminder(inv, sp, br, b))

    # Sort: overdue first (most days overdue), then due today, then upcoming
    out.sort(key=lambda r: (r.days_until_due >= 0, r.days_until_due))
    return out


@router.get("/reminders", response_model=List[s.FeeReminderOut])
def list_fee_reminders(
    branch_id: Optional[int] = Query(None),
    batch_id: Optional[int] = Query(None),
    filter_type: Optional[str] = Query("all_unpaid"),  # "all_unpaid", "overdue", "upcoming_7d"
    student_id: Optional[int] = Query(None),
    user: m.User = Depends(require_roles(*ADMIN_ROLES)),
    db: Session = Depends(get_db),
):
    """Retrieve WhatsApp & SMS fee installment due date reminders for unpaid / overdue invoices."""
    return _compute_fee_reminders(
        db, user, branch_id=branch_id, batch_id=batch_id, filter_type=filter_type, student_id=student_id
    )


@router.get("/reminders/summary", response_model=s.FeeRemindersSummaryOut)
def get_fee_reminders_summary(
    branch_id: Optional[int] = Query(None),
    user: m.User = Depends(require_roles(*ADMIN_ROLES)),
    db: Session = Depends(get_db),
):
    """Aggregate fee installment reminder statistics across unpaid and overdue invoices."""
    all_unpaid = _compute_fee_reminders(db, user, branch_id=branch_id, filter_type="all_unpaid")
    tot_unpaid = len(all_unpaid)
    tot_overdue = sum(1 for r in all_unpaid if r.days_until_due < 0)
    tot_upcoming = sum(1 for r in all_unpaid if 0 <= r.days_until_due <= 7)
    tot_bal = sum(r.balance_amount for r in all_unpaid)

    today_start = datetime.now(timezone.utc).replace(hour=0, minute=0, second=0, microsecond=0)
    q = select(m.FeeInvoice).where(m.FeeInvoice.reminder_sent_at >= today_start)
    scope = read_branch(user, branch_id)
    if scope is not None:
        q = q.where(m.FeeInvoice.branch_id == scope)
    sent_today = len(db.scalars(q).all())

    return s.FeeRemindersSummaryOut(
        total_unpaid_invoices=tot_unpaid,
        total_overdue_invoices=tot_overdue,
        total_upcoming_invoices=tot_upcoming,
        total_outstanding_amount=tot_bal,
        reminders_sent_today=sent_today,
    )


@router.post("/invoices/{invoice_id}/send-reminder", response_model=s.FeeReminderOut)
def send_single_fee_reminder(
    invoice_id: int,
    channel: str = Query("whatsapp"),
    user: m.User = Depends(require_roles(*ADMIN_ROLES)),
    db: Session = Depends(get_db),
):
    """Mark an individual fee invoice installment reminder as dispatched."""
    inv = get_or_404(db, m.FeeInvoice, invoice_id, "Invoice")
    ensure_branch(user, inv.branch_id)
    sp = get_or_404(db, m.StudentProfile, inv.student_id, "Student")
    branch = get_or_404(db, m.Branch, inv.branch_id, "Branch")
    batch = db.get(m.Batch, inv.batch_id) if inv.batch_id else None

    inv.reminder_sent_at = datetime.now(timezone.utc)
    db.commit()
    db.refresh(inv)

    return _build_fee_reminder(inv, sp, branch, batch)


@router.post("/reminders/broadcast", response_model=s.BroadcastFeeRemindersOut)
def broadcast_fee_reminders(
    payload: s.BroadcastFeeRemindersIn,
    user: m.User = Depends(require_roles(*ADMIN_ROLES)),
    db: Session = Depends(get_db),
):
    """Batch dispatch / record fee installment reminders for overdue or upcoming invoices."""
    reminders = _compute_fee_reminders(
        db,
        user,
        branch_id=payload.branch_id,
        batch_id=payload.batch_id,
        filter_type=payload.filter_type,
    )

    now_ts = datetime.now(timezone.utc)
    dispatched_count = 0

    target_inv_ids = [r.invoice_id for r in reminders if payload.force_all or r.reminder_sent_at is None]
    if target_inv_ids:
        invoices = db.scalars(select(m.FeeInvoice).where(m.FeeInvoice.id.in_(target_inv_ids))).all()
        for inv in invoices:
            inv.reminder_sent_at = now_ts
            dispatched_count += 1
        db.commit()

    # Re-fetch updated reminders
    updated_reminders = _compute_fee_reminders(
        db,
        user,
        branch_id=payload.branch_id,
        batch_id=payload.batch_id,
        filter_type=payload.filter_type,
    )

    return s.BroadcastFeeRemindersOut(
        total_target_invoices=len(reminders),
        reminders_dispatched=dispatched_count,
        channel=payload.channel,
        reminders=updated_reminders,
    )


@router.get("/students/{student_id}/balance-summary", response_model=s.StudentBalanceSummaryOut)
def get_student_balance_summary(
    student_id: int,
    user: m.User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Retrieve full consolidated fee balance statement and formatted WhatsApp message for a student."""
    sp = get_or_404(db, m.StudentProfile, student_id, "Student")
    branch = get_or_404(db, m.Branch, sp.branch_id, "Branch")
    if user.role in (m.Role.student.value, m.Role.parent.value):
        my_sp = student_profile_for(db, user)
        if not my_sp or my_sp.id != sp.id:
            raise HTTPException(403, "Cannot view balance statement of another student")
    elif user.role in ADMIN_ROLES:
        ensure_branch(user, sp.branch_id)

    invs = db.scalars(select(m.FeeInvoice).where(m.FeeInvoice.student_id == sp.id)).all()
    total_billed = sum(i.amount for i in invs)
    total_paid = sum(sum(p.amount for p in i.payments) for i in invs)
    total_bal = max(total_billed - total_paid, 0)
    unpaid_count = sum(1 for i in invs if sum(p.amount for p in i.payments) < i.amount)
    g_name = sp.guardian_name or "Parent"
    s_name = sp.user.full_name if sp.user else "Student"
    clean_p = _clean_phone(sp.guardian_phone)

    msg = (
        f"📊 *STUDY CIRCLE FEE ACCOUNT STATEMENT*\n\n"
        f"Dear {g_name},\n\n"
        f"Consolidated fee account summary for *{s_name}* (Class {sp.class_level}th • Adm: *{sp.admission_no}*):\n\n"
        f"• Total Billed: *₹{total_billed:,}*\n"
        f"• Total Paid: *₹{total_paid:,}*\n"
        f"• Current Outstanding Balance: *₹{total_bal:,}*\n"
        f"• Unpaid / Partial Installments: *{unpaid_count}*\n\n"
        f"Branch Desk: {branch.phone} ({branch.name} Campus)\n\n"
        f"Regards,\n"
        f"Study Circle Accounts Office"
    )
    wa_url = (
        f"https://api.whatsapp.com/send?phone={clean_p}&text={urllib.parse.quote(msg)}"
        if clean_p
        else f"https://api.whatsapp.com/send?text={urllib.parse.quote(msg)}"
    )

    return s.StudentBalanceSummaryOut(
        student_id=sp.id,
        student_name=s_name,
        admission_no=sp.admission_no,
        class_level=sp.class_level,
        guardian_name=g_name,
        guardian_phone=sp.guardian_phone or "",
        branch_name=branch.name,
        branch_phone=branch.phone or "+91 98250 11001",
        total_billed=total_billed,
        total_paid=total_paid,
        total_balance=total_bal,
        invoices_count=len(invs),
        unpaid_invoices_count=unpaid_count,
        whatsapp_message=msg,
        whatsapp_url=wa_url,
    )


@router.get("/payments/{payment_id}/whatsapp-receipt", response_model=s.WhatsAppReceiptOut)
def get_whatsapp_fee_receipt(
    payment_id: int,
    user: m.User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Retrieve pre-formatted digital WhatsApp fee receipt for an individual payment."""
    pay = get_or_404(db, m.FeePayment, payment_id, "Payment")
    inv = get_or_404(db, m.FeeInvoice, pay.invoice_id, "Invoice")
    sp = get_or_404(db, m.StudentProfile, inv.student_id, "Student")
    branch = get_or_404(db, m.Branch, inv.branch_id, "Branch")

    if user.role in (m.Role.student.value, m.Role.parent.value):
        my_sp = student_profile_for(db, user)
        if not my_sp or my_sp.id != sp.id:
            raise HTTPException(403, "Cannot view receipt of another student")
    elif user.role in ADMIN_ROLES:
        ensure_branch(user, inv.branch_id)

    clean_p = _clean_phone(sp.guardian_phone)
    receipt_no = f"SC-{branch.code}-{pay.id:05d}"
    paid_date_str = pay.paid_on.strftime("%d %b %Y")
    total_paid_overall = sum(p.amount for p in inv.payments)
    balance = max(inv.amount - total_paid_overall, 0)
    g_name = sp.guardian_name or "Parent"
    s_name = sp.user.full_name if sp.user else "Student"

    msg = (
        f"🧾 *OFFICIAL FEE PAYMENT RECEIPT*\n\n"
        f"Dear {g_name},\n\n"
        f"Thank you for your payment to *Study Circle ({branch.name})*.\n\n"
        f"📋 *Receipt Details*:\n"
        f"• Receipt No: *{receipt_no}*\n"
        f"• Student: *{s_name}* (Adm: *{sp.admission_no}*)\n"
        f"• For: *{inv.title}*\n"
        f"• Payment Date: *{paid_date_str}*\n"
        f"• Amount Received: *₹{pay.amount:,}*\n"
        f"• Mode: *{pay.method.upper()}* (Ref: *{pay.reference or 'Direct'}*)\n"
        f"• Remaining Balance: *₹{balance:,}*\n\n"
        f"This is an automated computer-generated receipt. For any questions, contact our branch desk at {branch.phone}.\n\n"
        f"Warm regards,\n"
        f"Study Circle Accounts Administration"
    )

    wa_url = (
        f"https://api.whatsapp.com/send?phone={clean_p}&text={urllib.parse.quote(msg)}"
        if clean_p
        else f"https://api.whatsapp.com/send?text={urllib.parse.quote(msg)}"
    )

    return s.WhatsAppReceiptOut(
        receipt_no=receipt_no,
        payment_id=pay.id,
        invoice_id=inv.id,
        paid_on=pay.paid_on,
        amount=pay.amount,
        method=pay.method,
        reference=pay.reference or "",
        student_name=s_name,
        guardian_name=g_name,
        guardian_phone=sp.guardian_phone or "",
        whatsapp_message=msg,
        whatsapp_url=wa_url,
    )


# ---- Post-Dated Cheques (PDC) & Installment Scheduler ------------------

def _pdc_to_out(pdc: m.PostDatedCheque) -> s.PDCOut:
    today_d = date.today()
    days_until = (pdc.cheque_date - today_d).days
    is_matured = pdc.cheque_date <= today_d

    sp = pdc.student
    s_name = sp.user.full_name if (sp and sp.user) else "Student"
    adm_no = sp.admission_no if sp else ""
    g_phone = sp.guardian_phone if sp else None

    inv = pdc.invoice
    inv_bal = None
    if inv:
        paid = sum(p.amount for p in inv.payments)
        inv_bal = max(inv.amount - paid, 0)

    return s.PDCOut(
        id=pdc.id,
        branch_id=pdc.branch_id,
        branch_name=pdc.branch.name if pdc.branch else "Study Circle",
        student_id=pdc.student_id,
        student_name=s_name,
        admission_no=adm_no,
        guardian_phone=g_phone,
        invoice_id=pdc.invoice_id,
        invoice_title=inv.title if inv else None,
        invoice_balance=inv_bal,
        payment_id=pdc.payment_id,
        cheque_number=pdc.cheque_number,
        bank_name=pdc.bank_name,
        bank_branch=pdc.bank_branch,
        cheque_date=pdc.cheque_date,
        amount=pdc.amount,
        account_holder=pdc.account_holder,
        status=pdc.status,
        deposited_on=pdc.deposited_on,
        cleared_on=pdc.cleared_on,
        bounced_on=pdc.bounced_on,
        bounce_reason=pdc.bounce_reason,
        bounce_charge=pdc.bounce_charge,
        received_by_name=pdc.receiver.full_name if pdc.receiver else "Study Circle Accounts",
        notes=pdc.notes,
        created_at=pdc.created_at,
        days_until_maturity=days_until,
        is_matured=is_matured,
    )


def _build_pdc_bounce_notice(pdc: m.PostDatedCheque) -> s.PDCBounceNoticeOut:
    sp = pdc.student
    s_name = sp.user.full_name if (sp and sp.user) else "Student"
    g_name = sp.guardian_name if sp else "Parent"
    g_phone = sp.guardian_phone if sp else ""
    clean_p = _clean_phone(g_phone)
    b_name = pdc.branch.name if pdc.branch else "Study Circle"
    b_phone = pdc.branch.phone if pdc.branch else "+91 98250 11001"
    total_pay = pdc.amount + (pdc.bounce_charge or 0)
    chq_date_str = pdc.cheque_date.strftime("%d %b %Y")

    msg = (
        f"🚨 *URGENT: CHEQUE DISHONOR (BOUNCE) NOTICE*\n\n"
        f"Dear {g_name},\n\n"
        f"Greetings from *Study Circle ({b_name})*.\n"
        f"This is to formally notify you that the post-dated cheque submitted for tuition fees of *{s_name}* (Adm: *{sp.admission_no}*) has been returned unpaid by the bank.\n\n"
        f"📋 *Cheque Details*:\n"
        f"• Cheque Number: *{pdc.cheque_number}*\n"
        f"• Bank Name: *{pdc.bank_name}* ({pdc.bank_branch})\n"
        f"• Cheque Date: *{chq_date_str}*\n"
        f"• Cheque Amount: *₹{pdc.amount:,}*\n"
        f"• Reason for Return: *{pdc.bounce_reason or 'Insufficient Funds'}*\n"
        f"• Bank Bounce Processing Fee: *₹{pdc.bounce_charge:,}*\n"
        f"• Total Amount Payable: *₹{total_pay:,}*\n\n"
        f"⚠️ *Next Action Required*:\n"
        f"Kindly replace this dishonored cheque within 3 working days via UPI, Cash, or Direct Bank Transfer at our branch office ({b_name} Campus: {b_phone}).\n\n"
        f"Warm regards,\n"
        f"Accounts & Recovery Desk • Study Circle Surat"
    )

    wa_url = (
        f"https://api.whatsapp.com/send?phone={clean_p}&text={urllib.parse.quote(msg)}"
        if clean_p
        else f"https://api.whatsapp.com/send?text={urllib.parse.quote(msg)}"
    )

    return s.PDCBounceNoticeOut(
        pdc_id=pdc.id,
        student_name=s_name,
        guardian_name=g_name,
        guardian_phone=g_phone,
        cheque_number=pdc.cheque_number,
        bank_name=pdc.bank_name,
        amount=pdc.amount,
        bounce_reason=pdc.bounce_reason or "Insufficient Funds",
        bounce_charge=pdc.bounce_charge,
        total_payable=total_pay,
        whatsapp_message=msg,
        whatsapp_url=wa_url,
    )


@router.post("/installments/generate", response_model=s.InstallmentScheduleOut, status_code=status.HTTP_201_CREATED)
def generate_installment_schedule(
    body: s.GenerateInstallmentScheduleIn,
    user: m.User = Depends(require_roles(*ADMIN_ROLES)),
    db: Session = Depends(get_db),
):
    """Generate structured annual fee installment plan (2-Term, 3-Term, Quarterly, or Custom)."""
    sp = get_or_404(db, m.StudentProfile, body.student_id, "Student")
    ensure_branch(user, sp.branch_id)

    batch = None
    if body.batch_id:
        batch = load_batch(db, user, body.batch_id)
        if batch.branch_id != sp.branch_id:
            raise HTTPException(status.HTTP_400_BAD_REQUEST, "Batch belongs to a different branch")

    today_d = date.today()
    first_due = body.first_due_date or today_d

    # Calculate installments
    items = []
    tot = body.total_amount

    if body.plan_type == "full":
        items = [
            {"installment_no": 1, "title": f"{body.plan_name} - Full Payment", "amount": tot, "due_date": first_due}
        ]
    elif body.plan_type == "2_term":
        amt1 = tot // 2
        amt2 = tot - amt1
        items = [
            {"installment_no": 1, "title": f"{body.plan_name} - Term 1 (50%)", "amount": amt1, "due_date": first_due},
            {"installment_no": 2, "title": f"{body.plan_name} - Term 2 (50%)", "amount": amt2, "due_date": first_due + timedelta(days=120)},
        ]
    elif body.plan_type == "3_term":
        amt1 = int(tot * 0.40)
        amt2 = int(tot * 0.30)
        amt3 = tot - amt1 - amt2
        items = [
            {"installment_no": 1, "title": f"{body.plan_name} - Term 1 (40%)", "amount": amt1, "due_date": first_due},
            {"installment_no": 2, "title": f"{body.plan_name} - Term 2 (30%)", "amount": amt2, "due_date": first_due + timedelta(days=90)},
            {"installment_no": 3, "title": f"{body.plan_name} - Term 3 (30%)", "amount": amt3, "due_date": first_due + timedelta(days=180)},
        ]
    elif body.plan_type == "quarterly":
        base_amt = tot // 4
        rem = tot - base_amt * 4
        items = [
            {"installment_no": 1, "title": f"{body.plan_name} - Q1 (25%)", "amount": base_amt, "due_date": first_due},
            {"installment_no": 2, "title": f"{body.plan_name} - Q2 (25%)", "amount": base_amt, "due_date": first_due + timedelta(days=75)},
            {"installment_no": 3, "title": f"{body.plan_name} - Q3 (25%)", "amount": base_amt, "due_date": first_due + timedelta(days=150)},
            {"installment_no": 4, "title": f"{body.plan_name} - Q4 (25%)", "amount": base_amt + rem, "due_date": first_due + timedelta(days=225)},
        ]
    elif body.plan_type == "custom":
        if not body.custom_installments:
            raise HTTPException(status.HTTP_400_BAD_REQUEST, "custom_installments list is required for custom plan")
        custom_tot = sum(c.amount for c in body.custom_installments)
        if custom_tot != tot:
            raise HTTPException(
                status.HTTP_400_BAD_REQUEST,
                f"Sum of custom installments ({custom_tot}) does not equal total plan amount ({tot})",
            )
        items = [c.dict() for c in body.custom_installments]

    total_inst = len(items)
    created_invoices = []

    for it in items:
        inv = m.FeeInvoice(
            branch_id=sp.branch_id,
            student_id=sp.id,
            batch_id=body.batch_id,
            title=it["title"],
            amount=it["amount"],
            due_date=it["due_date"],
            installment_no=it["installment_no"],
            total_installments=total_inst,
            plan_name=body.plan_name,
            is_pdc_backed=it.get("is_pdc_backed", False),
        )
        db.add(inv)
        db.flush()  # To get inv.id

        # If PDC details provided with custom installment, create PostDatedCheque record
        if it.get("is_pdc_backed") and it.get("cheque_number") and it.get("bank_name"):
            pdc = m.PostDatedCheque(
                branch_id=sp.branch_id,
                student_id=sp.id,
                invoice_id=inv.id,
                cheque_number=it["cheque_number"].strip(),
                bank_name=it["bank_name"].strip(),
                bank_branch="Surat",
                cheque_date=it.get("cheque_date") or it["due_date"],
                amount=it["amount"],
                account_holder=it.get("account_holder") or sp.guardian_name or "Parent",
                status="in_hand",
                received_by=user.id,
                notes=f"Auto-registered for {inv.title}",
            )
            db.add(pdc)

        created_invoices.append(inv)

    db.commit()

    br = db.get(m.Branch, sp.branch_id)
    out_invs = [
        invoice_out(
            i,
            sp=sp,
            batch_name=batch.name if batch else None,
            branch_name=br.name if br else None,
            branch_phone=br.phone if br else None,
        )
        for i in created_invoices
    ]

    total_billed = sum(i.amount for i in created_invoices)
    total_paid = sum(i.paid for i in out_invs)

    return s.InstallmentScheduleOut(
        student_id=sp.id,
        student_name=sp.user.full_name if sp.user else "Student",
        admission_no=sp.admission_no or "",
        plan_name=body.plan_name,
        total_amount=total_billed,
        installments_count=total_inst,
        invoices=out_invs,
        total_paid=total_paid,
        total_balance=max(total_billed - total_paid, 0),
    )


@router.get("/me/installment-schedule", response_model=s.InstallmentScheduleOut)
def get_my_installment_schedule(
    user: m.User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Retrieve annual fee installment schedule for the currently authenticated student."""
    sp = student_profile_for(db, user)
    if not sp:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Student profile not found")
    return get_student_installment_schedule(student_id=sp.id, user=user, db=db)


@router.get("/students/{student_id}/installment-schedule", response_model=s.InstallmentScheduleOut)
def get_student_installment_schedule(
    student_id: int,
    user: m.User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Retrieve full annual installment payment schedule and PDC statuses for a student."""
    sp = get_or_404(db, m.StudentProfile, student_id, "Student")
    if user.role in (STUDENT, PARENT):
        my_sp = student_profile_for(db, user)
        if not my_sp or my_sp.id != sp.id:
            raise HTTPException(403, "Cannot view installment schedule of another student")
    elif user.role in ADMIN_ROLES:
        ensure_branch(user, sp.branch_id)

    invs = (
        db.scalars(
            select(m.FeeInvoice)
            .where(m.FeeInvoice.student_id == sp.id)
            .order_by(m.FeeInvoice.due_date.asc(), m.FeeInvoice.installment_no.asc())
        )
        .all()
    )

    br = db.get(m.Branch, sp.branch_id)
    out_invs = [
        invoice_out(
            i,
            sp=sp,
            branch_name=br.name if br else None,
            branch_phone=br.phone if br else None,
        )
        for i in invs
    ]

    plan_name = next((i.plan_name for i in invs if i.plan_name), "Annual Fee Plan")
    total_billed = sum(i.amount for i in invs)
    total_paid = sum(i.paid for i in out_invs)

    return s.InstallmentScheduleOut(
        student_id=sp.id,
        student_name=sp.user.full_name if sp.user else "Student",
        admission_no=sp.admission_no or "",
        plan_name=plan_name,
        total_amount=total_billed,
        installments_count=len(invs),
        invoices=out_invs,
        total_paid=total_paid,
        total_balance=max(total_billed - total_paid, 0),
    )


# ---- Post-Dated Cheques (PDC) Endpoints ---------------------------------

@router.get("/pdc/kpis", response_model=s.PDCKpiSummaryOut)
def get_pdc_kpi_summary(
    branch_id: Optional[int] = None,
    user: m.User = Depends(require_roles(*ADMIN_ROLES)),
    db: Session = Depends(get_db),
):
    """Retrieve real-time summary KPIs of all post-dated cheques in branch vault and bank."""
    stmt = select(m.PostDatedCheque)
    scope = read_branch(user, branch_id)
    if scope is not None:
        stmt = stmt.where(m.PostDatedCheque.branch_id == scope)

    pdcs = db.scalars(stmt).all()
    today_d = date.today()
    next_week = today_d + timedelta(days=7)

    in_hand = [p for p in pdcs if p.status == "in_hand"]
    maturing = [p for p in pdcs if p.status in ("in_hand", "deposited") and p.cheque_date <= next_week]
    deposited = [p for p in pdcs if p.status == "deposited"]
    cleared = [p for p in pdcs if p.status == "cleared"]
    bounced = [p for p in pdcs if p.status == "bounced"]

    return s.PDCKpiSummaryOut(
        total_pdcs=len(pdcs),
        in_hand_count=len(in_hand),
        in_hand_amount=sum(p.amount for p in in_hand),
        maturing_next_7_days_count=len(maturing),
        maturing_next_7_days_amount=sum(p.amount for p in maturing),
        deposited_count=len(deposited),
        deposited_amount=sum(p.amount for p in deposited),
        cleared_count=len(cleared),
        cleared_amount=sum(p.amount for p in cleared),
        bounced_count=len(bounced),
        bounced_amount=sum(p.amount for p in bounced),
    )


@router.get("/pdc", response_model=List[s.PDCOut])
def list_post_dated_cheques(
    branch_id: Optional[int] = None,
    student_id: Optional[int] = None,
    status_filter: Optional[str] = Query(None, alias="status"),
    maturing_within_days: Optional[int] = Query(None),
    search: Optional[str] = Query(None),
    limit: int = Query(100, ge=1, le=500),
    offset: int = Query(0, ge=0),
    user: m.User = Depends(require_roles(*ADMIN_ROLES)),
    db: Session = Depends(get_db),
):
    """List post-dated cheques with vault, bank clearing, and maturity filters."""
    stmt = select(m.PostDatedCheque).order_by(m.PostDatedCheque.cheque_date.asc(), m.PostDatedCheque.id.desc())
    scope = read_branch(user, branch_id)
    if scope is not None:
        stmt = stmt.where(m.PostDatedCheque.branch_id == scope)
    if student_id:
        stmt = stmt.where(m.PostDatedCheque.student_id == student_id)
    if status_filter:
        stmt = stmt.where(m.PostDatedCheque.status == status_filter)

    today_d = date.today()
    if maturing_within_days is not None:
        target_d = today_d + timedelta(days=maturing_within_days)
        stmt = stmt.where(
            m.PostDatedCheque.status.in_(["in_hand", "deposited"]),
            m.PostDatedCheque.cheque_date <= target_d,
        )

    rows = db.scalars(stmt).all()

    if search:
        q = search.strip().lower()
        rows = [
            p
            for p in rows
            if q in p.cheque_number.lower()
            or q in p.bank_name.lower()
            or q in p.account_holder.lower()
            or (p.student and p.student.user and q in p.student.user.full_name.lower())
            or (p.student and q in (p.student.admission_no or "").lower())
        ]

    return [_pdc_to_out(p) for p in rows[offset : offset + limit]]


@router.post("/pdc", response_model=s.PDCOut, status_code=status.HTTP_201_CREATED)
def record_post_dated_cheque(
    body: s.PDCIn,
    user: m.User = Depends(require_roles(*ADMIN_ROLES)),
    db: Session = Depends(get_db),
):
    """Deposit a physical post-dated cheque (PDC) into branch vault."""
    sp = get_or_404(db, m.StudentProfile, body.student_id, "Student")
    ensure_branch(user, sp.branch_id)

    inv = None
    if body.invoice_id:
        inv = get_or_404(db, m.FeeInvoice, body.invoice_id, "Invoice")
        if inv.student_id != sp.id:
            raise HTTPException(status.HTTP_400_BAD_REQUEST, "Invoice does not belong to this student")
        inv.is_pdc_backed = True

    pdc = m.PostDatedCheque(
        branch_id=sp.branch_id,
        student_id=sp.id,
        invoice_id=body.invoice_id,
        cheque_number=body.cheque_number.strip(),
        bank_name=body.bank_name.strip(),
        bank_branch=body.bank_branch.strip() or "Surat",
        cheque_date=body.cheque_date,
        amount=body.amount,
        account_holder=body.account_holder.strip(),
        status="in_hand",
        received_by=user.id,
        notes=body.notes.strip() if body.notes else "",
    )
    db.add(pdc)
    db.commit()
    db.refresh(pdc)
    return _pdc_to_out(pdc)


@router.patch("/pdc/{pdc_id}", response_model=s.PDCOut)
def update_post_dated_cheque(
    pdc_id: int,
    body: s.PDCPatch,
    user: m.User = Depends(require_roles(*ADMIN_ROLES)),
    db: Session = Depends(get_db),
):
    """Update cheque details, status, or clearing dates."""
    pdc = get_or_404(db, m.PostDatedCheque, pdc_id, "Cheque")
    ensure_branch(user, pdc.branch_id)

    if body.status is not None:
        pdc.status = body.status
    if body.cheque_number is not None:
        pdc.cheque_number = body.cheque_number.strip()
    if body.bank_name is not None:
        pdc.bank_name = body.bank_name.strip()
    if body.bank_branch is not None:
        pdc.bank_branch = body.bank_branch.strip()
    if body.cheque_date is not None:
        pdc.cheque_date = body.cheque_date
    if body.amount is not None:
        pdc.amount = body.amount
    if body.account_holder is not None:
        pdc.account_holder = body.account_holder.strip()
    if body.notes is not None:
        pdc.notes = body.notes.strip()
    if body.deposited_on is not None:
        pdc.deposited_on = body.deposited_on
    if body.cleared_on is not None:
        pdc.cleared_on = body.cleared_on
    if body.bounced_on is not None:
        pdc.bounced_on = body.bounced_on
    if body.bounce_reason is not None:
        pdc.bounce_reason = body.bounce_reason.strip()
    if body.bounce_charge is not None:
        pdc.bounce_charge = body.bounce_charge

    db.commit()
    db.refresh(pdc)
    return _pdc_to_out(pdc)


@router.post("/pdc/{pdc_id}/deposit", response_model=s.PDCOut)
def deposit_pdc_to_bank(
    pdc_id: int,
    deposited_on: Optional[date] = None,
    user: m.User = Depends(require_roles(*ADMIN_ROLES)),
    db: Session = Depends(get_db),
):
    """Deposit post-dated cheque in bank for clearing."""
    pdc = get_or_404(db, m.PostDatedCheque, pdc_id, "Cheque")
    ensure_branch(user, pdc.branch_id)

    if pdc.status not in ("in_hand", "bounced"):
        raise HTTPException(status.HTTP_400_BAD_REQUEST, f"Cannot deposit cheque in {pdc.status} status")

    pdc.status = "deposited"
    pdc.deposited_on = deposited_on or date.today()
    db.commit()
    db.refresh(pdc)
    return _pdc_to_out(pdc)


@router.post("/pdc/{pdc_id}/clear", response_model=s.PDCOut)
def clear_pdc_cheque(
    pdc_id: int,
    cleared_on: Optional[date] = None,
    user: m.User = Depends(require_roles(*ADMIN_ROLES)),
    db: Session = Depends(get_db),
):
    """Mark cheque cleared and automatically credit payment toward the linked fee invoice."""
    pdc = get_or_404(db, m.PostDatedCheque, pdc_id, "Cheque")
    ensure_branch(user, pdc.branch_id)

    c_date = cleared_on or date.today()
    pdc.status = "cleared"
    pdc.cleared_on = c_date

    # If linked to an invoice, auto-create a FeePayment record
    if pdc.invoice_id:
        inv = db.get(m.FeeInvoice, pdc.invoice_id)
        if inv:
            already_paid = db.scalar(
                select(func.coalesce(func.sum(m.FeePayment.amount), 0)).where(m.FeePayment.invoice_id == inv.id)
            ) or 0
            balance = max(inv.amount - already_paid, 0)
            pay_amt = min(pdc.amount, balance) if balance > 0 else pdc.amount

            pay = m.FeePayment(
                branch_id=pdc.branch_id,
                invoice_id=inv.id,
                amount=pay_amt,
                method="cheque",
                reference=f"Cheque #{pdc.cheque_number} ({pdc.bank_name})",
                paid_on=c_date,
                received_by=user.id,
                note=f"PDC Clearance: {pdc.account_holder} ({pdc.bank_name} Surat)",
            )
            db.add(pay)
            db.flush()
            pdc.payment_id = pay.id

    db.commit()
    db.refresh(pdc)
    return _pdc_to_out(pdc)


@router.post("/pdc/{pdc_id}/bounce", response_model=s.PDCBounceNoticeOut)
def record_pdc_bounce(
    pdc_id: int,
    bounce_reason: str = Query("Insufficient Funds"),
    bounce_charge: int = Query(500),
    bounced_on: Optional[date] = None,
    user: m.User = Depends(require_roles(*ADMIN_ROLES)),
    db: Session = Depends(get_db),
):
    """Record cheque bounce/dishonor with bank penalty and generate WhatsApp notice."""
    pdc = get_or_404(db, m.PostDatedCheque, pdc_id, "Cheque")
    ensure_branch(user, pdc.branch_id)

    pdc.status = "bounced"
    pdc.bounced_on = bounced_on or date.today()
    pdc.bounce_reason = bounce_reason.strip()
    pdc.bounce_charge = bounce_charge

    # If there was an automated payment linked, remove it
    if pdc.payment_id:
        pay = db.get(m.FeePayment, pdc.payment_id)
        if pay:
            db.delete(pay)
        pdc.payment_id = None

    db.commit()
    db.refresh(pdc)
    return _build_pdc_bounce_notice(pdc)


@router.get("/pdc/{pdc_id}/bounce-notice", response_model=s.PDCBounceNoticeOut)
def get_pdc_bounce_notice(
    pdc_id: int,
    user: m.User = Depends(require_roles(*ADMIN_ROLES)),
    db: Session = Depends(get_db),
):
    """Fetch pre-formatted WhatsApp notice for a bounced cheque."""
    pdc = get_or_404(db, m.PostDatedCheque, pdc_id, "Cheque")
    ensure_branch(user, pdc.branch_id)
    return _build_pdc_bounce_notice(pdc)


@router.delete("/pdc/{pdc_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_post_dated_cheque(
    pdc_id: int,
    user: m.User = Depends(require_roles(*ADMIN_ROLES)),
    db: Session = Depends(get_db),
):
    """Delete a post-dated cheque record (only if in_hand, returned, or cancelled)."""
    pdc = get_or_404(db, m.PostDatedCheque, pdc_id, "Cheque")
    ensure_branch(user, pdc.branch_id)

    if pdc.status in ("deposited", "cleared"):
        raise HTTPException(
            status.HTTP_400_BAD_REQUEST,
            f"Cannot delete cheque with status '{pdc.status}'. Revert status before deletion.",
        )

    if pdc.invoice_id:
        inv = db.get(m.FeeInvoice, pdc.invoice_id)
        if inv:
            inv.is_pdc_backed = False

    db.delete(pdc)
    db.commit()

