from __future__ import annotations

import urllib.parse
from datetime import datetime, timezone
from typing import List, Optional

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy import or_, select
from sqlalchemy.orm import Session

from .. import models as m
from .. import schemas as s
from ..database import get_db
from ..deps import ADMIN_ROLES, ensure_branch, get_current_user, read_branch, require_roles
from ..services import faculty_profile_for, get_or_404, student_profile_for

router = APIRouter(prefix="/doubts", tags=["doubts"])
FACULTY = m.Role.faculty.value
STUDENT = m.Role.student.value


def _clean_phone(phone: Optional[str]) -> str:
    if not phone:
        return ""
    digits = "".join(ch for ch in str(phone) if ch.isdigit())
    if len(digits) == 10:
        return f"91{digits}"
    return digits


def _reply_to_out(reply: m.DoubtReply) -> s.DoubtReplyOut:
    u = reply.user
    role_str = u.role.value if hasattr(u.role, "value") else str(u.role)
    return s.DoubtReplyOut(
        id=reply.id,
        doubt_id=reply.doubt_id,
        user_id=reply.user_id,
        author_name=u.full_name if u else "Study Circle Staff",
        author_role=role_str,
        reply_text=reply.reply_text,
        is_faculty_answer=reply.is_faculty_answer,
        created_at=reply.created_at,
    )


def _doubt_to_out(doubt: m.Doubt, include_replies: bool = True) -> s.DoubtOut:
    sp = doubt.student
    s_user = sp.user if sp else None
    batch = doubt.batch
    branch = doubt.branch

    # Pre-generate WhatsApp share message
    b_name = branch.name if branch else "Study Circle"
    wa_msg = (
        f"*{b_name} • Academic Doubt Clearing Desk*\n"
        f"📚 *Subject*: {doubt.subject} ({batch.name if batch else ''})\n"
        f"❓ *Question*: *{doubt.title}*\n"
        f"Status: {doubt.status.upper()} • Urgency: {doubt.urgency.upper()}\n\n"
        f"{doubt.question[:280]}..."
    )
    wa_url = f"https://api.whatsapp.com/send?text={urllib.parse.quote(wa_msg)}"

    replies = doubt.replies or []
    reply_outs = [_reply_to_out(r) for r in replies] if include_replies else []

    return s.DoubtOut(
        id=doubt.id,
        branch_id=doubt.branch_id,
        branch_name=branch.name if branch else "",
        batch_id=doubt.batch_id,
        batch_name=batch.name if batch else "",
        class_level=batch.class_level if batch else "",
        student_id=doubt.student_id,
        student_name=s_user.full_name if s_user else "Student",
        admission_no=sp.admission_no if sp else "",
        chapter_id=doubt.chapter_id,
        chapter_title=doubt.chapter.chapter_title if doubt.chapter else None,
        subject=doubt.subject,
        title=doubt.title,
        question=doubt.question,
        image_url=doubt.image_url,
        status=doubt.status,
        urgency=doubt.urgency,
        created_at=doubt.created_at,
        updated_at=doubt.updated_at,
        reply_count=len(replies),
        replies=reply_outs,
        whatsapp_share_url=wa_url,
    )


# ---- Endpoints ---------------------------------------------------------

@router.get("", response_model=List[s.DoubtOut])
def list_doubts(
    branch_id: Optional[int] = None,
    batch_id: Optional[int] = None,
    chapter_id: Optional[int] = None,
    subject: Optional[str] = None,
    status_filter: Optional[str] = Query(None, alias="status"),
    urgency: Optional[str] = None,
    only_mine: bool = False,
    search: Optional[str] = None,
    user: m.User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    query = select(m.Doubt).order_by(
        m.Doubt.status == "open",  # open first
        m.Doubt.urgency == "urgent",  # urgent next
        m.Doubt.updated_at.desc(),
    )

    if user.role in ADMIN_ROLES:
        scope = read_branch(user, branch_id)
        if scope is not None:
            query = query.where(m.Doubt.branch_id == scope)
    elif user.role == FACULTY:
        fp = faculty_profile_for(db, user)
        if not fp:
            return []
        query = query.join(m.Batch, m.Batch.id == m.Doubt.batch_id).where(m.Batch.faculty_id == fp.id)
    elif user.role == STUDENT:
        sp = student_profile_for(db, user)
        if not sp:
            return []
        enrolled_batch_ids = list(db.scalars(select(m.Enrollment.batch_id).where(m.Enrollment.student_id == sp.id)))
        if not enrolled_batch_ids:
            return []
        if only_mine:
            query = query.where(m.Doubt.student_id == sp.id)
        else:
            query = query.where(m.Doubt.batch_id.in_(enrolled_batch_ids))

    if batch_id:
        query = query.where(m.Doubt.batch_id == batch_id)
    if chapter_id:
        query = query.where(m.Doubt.chapter_id == chapter_id)
    if subject:
        query = query.where(m.Doubt.subject.ilike(f"%{subject}%"))
    if status_filter:
        query = query.where(m.Doubt.status == status_filter)
    if urgency:
        query = query.where(m.Doubt.urgency == urgency)
    if search:
        term = f"%{search.strip()}%"
        query = query.where(or_(m.Doubt.title.ilike(term), m.Doubt.question.ilike(term)))

    doubts = list(db.scalars(query).all())
    return [_doubt_to_out(d, include_replies=True) for d in doubts]


@router.get("/{doubt_id}", response_model=s.DoubtOut)
def get_doubt(
    doubt_id: int,
    user: m.User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    doubt = get_or_404(db, m.Doubt, doubt_id, "Doubt")

    if user.role in ADMIN_ROLES:
        ensure_branch(user, doubt.branch_id)
    elif user.role == FACULTY:
        fp = faculty_profile_for(db, user)
        if not fp or doubt.batch.faculty_id != fp.id:
            raise HTTPException(status.HTTP_403_FORBIDDEN, "Not your batch doubt")
    elif user.role == STUDENT:
        sp = student_profile_for(db, user)
        if not sp or not db.scalar(
            select(m.Enrollment.id).where(
                m.Enrollment.batch_id == doubt.batch_id,
                m.Enrollment.student_id == sp.id,
            )
        ):
            raise HTTPException(status.HTTP_403_FORBIDDEN, "Not enrolled in this batch")

    return _doubt_to_out(doubt, include_replies=True)


@router.post("", response_model=s.DoubtOut, status_code=status.HTTP_201_CREATED)
def create_doubt(
    payload: s.DoubtIn,
    user: m.User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    batch = get_or_404(db, m.Batch, payload.batch_id, "Batch")

    student_id = None
    if user.role == STUDENT:
        sp = student_profile_for(db, user)
        if not sp:
            raise HTTPException(status.HTTP_400_BAD_REQUEST, "Student profile missing")
        is_enrolled = db.scalar(
            select(m.Enrollment.id).where(
                m.Enrollment.batch_id == batch.id,
                m.Enrollment.student_id == sp.id,
            )
        )
        if not is_enrolled:
            raise HTTPException(status.HTTP_403_FORBIDDEN, "You are not enrolled in this batch")
        student_id = sp.id
    elif user.role in ADMIN_ROLES:
        ensure_branch(user, batch.branch_id)
        # pick first enrolled student in batch or create placeholder
        first_enrollment = db.scalar(select(m.Enrollment).where(m.Enrollment.batch_id == batch.id))
        if not first_enrollment:
            raise HTTPException(status.HTTP_400_BAD_REQUEST, "Batch has no enrolled students yet")
        student_id = first_enrollment.student_id
    elif user.role == FACULTY:
        fp = faculty_profile_for(db, user)
        if not fp or batch.faculty_id != fp.id:
            raise HTTPException(status.HTTP_403_FORBIDDEN, "Not your batch")
        first_enrollment = db.scalar(select(m.Enrollment).where(m.Enrollment.batch_id == batch.id))
        if not first_enrollment:
            raise HTTPException(status.HTTP_400_BAD_REQUEST, "Batch has no enrolled students yet")
        student_id = first_enrollment.student_id

    # Validate chapter if supplied
    if payload.chapter_id:
        chapter = get_or_404(db, m.SyllabusChapter, payload.chapter_id, "Chapter")
        if chapter.batch_id != batch.id:
            raise HTTPException(status.HTTP_400_BAD_REQUEST, "Chapter does not belong to target batch")

    doubt = m.Doubt(
        branch_id=batch.branch_id,
        batch_id=batch.id,
        student_id=student_id,
        chapter_id=payload.chapter_id,
        subject=payload.subject,
        title=payload.title,
        question=payload.question,
        image_url=payload.image_url,
        status="open",
        urgency=payload.urgency,
    )
    db.add(doubt)
    db.commit()
    db.refresh(doubt)
    return _doubt_to_out(doubt, include_replies=True)


@router.patch("/{doubt_id}", response_model=s.DoubtOut)
def update_doubt(
    doubt_id: int,
    payload: s.DoubtPatch,
    user: m.User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    doubt = get_or_404(db, m.Doubt, doubt_id, "Doubt")

    if user.role in ADMIN_ROLES:
        ensure_branch(user, doubt.branch_id)
    elif user.role == FACULTY:
        fp = faculty_profile_for(db, user)
        if not fp or doubt.batch.faculty_id != fp.id:
            raise HTTPException(status.HTTP_403_FORBIDDEN, "Not your batch doubt")
    elif user.role == STUDENT:
        sp = student_profile_for(db, user)
        if not sp or doubt.student_id != sp.id:
            raise HTTPException(status.HTTP_403_FORBIDDEN, "You can only update your own doubt")

    if payload.status is not None:
        doubt.status = payload.status
    if payload.urgency is not None:
        doubt.urgency = payload.urgency
    if payload.title is not None and payload.title.strip():
        doubt.title = payload.title.strip()
    if payload.question is not None and payload.question.strip():
        doubt.question = payload.question.strip()

    doubt.updated_at = datetime.now(timezone.utc)
    db.commit()
    db.refresh(doubt)
    return _doubt_to_out(doubt, include_replies=True)


@router.post("/{doubt_id}/replies", response_model=s.DoubtReplyOut, status_code=status.HTTP_201_CREATED)
def add_doubt_reply(
    doubt_id: int,
    payload: s.DoubtReplyIn,
    user: m.User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    doubt = get_or_404(db, m.Doubt, doubt_id, "Doubt")

    is_faculty_answer = False
    if user.role in ADMIN_ROLES:
        ensure_branch(user, doubt.branch_id)
        is_faculty_answer = True
    elif user.role == FACULTY:
        fp = faculty_profile_for(db, user)
        if not fp or doubt.batch.faculty_id != fp.id:
            raise HTTPException(status.HTTP_403_FORBIDDEN, "Not your batch doubt")
        is_faculty_answer = True
    elif user.role == STUDENT:
        sp = student_profile_for(db, user)
        if not sp or not db.scalar(
            select(m.Enrollment.id).where(
                m.Enrollment.batch_id == doubt.batch_id,
                m.Enrollment.student_id == sp.id,
            )
        ):
            raise HTTPException(status.HTTP_403_FORBIDDEN, "Not enrolled in this batch")

    reply = m.DoubtReply(
        doubt_id=doubt.id,
        user_id=user.id,
        reply_text=payload.reply_text.strip(),
        is_faculty_answer=is_faculty_answer,
    )
    db.add(reply)

    if is_faculty_answer and doubt.status == "open":
        doubt.status = "answered"

    doubt.updated_at = datetime.now(timezone.utc)
    db.commit()
    db.refresh(reply)
    return _reply_to_out(reply)


@router.delete("/{doubt_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_doubt(
    doubt_id: int,
    user: m.User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    doubt = get_or_404(db, m.Doubt, doubt_id, "Doubt")

    if user.role in ADMIN_ROLES:
        ensure_branch(user, doubt.branch_id)
    elif user.role == STUDENT:
        sp = student_profile_for(db, user)
        if not sp or doubt.student_id != sp.id:
            raise HTTPException(status.HTTP_403_FORBIDDEN, "Not your doubt")
        # If faculty already replied, student cannot delete, only mark resolved
        has_faculty_reply = any(r.is_faculty_answer for r in (doubt.replies or []))
        if has_faculty_reply:
            raise HTTPException(status.HTTP_400_BAD_REQUEST, "Cannot delete doubt after faculty has answered. Mark it resolved instead.")
    else:
        raise HTTPException(status.HTTP_403_FORBIDDEN, "Cannot delete doubt")

    db.delete(doubt)
    db.commit()
    return None


@router.get("/{doubt_id}/whatsapp-solution")
def get_whatsapp_solution_link(
    doubt_id: int,
    user: m.User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    doubt = get_or_404(db, m.Doubt, doubt_id, "Doubt")
    if user.role in ADMIN_ROLES:
        ensure_branch(user, doubt.branch_id)

    sp = doubt.student
    s_name = sp.user.full_name if sp and sp.user else "Student"
    phone = _clean_phone(sp.guardian_phone if sp else "")
    branch = doubt.branch
    b_name = branch.name if branch else "Study Circle Surat"

    latest_faculty_reply = next((r for r in reversed(doubt.replies or []) if r.is_faculty_answer), None)
    solution_snippet = latest_faculty_reply.reply_text if latest_faculty_reply else "Solution has been updated on the Study Circle portal."

    msg = (
        f"Dear *{s_name}* (Class {doubt.batch.class_level if doubt.batch else ''} CBSE),\n\n"
        f"Your academic doubt for *{doubt.subject}* has been answered by faculty at *{b_name}*:\n\n"
        f"❓ *Question*: {doubt.title}\n"
        f"💡 *Faculty Solution/Hint*:\n{solution_snippet[:350]}\n\n"
        f"Login to your Student Portal to review the complete step-by-step breakdown or ask a follow-up query.\n\n"
        f"— Study Circle Academic Desk"
    )

    url = (
        f"https://api.whatsapp.com/send?phone={phone}&text={urllib.parse.quote(msg)}"
        if phone
        else f"https://api.whatsapp.com/send?text={urllib.parse.quote(msg)}"
    )

    return {
        "doubt_id": doubt.id,
        "student_name": s_name,
        "phone": phone,
        "formatted_message": msg,
        "whatsapp_url": url,
    }
