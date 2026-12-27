from __future__ import annotations

import urllib.parse
from datetime import date, datetime, timezone
from typing import Dict, List, Optional

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from .. import models as m
from .. import schemas as s
from ..database import get_db
from ..deps import ADMIN_ROLES, ensure_branch, get_current_user, require_roles
from ..services import faculty_profile_for, get_or_404, student_profile_for

router = APIRouter(prefix="/ptm", tags=["ptm"])
FACULTY = m.Role.faculty.value
STUDENT = m.Role.student.value
PARENT = m.Role.parent.value


def _parse_time(t: str) -> int:
    parts = t.strip().split(":")
    return int(parts[0]) * 60 + int(parts[1])


def _fmt_time(minutes: int) -> str:
    h = (minutes // 60) % 24
    m_val = minutes % 60
    return f"{h:02d}:{m_val:02d}"


def _slot_to_out(slot: m.PTMSlot, subject: str = "CBSE") -> s.PTMSlotOut:
    sp = slot.student
    u = sp.user if sp else None
    action_items = slot.action_items or []
    tot_actions = len(action_items)
    pending_actions = sum(1 for it in action_items if it.status in ("pending", "in_progress"))

    return s.PTMSlotOut(
        id=slot.id,
        event_id=slot.event_id,
        event_title=slot.event.title if slot.event else "PTM Meet",
        branch_id=slot.branch_id,
        branch_name=slot.branch.name if slot.branch else "Study Circle",
        faculty_id=slot.faculty_id,
        faculty_name=slot.faculty.full_name if slot.faculty else "Faculty",
        faculty_subject=subject,
        student_id=slot.student_id,
        student_name=u.full_name if u else None,
        admission_no=sp.admission_no if sp else None,
        class_level=sp.class_level if sp else None,
        slot_date=slot.slot_date,
        start_time=slot.start_time,
        end_time=slot.end_time,
        room_name=slot.room_name,
        status=slot.status,
        parent_name=slot.parent_name or (sp.guardian_name if sp else None),
        parent_phone=slot.parent_phone or (sp.guardian_phone if sp else None),
        parent_notes=slot.parent_notes,
        faculty_remarks=slot.faculty_remarks,
        strengths=slot.strengths,
        areas_of_improvement=slot.areas_of_improvement,
        parent_commitments=slot.parent_commitments,
        follow_up_date=slot.follow_up_date,
        alignment_rating=slot.alignment_rating,
        booked_at=slot.booked_at,
        reminder_sent_at=slot.reminder_sent_at,
        summary_sent_at=slot.summary_sent_at,
        action_items_count=tot_actions,
        pending_action_items_count=pending_actions,
        created_at=slot.created_at,
    )


def _action_item_to_out(item: m.PTMActionItem) -> s.PTMActionItemOut:
    sp = item.student
    u = sp.user if sp else None
    today_d = date.today()
    is_overdue = (
        item.status in ("pending", "in_progress")
        and item.due_date is not None
        and item.due_date < today_d
    )

    return s.PTMActionItemOut(
        id=item.id,
        slot_id=item.slot_id,
        student_id=item.student_id,
        student_name=u.full_name if u else "Student",
        admission_no=sp.admission_no if sp else "",
        faculty_id=item.faculty_id,
        faculty_name=item.faculty.full_name if item.faculty else "Faculty",
        branch_id=item.branch_id,
        branch_name=item.branch.name if item.branch else "Study Circle",
        title=item.title,
        description=item.description,
        category=item.category,
        assigned_to=item.assigned_to,
        priority=item.priority,
        due_date=item.due_date,
        status=item.status,
        completed_at=item.completed_at,
        completion_remarks=item.completion_remarks,
        created_at=item.created_at,
        is_overdue=is_overdue,
    )


def _slot_to_consultation_out(slot: m.PTMSlot, subject: str = "CBSE") -> s.PTMConsultationRecordOut:
    sp = slot.student
    u = sp.user if sp else None
    actions = [_action_item_to_out(it) for it in (slot.action_items or [])]

    return s.PTMConsultationRecordOut(
        slot_id=slot.id,
        event_id=slot.event_id,
        event_title=slot.event.title if slot.event else "PTM Conference",
        slot_date=slot.slot_date,
        start_time=slot.start_time,
        end_time=slot.end_time,
        room_name=slot.room_name,
        branch_name=slot.branch.name if slot.branch else "Study Circle",
        faculty_id=slot.faculty_id,
        faculty_name=slot.faculty.full_name if slot.faculty else "Faculty",
        faculty_subject=subject,
        student_id=slot.student_id or 0,
        student_name=u.full_name if u else (slot.parent_name or "Student"),
        admission_no=sp.admission_no if sp else "",
        class_level=sp.class_level if sp else "",
        parent_name=slot.parent_name or (sp.guardian_name if sp else "Parent"),
        parent_phone=slot.parent_phone or (sp.guardian_phone if sp else ""),
        parent_notes=slot.parent_notes,
        faculty_remarks=slot.faculty_remarks,
        strengths=slot.strengths,
        areas_of_improvement=slot.areas_of_improvement,
        parent_commitments=slot.parent_commitments,
        follow_up_date=slot.follow_up_date,
        alignment_rating=slot.alignment_rating,
        status=slot.status,
        summary_sent_at=slot.summary_sent_at,
        action_items=actions,
    )


def _event_to_out(event: m.PTMEvent) -> s.PTMEventOut:
    slots = event.slots or []
    tot = len(slots)
    booked = sum(1 for sl in slots if sl.status == "booked")
    avail = sum(1 for sl in slots if sl.status == "available")
    comp = sum(1 for sl in slots if sl.status == "completed")

    return s.PTMEventOut(
        id=event.id,
        branch_id=event.branch_id,
        branch_name=event.branch.name if event.branch else "Study Circle",
        title=event.title,
        description=event.description or "",
        event_date=event.event_date,
        start_time=event.start_time,
        end_time=event.end_time,
        slot_duration_minutes=event.slot_duration_minutes,
        status=event.status,
        total_slots=tot,
        booked_slots=booked,
        available_slots=avail,
        completed_slots=comp,
        created_at=event.created_at,
    )


@router.get("/events", response_model=List[s.PTMEventOut])
def list_ptm_events(
    branch_id: Optional[int] = Query(None),
    status_filter: Optional[str] = Query(None, alias="status"),
    db: Session = Depends(get_db),
    user: m.User = Depends(get_current_user),
):
    """List PTM events scoped by branch and user role."""
    stmt = select(m.PTMEvent).order_by(m.PTMEvent.event_date.desc(), m.PTMEvent.id.desc())

    if user.role == m.Role.super_admin.value:
        if branch_id:
            stmt = stmt.where(m.PTMEvent.branch_id == branch_id)
    else:
        stmt = stmt.where(m.PTMEvent.branch_id == user.branch_id)

    if status_filter:
        stmt = stmt.where(m.PTMEvent.status == status_filter)

    events = db.scalars(stmt).all()
    return [_event_to_out(ev) for ev in events]


@router.post("/events", response_model=s.PTMEventOut, status_code=status.HTTP_201_CREATED)
def create_ptm_event(
    payload: s.PTMEventIn,
    db: Session = Depends(get_db),
    user: m.User = Depends(require_roles(*ADMIN_ROLES)),
):
    """Host/Schedule a new Parent-Teacher Meeting Day (Admin only)."""
    if user.role != m.Role.super_admin.value:
        target_branch = user.branch_id
    else:
        target_branch = payload.branch_id or 1

    event = m.PTMEvent(
        branch_id=target_branch,
        title=payload.title.strip(),
        description=payload.description.strip() if payload.description else "",
        event_date=payload.event_date,
        start_time=payload.start_time,
        end_time=payload.end_time,
        slot_duration_minutes=payload.slot_duration_minutes,
        status=payload.status,
        created_by=user.id,
    )
    db.add(event)
    db.commit()
    db.refresh(event)
    return _event_to_out(event)


@router.patch("/events/{event_id}", response_model=s.PTMEventOut)
def update_ptm_event(
    event_id: int,
    payload: s.PTMEventPatch,
    db: Session = Depends(get_db),
    user: m.User = Depends(require_roles(*ADMIN_ROLES)),
):
    """Update event status or details."""
    event = get_or_404(db, m.PTMEvent, event_id)
    if user.role != m.Role.super_admin.value and event.branch_id != user.branch_id:
        raise HTTPException(status_code=403, detail="Cannot edit event from another branch")

    if payload.title is not None:
        event.title = payload.title.strip()
    if payload.description is not None:
        event.description = payload.description.strip()
    if payload.status is not None:
        event.status = payload.status
    if payload.event_date is not None:
        event.event_date = payload.event_date
    if payload.start_time is not None:
        event.start_time = payload.start_time
    if payload.end_time is not None:
        event.end_time = payload.end_time

    db.commit()
    db.refresh(event)
    return _event_to_out(event)


@router.post("/events/{event_id}/generate-slots")
def generate_ptm_slots(
    event_id: int,
    payload: s.GenerateSlotsIn,
    db: Session = Depends(get_db),
    user: m.User = Depends(require_roles(*ADMIN_ROLES)),
):
    """Auto-generate 15-minute 1-on-1 meeting slots for faculty members."""
    event = get_or_404(db, m.PTMEvent, event_id)
    if user.role != m.Role.super_admin.value and event.branch_id != user.branch_id:
        raise HTTPException(status_code=403, detail="Cannot generate slots for another branch")

    # Find faculty in this branch
    fac_stmt = select(m.User).where(
        m.User.branch_id == event.branch_id,
        m.User.role == m.Role.faculty.value,
        m.User.is_active == True,
    )
    if payload.faculty_ids:
        fac_stmt = fac_stmt.where(m.User.id.in_(payload.faculty_ids))

    faculty_members = db.scalars(fac_stmt).all()
    if not faculty_members:
        raise HTTPException(status_code=400, detail="No active faculty found for this branch")

    start_m = _parse_time(event.start_time)
    end_m = _parse_time(event.end_time)
    duration = event.slot_duration_minutes

    # Existing slots for idempotency
    existing_slots = set(
        db.execute(
            select(m.PTMSlot.faculty_id, m.PTMSlot.start_time).where(
                m.PTMSlot.event_id == event.id
            )
        ).all()
    )

    created_count = 0
    for idx, fac in enumerate(faculty_members):
        room = f"{payload.room_prefix} {idx + 1}"
        curr = start_m
        while curr + duration <= end_m:
            s_time = _fmt_time(curr)
            e_time = _fmt_time(curr + duration)

            if (fac.id, s_time) not in existing_slots:
                slot = m.PTMSlot(
                    event_id=event.id,
                    branch_id=event.branch_id,
                    faculty_id=fac.id,
                    student_id=None,
                    slot_date=event.event_date,
                    start_time=s_time,
                    end_time=e_time,
                    room_name=room,
                    status="available",
                )
                db.add(slot)
                created_count += 1
                existing_slots.add((fac.id, s_time))

            curr += duration

    db.commit()
    return {
        "event_id": event.id,
        "faculty_count": len(faculty_members),
        "created_slots": created_count,
        "slot_duration_minutes": duration,
    }


@router.get("/events/{event_id}/slots", response_model=List[s.PTMSlotOut])
def list_ptm_slots(
    event_id: int,
    faculty_id: Optional[int] = Query(None),
    status_filter: Optional[str] = Query(None, alias="status"),
    db: Session = Depends(get_db),
    user: m.User = Depends(get_current_user),
):
    """List meeting slots for an event, optionally filtered by faculty or status."""
    event = get_or_404(db, m.PTMEvent, event_id)
    if user.role != m.Role.super_admin.value and event.branch_id != user.branch_id:
        raise HTTPException(status_code=403, detail="Cannot view slots from another branch")

    stmt = select(m.PTMSlot).where(m.PTMSlot.event_id == event_id).order_by(m.PTMSlot.start_time.asc())

    if faculty_id:
        stmt = stmt.where(m.PTMSlot.faculty_id == faculty_id)
    if status_filter:
        stmt = stmt.where(m.PTMSlot.status == status_filter)

    slots = db.scalars(stmt).all()
    fac_map = dict(db.execute(select(m.FacultyProfile.user_id, m.FacultyProfile.subjects)).all())
    return [_slot_to_out(sl, fac_map.get(sl.faculty_id, "CBSE")) for sl in slots]


@router.post("/slots/{slot_id}/book", response_model=s.PTMSlotOut)
def book_ptm_slot(
    slot_id: int,
    payload: s.PTMSlotBookIn,
    db: Session = Depends(get_db),
    user: m.User = Depends(get_current_user),
):
    """Parent or Student books an available 15-minute slot with a faculty member."""
    slot = get_or_404(db, m.PTMSlot, slot_id)
    if slot.status != "available":
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"This slot is already {slot.status}. Please choose another time.",
        )

    # Determine student profile
    if user.role in (m.Role.student.value, m.Role.parent.value):
        sp = student_profile_for(db, user)
        if not sp:
            raise HTTPException(status_code=403, detail="Student profile not found")
        student_id = sp.id
        parent_name = payload.parent_name or (user.full_name if user.role == PARENT else sp.guardian_name)
        parent_phone = payload.parent_phone or (user.phone if user.role == PARENT else sp.guardian_phone)
    else:
        # Admin booking on behalf of parent
        if not payload.student_id:
            raise HTTPException(status_code=400, detail="student_id is required for admin booking")
        student_id = payload.student_id
        sp = get_or_404(db, m.StudentProfile, student_id)
        parent_name = payload.parent_name or sp.guardian_name
        parent_phone = payload.parent_phone or sp.guardian_phone

    # Prevent duplicate booking: 1 meeting per student with the same faculty in the same event
    existing = db.scalar(
        select(m.PTMSlot).where(
            m.PTMSlot.event_id == slot.event_id,
            m.PTMSlot.faculty_id == slot.faculty_id,
            m.PTMSlot.student_id == student_id,
            m.PTMSlot.status.in_(["booked", "completed"]),
        )
    )
    if existing:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="You already have a booked meeting slot with this faculty for this PTM event.",
        )

    # Update slot
    slot.student_id = student_id
    slot.status = "booked"
    slot.parent_name = parent_name
    slot.parent_phone = parent_phone
    slot.parent_notes = payload.parent_notes.strip() if payload.parent_notes else ""
    slot.booked_at = datetime.now(timezone.utc)

    db.commit()
    db.refresh(slot)
    subject = db.scalar(select(m.FacultyProfile.subjects).where(m.FacultyProfile.user_id == slot.faculty_id)) or "CBSE"
    return _slot_to_out(slot, subject)


@router.post("/slots/{slot_id}/cancel", response_model=s.PTMSlotOut)
def cancel_ptm_slot(
    slot_id: int,
    db: Session = Depends(get_db),
    user: m.User = Depends(get_current_user),
):
    """Cancel booking and release slot back to 'available'."""
    slot = get_or_404(db, m.PTMSlot, slot_id)
    if slot.status != "booked":
        raise HTTPException(status_code=400, detail="Only booked slots can be cancelled")

    # If student or parent, verify they own the booking
    if user.role in (m.Role.student.value, m.Role.parent.value):
        sp = student_profile_for(db, user)
        if not sp or slot.student_id != sp.id:
            raise HTTPException(status_code=403, detail="Cannot cancel another student's appointment")
    elif user.role not in ADMIN_ROLES and user.id != slot.faculty_id:
        raise HTTPException(status_code=403, detail="Unauthorized to cancel this appointment")

    slot.student_id = None
    slot.status = "available"
    slot.parent_name = None
    slot.parent_phone = None
    slot.parent_notes = None
    slot.booked_at = None

    db.commit()
    db.refresh(slot)
    subject = db.scalar(select(m.FacultyProfile.subjects).where(m.FacultyProfile.user_id == slot.faculty_id)) or "CBSE"
    return _slot_to_out(slot, subject)


@router.patch("/slots/{slot_id}/remarks", response_model=s.PTMSlotOut)
def log_faculty_remarks(
    slot_id: int,
    payload: s.PTMSlotRemarksIn,
    db: Session = Depends(get_db),
    user: m.User = Depends(get_current_user),
):
    """Faculty logs discussion notes, guidance, and marks meeting completed."""
    slot = get_or_404(db, m.PTMSlot, slot_id)
    if user.role != m.Role.faculty.value and user.role not in ADMIN_ROLES:
        raise HTTPException(status_code=403, detail="Only faculty or admin can log discussion remarks")

    if user.role == m.Role.faculty.value and slot.faculty_id != user.id:
        raise HTTPException(status_code=403, detail="Cannot log remarks for another faculty's meeting")

    slot.faculty_remarks = payload.faculty_remarks.strip()
    slot.status = payload.status

    db.commit()
    db.refresh(slot)
    subject = db.scalar(select(m.FacultyProfile.subjects).where(m.FacultyProfile.user_id == slot.faculty_id)) or "CBSE"
    return _slot_to_out(slot, subject)


@router.get("/slots/{slot_id}/consultation", response_model=s.PTMConsultationRecordOut)
def get_ptm_slot_consultation(
    slot_id: int,
    db: Session = Depends(get_db),
    user: m.User = Depends(get_current_user),
):
    """Fetch structured consultation minutes and action items for a PTM slot."""
    slot = get_or_404(db, m.PTMSlot, slot_id)

    if user.role in (STUDENT, PARENT):
        sp = student_profile_for(db, user)
        if not sp or slot.student_id != sp.id:
            raise HTTPException(status_code=403, detail="Cannot access another student's consultation")
    elif user.role == FACULTY:
        if slot.faculty_id != user.id:
            raise HTTPException(status_code=403, detail="Cannot access another faculty's consultation minutes")
    elif user.role not in ADMIN_ROLES or (user.role != m.Role.super_admin.value and slot.branch_id != user.branch_id):
        raise HTTPException(status_code=403, detail="Unauthorized to view consultation")

    subject = db.scalar(select(m.FacultyProfile.subjects).where(m.FacultyProfile.user_id == slot.faculty_id)) or "CBSE"
    return _slot_to_consultation_out(slot, subject)


@router.put("/slots/{slot_id}/consultation", response_model=s.PTMConsultationRecordOut)
def save_ptm_slot_consultation(
    slot_id: int,
    payload: s.PTMConsultationMinutesIn,
    db: Session = Depends(get_db),
    user: m.User = Depends(get_current_user),
):
    """Faculty or Admin logs comprehensive consultation minutes, action items, and follow-up plan."""
    slot = get_or_404(db, m.PTMSlot, slot_id)
    if user.role != FACULTY and user.role not in ADMIN_ROLES:
        raise HTTPException(status_code=403, detail="Only faculty or admin can record consultation")
    if user.role == FACULTY and slot.faculty_id != user.id:
        raise HTTPException(status_code=403, detail="Cannot edit another faculty's consultation")
    if not slot.student_id:
        raise HTTPException(status_code=400, detail="Consultation can only be recorded for booked slots")

    slot.faculty_remarks = payload.faculty_remarks.strip() if payload.faculty_remarks else ""
    slot.strengths = payload.strengths.strip() if payload.strengths else None
    slot.areas_of_improvement = payload.areas_of_improvement.strip() if payload.areas_of_improvement else None
    slot.parent_commitments = payload.parent_commitments.strip() if payload.parent_commitments else None
    slot.follow_up_date = payload.follow_up_date
    slot.alignment_rating = payload.alignment_rating
    slot.status = payload.status

    if payload.action_items:
        for act_in in payload.action_items:
            act = m.PTMActionItem(
                slot_id=slot.id,
                student_id=slot.student_id,
                faculty_id=slot.faculty_id,
                branch_id=slot.branch_id,
                title=act_in.title.strip(),
                description=act_in.description.strip() if act_in.description else "",
                category=act_in.category,
                assigned_to=act_in.assigned_to,
                priority=act_in.priority,
                due_date=act_in.due_date,
                status="pending",
            )
            db.add(act)

    db.commit()
    db.refresh(slot)
    subject = db.scalar(select(m.FacultyProfile.subjects).where(m.FacultyProfile.user_id == slot.faculty_id)) or "CBSE"
    return _slot_to_consultation_out(slot, subject)


@router.post("/slots/{slot_id}/action-items", response_model=s.PTMActionItemOut, status_code=status.HTTP_201_CREATED)
def add_ptm_action_item(
    slot_id: int,
    payload: s.PTMActionItemIn,
    db: Session = Depends(get_db),
    user: m.User = Depends(get_current_user),
):
    """Add a specific academic / behavioral action item to a PTM consultation."""
    slot = get_or_404(db, m.PTMSlot, slot_id)
    if user.role != FACULTY and user.role not in ADMIN_ROLES:
        raise HTTPException(status_code=403, detail="Only faculty or admin can create PTM action items")
    if user.role == FACULTY and slot.faculty_id != user.id:
        raise HTTPException(status_code=403, detail="Cannot assign action items for another faculty")
    if not slot.student_id:
        raise HTTPException(status_code=400, detail="Slot must be booked with a student to create action items")

    act = m.PTMActionItem(
        slot_id=slot.id,
        student_id=slot.student_id,
        faculty_id=slot.faculty_id,
        branch_id=slot.branch_id,
        title=payload.title.strip(),
        description=payload.description.strip() if payload.description else "",
        category=payload.category,
        assigned_to=payload.assigned_to,
        priority=payload.priority,
        due_date=payload.due_date,
        status="pending",
    )
    db.add(act)
    db.commit()
    db.refresh(act)
    return _action_item_to_out(act)


@router.patch("/action-items/{item_id}", response_model=s.PTMActionItemOut)
def update_ptm_action_item(
    item_id: int,
    payload: s.PTMActionItemPatch,
    db: Session = Depends(get_db),
    user: m.User = Depends(get_current_user),
):
    """Update action item status (e.g. completed, in_progress) or details."""
    act = get_or_404(db, m.PTMActionItem, item_id)

    if user.role in (STUDENT, PARENT):
        sp = student_profile_for(db, user)
        if not sp or act.student_id != sp.id:
            raise HTTPException(status_code=403, detail="Cannot update another student's action item")
        if payload.status is not None:
            act.status = payload.status
            if payload.status == "completed":
                act.completed_at = datetime.now(timezone.utc)
            else:
                act.completed_at = None
        if payload.completion_remarks is not None:
            act.completion_remarks = payload.completion_remarks.strip()
    else:
        if payload.title is not None:
            act.title = payload.title.strip()
        if payload.description is not None:
            act.description = payload.description.strip()
        if payload.category is not None:
            act.category = payload.category
        if payload.assigned_to is not None:
            act.assigned_to = payload.assigned_to
        if payload.priority is not None:
            act.priority = payload.priority
        if payload.due_date is not None:
            act.due_date = payload.due_date
        if payload.status is not None:
            act.status = payload.status
            if payload.status == "completed":
                act.completed_at = datetime.now(timezone.utc)
            else:
                act.completed_at = None
        if payload.completion_remarks is not None:
            act.completion_remarks = payload.completion_remarks.strip()

    db.commit()
    db.refresh(act)
    return _action_item_to_out(act)


@router.delete("/action-items/{item_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_ptm_action_item(
    item_id: int,
    db: Session = Depends(get_db),
    user: m.User = Depends(get_current_user),
):
    """Delete a PTM action item."""
    act = get_or_404(db, m.PTMActionItem, item_id)
    if user.role != FACULTY and user.role not in ADMIN_ROLES:
        raise HTTPException(status_code=403, detail="Unauthorized")
    if user.role == FACULTY and act.faculty_id != user.id:
        raise HTTPException(status_code=403, detail="Unauthorized")

    db.delete(act)
    db.commit()


@router.get("/action-items", response_model=List[s.PTMActionItemOut])
def list_ptm_action_items(
    student_id: Optional[int] = Query(None),
    faculty_id: Optional[int] = Query(None),
    slot_id: Optional[int] = Query(None),
    status_filter: Optional[str] = Query(None, alias="status"),
    priority_filter: Optional[str] = Query(None, alias="priority"),
    assigned_to: Optional[str] = Query(None),
    db: Session = Depends(get_db),
    user: m.User = Depends(get_current_user),
):
    """List PTM action items with filtering options."""
    stmt = select(m.PTMActionItem).order_by(
        m.PTMActionItem.status.asc(),
        m.PTMActionItem.due_date.asc().nulls_last(),
        m.PTMActionItem.id.desc(),
    )

    if user.role in (STUDENT, PARENT):
        sp = student_profile_for(db, user)
        if not sp:
            return []
        stmt = stmt.where(m.PTMActionItem.student_id == sp.id)
    elif user.role == FACULTY:
        if faculty_id:
            stmt = stmt.where(m.PTMActionItem.faculty_id == faculty_id)
        else:
            stmt = stmt.where(m.PTMActionItem.faculty_id == user.id)
    elif user.role in ADMIN_ROLES:
        if user.role != m.Role.super_admin.value:
            stmt = stmt.where(m.PTMActionItem.branch_id == user.branch_id)
        if faculty_id:
            stmt = stmt.where(m.PTMActionItem.faculty_id == faculty_id)

    if student_id:
        stmt = stmt.where(m.PTMActionItem.student_id == student_id)
    if slot_id:
        stmt = stmt.where(m.PTMActionItem.slot_id == slot_id)
    if status_filter:
        if status_filter == "pending":
            stmt = stmt.where(m.PTMActionItem.status.in_(["pending", "in_progress"]))
        else:
            stmt = stmt.where(m.PTMActionItem.status == status_filter)
    if priority_filter:
        stmt = stmt.where(m.PTMActionItem.priority == priority_filter)
    if assigned_to:
        stmt = stmt.where(m.PTMActionItem.assigned_to == assigned_to)

    items = db.scalars(stmt).all()
    return [_action_item_to_out(it) for it in items]


@router.get("/my-action-items", response_model=List[s.PTMActionItemOut])
def get_my_action_items(
    db: Session = Depends(get_db),
    user: m.User = Depends(get_current_user),
):
    """Fetch action items relevant to current logged-in user."""
    stmt = select(m.PTMActionItem).order_by(
        m.PTMActionItem.status.asc(),
        m.PTMActionItem.due_date.asc().nulls_last(),
        m.PTMActionItem.id.desc(),
    )

    if user.role in (STUDENT, PARENT):
        sp = student_profile_for(db, user)
        if not sp:
            return []
        stmt = stmt.where(m.PTMActionItem.student_id == sp.id)
    elif user.role == FACULTY:
        stmt = stmt.where(m.PTMActionItem.faculty_id == user.id)
    elif user.role in ADMIN_ROLES:
        if user.role != m.Role.super_admin.value:
            stmt = stmt.where(m.PTMActionItem.branch_id == user.branch_id)

    items = db.scalars(stmt).all()
    return [_action_item_to_out(it) for it in items]


@router.get("/my-appointments", response_model=List[s.PTMSlotOut])
def get_my_appointments(
    db: Session = Depends(get_db),
    user: m.User = Depends(get_current_user),
):
    """Get appointments for the current user (Student's bookings or Faculty's schedule)."""
    stmt = select(m.PTMSlot).order_by(m.PTMSlot.slot_date.asc(), m.PTMSlot.start_time.asc())

    if user.role in (m.Role.student.value, m.Role.parent.value):
        sp = student_profile_for(db, user)
        if not sp:
            return []
        stmt = stmt.where(m.PTMSlot.student_id == sp.id, m.PTMSlot.status.in_(["booked", "completed"]))
    elif user.role == m.Role.faculty.value:
        stmt = stmt.where(m.PTMSlot.faculty_id == user.id, m.PTMSlot.status.in_(["booked", "completed"]))
    elif user.role in ADMIN_ROLES:
        if user.role != m.Role.super_admin.value:
            stmt = stmt.where(m.PTMSlot.branch_id == user.branch_id)
        stmt = stmt.where(m.PTMSlot.status.in_(["booked", "completed"]))

    slots = db.scalars(stmt).all()
    fac_map = dict(db.execute(select(m.FacultyProfile.user_id, m.FacultyProfile.subjects)).all())
    return [_slot_to_out(sl, fac_map.get(sl.faculty_id, "CBSE")) for sl in slots]


# ---- Automated WhatsApp PTM Appointment Reminders -----------------------
def _clean_phone(phone: Optional[str]) -> str:
    if not phone:
        return ""
    digits = "".join(ch for ch in str(phone) if ch.isdigit())
    if len(digits) == 10:
        return f"91{digits}"
    return digits


def _build_ptm_reminder(slot: m.PTMSlot, subject: str) -> s.PTMReminderOut:
    sp = slot.student
    s_name = sp.user.full_name if (sp and sp.user) else (slot.student_name or "Student")
    adm_no = sp.admission_no if sp else ""
    c_level = sp.class_level if sp else ""
    p_name = slot.parent_name or (sp.guardian_name if sp else "Parent")
    p_phone = slot.parent_phone or (sp.guardian_phone if sp else "")
    clean_p = _clean_phone(p_phone)
    date_str = slot.slot_date.strftime("%A, %d %b %Y")
    b_name = slot.branch.name if slot.branch else "Study Circle"
    b_phone = slot.branch.phone if slot.branch else "+91 98250 11001"
    b_addr = slot.branch.address if slot.branch else "Surat, Gujarat"
    f_name = slot.faculty.full_name if slot.faculty else "Subject Faculty"
    notes_str = f'\n📝 *Your Discussion Agenda*: "{slot.parent_notes}"' if slot.parent_notes else ""

    msg = (
        f"Dear {p_name},\n\n"
        f"Greetings from *Study Circle ({b_name})*!\n"
        f"This is an official appointment reminder for the upcoming *Parent-Teacher Meeting (PTM)* for your ward *{s_name}* (Class {c_level}th CBSE • Adm No: *{adm_no}*):\n\n"
        f"📅 *Date*: {date_str}\n"
        f"⏰ *Consultation Slot*: *{slot.start_time} — {slot.end_time}* (15 Minutes)\n"
        f"👨‍🏫 *Faculty / Subject*: *{f_name}* ({subject})\n"
        f"📍 *Venue / Desk*: *{slot.room_name}* ({b_name} Campus)\n"
        f"{notes_str}\n\n"
        f"Please arrive 5 minutes prior to your designated time slot to ensure seamless consultation.\n\n"
        f"For directions or urgent rescheduling, contact our branch desk at {b_phone} ({b_addr}).\n\n"
        f"Warm regards,\n"
        f"Study Circle Academic Administration"
    )

    wa_url = (
        f"https://api.whatsapp.com/send?phone={clean_p}&text={urllib.parse.quote(msg)}"
        if clean_p
        else f"https://api.whatsapp.com/send?text={urllib.parse.quote(msg)}"
    )

    return s.PTMReminderOut(
        slot_id=slot.id,
        event_id=slot.event_id,
        event_title=slot.event.title if slot.event else "PTM Conference",
        branch_id=slot.branch_id,
        branch_name=b_name,
        student_id=slot.student_id or 0,
        student_name=s_name,
        admission_no=adm_no,
        class_level=c_level,
        parent_name=p_name,
        parent_phone=p_phone,
        faculty_name=f_name,
        faculty_subject=subject,
        slot_date=slot.slot_date,
        start_time=slot.start_time,
        end_time=slot.end_time,
        room_name=slot.room_name,
        parent_notes=slot.parent_notes,
        message_text=msg,
        whatsapp_url=wa_url,
        reminder_sent_at=slot.reminder_sent_at,
    )


@router.get("/events/{event_id}/reminders", response_model=List[s.PTMReminderOut])
def list_ptm_event_reminders(
    event_id: int,
    db: Session = Depends(get_db),
    user: m.User = Depends(require_roles(*ADMIN_ROLES, FACULTY)),
):
    """List automated 24h WhatsApp reminders for booked PTM slots in an event."""
    event = get_or_404(db, m.PTMEvent, event_id)
    if user.role != m.Role.super_admin.value and event.branch_id != user.branch_id:
        raise HTTPException(status_code=403, detail="Cannot access reminders for another branch")

    stmt = select(m.PTMSlot).where(
        m.PTMSlot.event_id == event_id,
        m.PTMSlot.status.in_(["booked", "completed"]),
    ).order_by(m.PTMSlot.start_time.asc())

    if user.role == FACULTY:
        stmt = stmt.where(m.PTMSlot.faculty_id == user.id)

    slots = db.scalars(stmt).all()
    fac_map = dict(db.execute(select(m.FacultyProfile.user_id, m.FacultyProfile.subjects)).all())
    return [_build_ptm_reminder(sl, fac_map.get(sl.faculty_id, "CBSE")) for sl in slots]


@router.post("/slots/{slot_id}/send-reminder", response_model=s.PTMReminderOut)
def send_single_ptm_reminder(
    slot_id: int,
    db: Session = Depends(get_db),
    user: m.User = Depends(require_roles(*ADMIN_ROLES, FACULTY)),
):
    """Trigger / Mark WhatsApp appointment reminder dispatched for a slot."""
    slot = get_or_404(db, m.PTMSlot, slot_id)
    if slot.status not in ("booked", "completed"):
        raise HTTPException(status_code=400, detail="Reminders can only be dispatched for booked slots")

    if user.role != m.Role.super_admin.value and slot.branch_id != user.branch_id:
        raise HTTPException(status_code=403, detail="Unauthorized for another branch")

    slot.reminder_sent_at = datetime.now(timezone.utc)
    db.commit()
    db.refresh(slot)

    subject = db.scalar(select(m.FacultyProfile.subjects).where(m.FacultyProfile.user_id == slot.faculty_id)) or "CBSE"
    return _build_ptm_reminder(slot, subject)


@router.post("/events/{event_id}/broadcast-reminders", response_model=s.BroadcastRemindersOut)
def broadcast_ptm_event_reminders(
    event_id: int,
    force_all: bool = Query(False),
    db: Session = Depends(get_db),
    user: m.User = Depends(require_roles(*ADMIN_ROLES)),
):
    """Batch dispatch 24h WhatsApp reminders to all booked parents for the PTM event."""
    event = get_or_404(db, m.PTMEvent, event_id)
    if user.role != m.Role.super_admin.value and event.branch_id != user.branch_id:
        raise HTTPException(status_code=403, detail="Unauthorized for another branch")

    stmt = select(m.PTMSlot).where(
        m.PTMSlot.event_id == event_id,
        m.PTMSlot.status.in_(["booked", "completed"]),
    )
    if not force_all:
        stmt = stmt.where(m.PTMSlot.reminder_sent_at.is_(None))

    slots_to_remind = db.scalars(stmt).all()
    now_ts = datetime.now(timezone.utc)

    for sl in slots_to_remind:
        sl.reminder_sent_at = now_ts
    db.commit()

    all_booked = db.scalars(
        select(m.PTMSlot).where(
            m.PTMSlot.event_id == event_id,
            m.PTMSlot.status.in_(["booked", "completed"]),
        ).order_by(m.PTMSlot.start_time.asc())
    ).all()

    fac_map = dict(db.execute(select(m.FacultyProfile.user_id, m.FacultyProfile.subjects)).all())
    reminder_list = [_build_ptm_reminder(sl, fac_map.get(sl.faculty_id, "CBSE")) for sl in all_booked]

    return s.BroadcastRemindersOut(
        event_id=event.id,
        event_title=event.title,
        total_booked=len(all_booked),
        reminders_dispatched=len(slots_to_remind),
        reminders=reminder_list,
    )


def _build_ptm_summary(slot: m.PTMSlot, subject: str) -> s.PTMConsultationSummaryDispatchOut:
    sp = slot.student
    s_name = sp.user.full_name if (sp and sp.user) else (slot.parent_name or "Student")
    adm_no = sp.admission_no if sp else ""
    c_level = sp.class_level if sp else ""
    p_name = slot.parent_name or (sp.guardian_name if sp else "Parent")
    p_phone = slot.parent_phone or (sp.guardian_phone if sp else "")
    clean_p = _clean_phone(p_phone)
    date_str = slot.slot_date.strftime("%d %b %Y")
    b_name = slot.branch.name if slot.branch else "Study Circle"
    f_name = slot.faculty.full_name if slot.faculty else "Subject Faculty"

    lines = [
        f"Dear {p_name},",
        "",
        f"Thank you for attending today's *Parent-Teacher Consultation* at *Study Circle ({b_name})*.",
        f"Here is the official consultation summary and academic action plan for *{s_name}* (Class {c_level}th CBSE • Adm: *{adm_no}*):",
        "",
        f"👨‍🏫 *Faculty / Subject*: {f_name} ({subject})",
        f"📅 *Date & Slot*: {date_str} ({slot.start_time} — {slot.end_time})",
    ]

    if slot.strengths:
        lines.append(f"\n🌟 *Key Strengths*: {slot.strengths.strip()}")
    if slot.areas_of_improvement:
        lines.append(f"\n🎯 *Areas for Focus*: {slot.areas_of_improvement.strip()}")
    if slot.faculty_remarks:
        lines.append(f"\n📝 *Faculty Guidance*: {slot.faculty_remarks.strip()}")
    if slot.parent_commitments:
        lines.append(f"\n🤝 *Home Support Commitment*: {slot.parent_commitments.strip()}")

    action_items = slot.action_items or []
    if action_items:
        lines.append("\n✅ *Agreed Action Items & Targets*:")
        for idx, act in enumerate(action_items, 1):
            due = f" (Target: {act.due_date.strftime('%d %b')})" if act.due_date else ""
            lines.append(f"{idx}. [{act.priority.upper()}] {act.title}{due} — *Assigned to: {act.assigned_to.title()}*")

    if slot.follow_up_date:
        lines.append(f"\n🗓️ *Next Progress Review Date*: {slot.follow_up_date.strftime('%A, %d %b %Y')}")

    lines.extend([
        "",
        "Together we will ensure academic excellence and steady board exam preparation!",
        "",
        "Warm regards,",
        f"Study Circle Surat ({b_name})",
    ])

    msg = "\n".join(lines)
    wa_url = (
        f"https://api.whatsapp.com/send?phone={clean_p}&text={urllib.parse.quote(msg)}"
        if clean_p
        else f"https://api.whatsapp.com/send?text={urllib.parse.quote(msg)}"
    )

    return s.PTMConsultationSummaryDispatchOut(
        slot_id=slot.id,
        student_name=s_name,
        admission_no=adm_no,
        parent_name=p_name,
        parent_phone=p_phone,
        message_text=msg,
        whatsapp_url=wa_url,
        summary_sent_at=slot.summary_sent_at,
    )


@router.get("/slots/{slot_id}/summary-dispatch", response_model=s.PTMConsultationSummaryDispatchOut)
def get_ptm_slot_summary_dispatch(
    slot_id: int,
    db: Session = Depends(get_db),
    user: m.User = Depends(require_roles(*ADMIN_ROLES, FACULTY)),
):
    """Generate official consultation summary text and WhatsApp URL for parent dispatch."""
    slot = get_or_404(db, m.PTMSlot, slot_id)
    if user.role != m.Role.super_admin.value and slot.branch_id != user.branch_id:
        raise HTTPException(status_code=403, detail="Unauthorized")
    if user.role == FACULTY and slot.faculty_id != user.id:
        raise HTTPException(status_code=403, detail="Unauthorized")

    subject = db.scalar(select(m.FacultyProfile.subjects).where(m.FacultyProfile.user_id == slot.faculty_id)) or "CBSE"
    return _build_ptm_summary(slot, subject)


@router.post("/slots/{slot_id}/send-summary", response_model=s.PTMConsultationSummaryDispatchOut)
def send_ptm_slot_summary(
    slot_id: int,
    db: Session = Depends(get_db),
    user: m.User = Depends(require_roles(*ADMIN_ROLES, FACULTY)),
):
    """Mark consultation summary dispatched to parent."""
    slot = get_or_404(db, m.PTMSlot, slot_id)
    if user.role != m.Role.super_admin.value and slot.branch_id != user.branch_id:
        raise HTTPException(status_code=403, detail="Unauthorized")
    if user.role == FACULTY and slot.faculty_id != user.id:
        raise HTTPException(status_code=403, detail="Unauthorized")

    slot.summary_sent_at = datetime.now(timezone.utc)
    db.commit()
    db.refresh(slot)

    subject = db.scalar(select(m.FacultyProfile.subjects).where(m.FacultyProfile.user_id == slot.faculty_id)) or "CBSE"
    return _build_ptm_summary(slot, subject)

