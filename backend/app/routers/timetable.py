from __future__ import annotations

from typing import List, Optional

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from .. import models as m
from .. import schemas as s
from ..database import get_db
from ..deps import ADMIN_ROLES, ensure_branch, get_current_user, read_branch, require_roles
from ..services import faculty_profile_for, get_or_404, student_profile_for
from .batches import load_batch

router = APIRouter(prefix="/timetable", tags=["timetable"])
FACULTY = m.Role.faculty.value
STUDENT = m.Role.student.value
PARENT = m.Role.parent.value

DAYS_ORDER = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"]

DEFAULT_BRANCH_ROOMS = {
    "CLT": ["Room 101 (Senior Science)", "Room 102 (Commerce Hall)", "Room 103 (CBSE Foundation)", "Room 104 (Physics Gallery)"],
    "ADJ": ["Room 201 (Commerce Elite)", "Room 202 (CBSE Foundation)", "Room 203 (Accounts Hall)"],
    "J9": ["Commerce Studio 1", "Commerce Studio 2", "Seminar Room"],
    "VES": ["Foundation Room A", "Foundation Room B"],
    "KTG": ["Room K1 (Commerce)", "Room K2 (Foundation)", "Room K3 (Maths Gallery)"],
}


def _check_time_overlap(s1_start: str, s1_end: str, s2_start: str, s2_end: str) -> bool:
    """Returns True if time interval [s1_start, s1_end) overlaps [s2_start, s2_end)."""
    return max(s1_start, s2_start) < min(s1_end, s2_end)


def _slot_to_out(slot: m.TimetableSlot, student_count: int = 0) -> s.TimetableSlotOut:
    fac_name = None
    if slot.faculty and slot.faculty.user:
        fac_name = slot.faculty.user.full_name
    elif slot.batch and slot.batch.faculty and slot.batch.faculty.user:
        fac_name = slot.batch.faculty.user.full_name

    return s.TimetableSlotOut(
        id=slot.id,
        branch_id=slot.branch_id,
        batch_id=slot.batch_id,
        batch_name=slot.batch.name if slot.batch else "",
        class_level=slot.batch.class_level if slot.batch else "",
        subject=slot.batch.subject if slot.batch else "",
        day_of_week=slot.day_of_week,
        start_time=slot.start_time,
        end_time=slot.end_time,
        room_name=slot.room_name,
        faculty_id=slot.faculty_id or (slot.batch.faculty_id if slot.batch else None),
        faculty_name=fac_name,
        student_count=student_count,
    )


@router.get("", response_model=List[s.TimetableSlotOut])
def list_timetable_slots(
    branch_id: Optional[int] = None,
    batch_id: Optional[int] = None,
    day_of_week: Optional[str] = None,
    room_name: Optional[str] = None,
    faculty_id: Optional[int] = None,
    user: m.User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Retrieve timetable slots scoped by user role and filters."""
    q = select(m.TimetableSlot)

    if user.role in ADMIN_ROLES:
        scope = read_branch(user, branch_id)
        if scope is not None:
            q = q.where(m.TimetableSlot.branch_id == scope)
    elif user.role == FACULTY:
        fp = faculty_profile_for(db, user)
        if not fp:
            return []
        q = q.where(
            (m.TimetableSlot.faculty_id == fp.id)
            | (m.TimetableSlot.batch_id.in_(select(m.Batch.id).where(m.Batch.faculty_id == fp.id)))
        )
    elif user.role in (STUDENT, PARENT):
        sp = student_profile_for(db, user)
        if not sp:
            return []
        enrolled_batches = select(m.Enrollment.batch_id).where(m.Enrollment.student_id == sp.id)
        q = q.where(m.TimetableSlot.batch_id.in_(enrolled_batches))

    if batch_id:
        q = q.where(m.TimetableSlot.batch_id == batch_id)
    if day_of_week:
        q = q.where(m.TimetableSlot.day_of_week == day_of_week)
    if room_name:
        q = q.where(m.TimetableSlot.room_name == room_name)
    if faculty_id:
        q = q.where(m.TimetableSlot.faculty_id == faculty_id)

    slots = list(db.scalars(q))
    if not slots:
        return []

    # Get student counts per batch
    batch_ids = {s.batch_id for s in slots}
    counts = dict(
        db.execute(
            select(m.Enrollment.batch_id, func.count(m.Enrollment.id))
            .where(m.Enrollment.batch_id.in_(batch_ids))
            .group_by(m.Enrollment.batch_id)
        ).all()
    )

    # Sort in weekly schedule order (Monday to Sunday, then by start_time)
    def sort_key(s: m.TimetableSlot):
        d_idx = DAYS_ORDER.index(s.day_of_week) if s.day_of_week in DAYS_ORDER else 99
        return (d_idx, s.start_time, s.id)

    slots.sort(key=sort_key)
    return [_slot_to_out(s, counts.get(s.batch_id, 0)) for s in slots]


@router.post("", response_model=s.TimetableSlotOut, status_code=status.HTTP_201_CREATED)
def create_timetable_slot(
    body: s.TimetableSlotIn,
    user: m.User = Depends(require_roles(*ADMIN_ROLES, FACULTY)),
    db: Session = Depends(get_db),
):
    """Create a new timetable schedule slot with conflict validation."""
    batch = load_batch(db, user, body.batch_id)
    if body.start_time >= body.end_time:
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "Start time must be earlier than end_time")

    effective_faculty_id = body.faculty_id or batch.faculty_id
    room = body.room_name.strip()

    # Conflict check against existing slots in this branch on the same day
    existing_slots = list(
        db.scalars(
            select(m.TimetableSlot).where(
                m.TimetableSlot.branch_id == batch.branch_id,
                m.TimetableSlot.day_of_week == body.day_of_week,
            )
        )
    )

    for ex in existing_slots:
        if _check_time_overlap(ex.start_time, ex.end_time, body.start_time, body.end_time):
            # Check Room Conflict
            if ex.room_name.strip().lower() == room.lower():
                raise HTTPException(
                    status.HTTP_409_CONFLICT,
                    f"Room Conflict: '{room}' is already booked for {ex.batch.name} on {body.day_of_week} ({ex.start_time} - {ex.end_time})",
                )
            # Check Faculty Conflict
            ex_faculty = ex.faculty_id or (ex.batch.faculty_id if ex.batch else None)
            if effective_faculty_id and ex_faculty == effective_faculty_id:
                fac_name = "Assigned Faculty"
                if ex.faculty and ex.faculty.user:
                    fac_name = ex.faculty.user.full_name
                raise HTTPException(
                    status.HTTP_409_CONFLICT,
                    f"Faculty Conflict: {fac_name} is already teaching {ex.batch.name} on {body.day_of_week} ({ex.start_time} - {ex.end_time})",
                )

    slot = m.TimetableSlot(
        branch_id=batch.branch_id,
        batch_id=batch.id,
        faculty_id=effective_faculty_id,
        day_of_week=body.day_of_week,
        start_time=body.start_time,
        end_time=body.end_time,
        room_name=room,
    )
    db.add(slot)
    db.commit()
    db.refresh(slot)

    student_count = db.scalar(
        select(func.count(m.Enrollment.id)).where(m.Enrollment.batch_id == batch.id)
    ) or 0
    return _slot_to_out(slot, student_count)


@router.post("/check-conflict", response_model=s.TimetableConflictCheckOut)
def check_timetable_conflict(
    body: s.TimetableSlotIn,
    slot_id: Optional[int] = Query(None),
    user: m.User = Depends(require_roles(*ADMIN_ROLES, FACULTY)),
    db: Session = Depends(get_db),
):
    """Dry-run conflict check for room and faculty availability."""
    batch = load_batch(db, user, body.batch_id)
    effective_faculty_id = body.faculty_id or batch.faculty_id
    room = body.room_name.strip()
    conflicts = []

    if body.start_time >= body.end_time:
        conflicts.append("Start time must be before end time.")

    existing_slots = list(
        db.scalars(
            select(m.TimetableSlot).where(
                m.TimetableSlot.branch_id == batch.branch_id,
                m.TimetableSlot.day_of_week == body.day_of_week,
            )
        )
    )

    for ex in existing_slots:
        if slot_id and ex.id == slot_id:
            continue
        if _check_time_overlap(ex.start_time, ex.end_time, body.start_time, body.end_time):
            if ex.room_name.strip().lower() == room.lower():
                conflicts.append(
                    f"Room Conflict: '{room}' is already booked for '{ex.batch.name}' ({ex.start_time} - {ex.end_time})."
                )
            ex_faculty = ex.faculty_id or (ex.batch.faculty_id if ex.batch else None)
            if effective_faculty_id and ex_faculty == effective_faculty_id:
                fac_name = ex.faculty.user.full_name if ex.faculty and ex.faculty.user else "Assigned Faculty"
                conflicts.append(
                    f"Faculty Conflict: {fac_name} is already teaching '{ex.batch.name}' ({ex.start_time} - {ex.end_time})."
                )

    return s.TimetableConflictCheckOut(has_conflict=bool(conflicts), conflicts=conflicts)


@router.get("/rooms")
def list_branch_rooms(
    branch_id: Optional[int] = None,
    user: m.User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """List classrooms and halls allocated in this branch."""
    scope = read_branch(user, branch_id) or user.branch_id
    branch = db.get(m.Branch, scope) if scope else None

    # Get rooms currently in timetable slots
    q = select(m.TimetableSlot.room_name).distinct()
    if scope:
        q = q.where(m.TimetableSlot.branch_id == scope)
    active_rooms = list(db.scalars(q))

    defaults = DEFAULT_BRANCH_ROOMS.get(branch.code, []) if branch else []
    all_rooms = sorted(list(set(defaults + active_rooms)))
    return {"branch_code": branch.code if branch else "", "rooms": all_rooms}


@router.delete("/{slot_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_timetable_slot(
    slot_id: int,
    user: m.User = Depends(require_roles(*ADMIN_ROLES, FACULTY)),
    db: Session = Depends(get_db),
):
    """Delete a timetable slot."""
    slot = get_or_404(db, m.TimetableSlot, slot_id, "Timetable slot")
    load_batch(db, user, slot.batch_id)
    db.delete(slot)
    db.commit()
    return None
