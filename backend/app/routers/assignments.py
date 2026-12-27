from __future__ import annotations

import urllib.parse
from datetime import date
from typing import List, Optional

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy import select
from sqlalchemy.orm import Session

from .. import models as m
from .. import schemas as s
from ..database import get_db
from ..deps import ADMIN_ROLES, ensure_branch, get_current_user, read_branch, require_roles
from ..services import faculty_profile_for, get_or_404, student_profile_for
from .batches import load_batch

router = APIRouter(prefix="/assignments", tags=["assignments"])
FACULTY = m.Role.faculty.value
STUDENT = m.Role.student.value


def _clean_phone(phone: Optional[str]) -> str:
    if not phone:
        return ""
    digits = "".join(ch for ch in str(phone) if ch.isdigit())
    if len(digits) == 10:
        return f"91{digits}"
    return digits


def _sub_to_out(sub: m.AssignmentSubmission, due_date: date) -> s.AssignmentSubmissionOut:
    today = date.today()
    is_overdue = bool(due_date < today and sub.status == "pending")
    sp = sub.student
    user = sp.user if sp else None

    return s.AssignmentSubmissionOut(
        id=sub.id,
        assignment_id=sub.assignment_id,
        student_id=sub.student_id,
        student_name=user.full_name if user else "Student",
        admission_no=sp.admission_no if sp else "",
        class_level=sp.class_level if sp else "",
        guardian_name=sp.guardian_name if sp else "",
        guardian_phone=sp.guardian_phone if sp else "",
        status=sub.status,
        submitted_on=sub.submitted_on,
        marks_obtained=sub.marks_obtained,
        faculty_remarks=sub.faculty_remarks or "",
        checked_by=sub.checked_by,
        checked_on=sub.checked_on,
        is_overdue=is_overdue,
    )


def _asgn_to_out(asgn: m.Assignment, include_submissions: bool = False) -> s.AssignmentOut:
    subs = asgn.submissions or []
    total = len(subs)
    checked_count = sum(1 for s in subs if s.status == "checked")
    submitted_count = sum(1 for s in subs if s.status == "submitted")
    late_count = sum(1 for s in subs if s.status == "late")
    pending_count = sum(1 for s in subs if s.status == "pending")
    done = checked_count + submitted_count + late_count

    comp_rate = round((done / total * 100.0), 1) if total > 0 else 0.0
    is_past_due = bool(asgn.due_date < date.today() and pending_count > 0)

    sub_outs = [_sub_to_out(s, asgn.due_date) for s in subs] if include_submissions else None

    return s.AssignmentOut(
        id=asgn.id,
        branch_id=asgn.branch_id,
        batch_id=asgn.batch_id,
        batch_name=asgn.batch.name if asgn.batch else "",
        class_level=asgn.batch.class_level if asgn.batch else "",
        chapter_id=asgn.chapter_id,
        chapter_title=asgn.chapter.chapter_title if asgn.chapter else None,
        title=asgn.title,
        assignment_type=asgn.assignment_type,
        subject=asgn.subject,
        assigned_date=asgn.assigned_date,
        due_date=asgn.due_date,
        max_marks=asgn.max_marks,
        instructions=asgn.instructions or "",
        total_students=total,
        submitted_count=submitted_count,
        checked_count=checked_count,
        pending_count=pending_count,
        late_count=late_count,
        completion_rate=comp_rate,
        is_past_due=is_past_due,
        submissions=sub_outs,
    )


def _build_missing_hw_alert(
    asgn: m.Assignment,
    sub: m.AssignmentSubmission,
    branch: m.Branch,
) -> s.MissingHomeworkAlertOut:
    sp = sub.student
    g_name = sp.guardian_name or "Parent"
    s_name = sp.user.full_name if sp.user else "Student"
    adm_no = sp.admission_no or ""
    b_name = branch.name or "Study Circle"
    b_phone = branch.phone or "+91 98250 11001"
    clean_p = _clean_phone(sp.guardian_phone)
    due_str = asgn.due_date.strftime("%d %b %Y")
    type_label = asgn.assignment_type.replace("_", " ").upper()

    msg = (
        f"Dear {g_name},\n\n"
        f"Greetings from Study Circle ({b_name})!\n"
        f"This is an official homework notification regarding your ward *{s_name}* (Class {sp.class_level} CBSE • Adm No: *{adm_no}*):\n\n"
        f"📚 *Subject*: {asgn.subject} ({asgn.batch.name if asgn.batch else ''})\n"
        f"📝 *Assignment*: *{asgn.title}* ({type_label})\n"
        f"⏳ *Due Date Was*: *{due_str}* (PENDING / OVERDUE)\n\n"
        f"Our records indicate that this daily practice problem / NCERT homework has NOT been submitted yet. Regular homework practice is critical for CBSE board performance.\n\n"
        f"Kindly ensure your ward completes the assignment notebook and brings it to the next lecture.\n\n"
        f"For questions regarding assignments, contact our branch desk at {b_phone}.\n\n"
        f"Warm regards,\n"
        f"Study Circle Academic Desk"
    )

    wa_url = (
        f"https://api.whatsapp.com/send?phone={clean_p}&text={urllib.parse.quote(msg)}"
        if clean_p
        else f"https://api.whatsapp.com/send?text={urllib.parse.quote(msg)}"
    )

    return s.MissingHomeworkAlertOut(
        assignment_id=asgn.id,
        assignment_title=asgn.title,
        assignment_type=asgn.assignment_type,
        subject=asgn.subject,
        batch_name=asgn.batch.name if asgn.batch else "",
        due_date=asgn.due_date,
        student_id=sp.id,
        student_name=s_name,
        admission_no=adm_no,
        guardian_name=g_name,
        guardian_phone=sp.guardian_phone or "",
        branch_name=b_name,
        branch_phone=b_phone,
        formatted_message=msg,
        whatsapp_url=wa_url,
    )


# ---- Endpoints ---------------------------------------------------------

@router.get("", response_model=List[s.AssignmentOut])
def list_assignments(
    branch_id: Optional[int] = None,
    batch_id: Optional[int] = None,
    chapter_id: Optional[int] = None,
    assignment_type: Optional[str] = None,
    user: m.User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    query = select(m.Assignment).order_by(m.Assignment.due_date.desc(), m.Assignment.id.desc())

    if user.role in ADMIN_ROLES:
        scope = read_branch(user, branch_id)
        if scope is not None:
            query = query.where(m.Assignment.branch_id == scope)
    elif user.role == FACULTY:
        fp = faculty_profile_for(db, user)
        if not fp:
            return []
        query = query.join(m.Batch, m.Batch.id == m.Assignment.batch_id).where(m.Batch.faculty_id == fp.id)
    elif user.role == STUDENT:
        sp = student_profile_for(db, user)
        if not sp:
            return []
        enrolled_batch_ids = list(db.scalars(select(m.Enrollment.batch_id).where(m.Enrollment.student_id == sp.id)))
        if not enrolled_batch_ids:
            return []
        query = query.where(m.Assignment.batch_id.in_(enrolled_batch_ids))

    if batch_id:
        query = query.where(m.Assignment.batch_id == batch_id)
    if chapter_id:
        query = query.where(m.Assignment.chapter_id == chapter_id)
    if assignment_type:
        query = query.where(m.Assignment.assignment_type == assignment_type)

    assignments = list(db.scalars(query).all())
    return [_asgn_to_out(a) for a in assignments]


@router.get("/me", response_model=List[s.AssignmentOut])
def my_assignments(
    user: m.User = Depends(require_roles(STUDENT)),
    db: Session = Depends(get_db),
):
    sp = student_profile_for(db, user)
    if not sp:
        return []

    enrolled_batch_ids = list(db.scalars(select(m.Enrollment.batch_id).where(m.Enrollment.student_id == sp.id)))
    if not enrolled_batch_ids:
        return []

    assignments = list(
        db.scalars(
            select(m.Assignment)
            .where(m.Assignment.batch_id.in_(enrolled_batch_ids))
            .order_by(m.Assignment.due_date.desc())
        ).all()
    )

    out = []
    for a in assignments:
        a_out = _asgn_to_out(a, include_submissions=False)
        my_sub = next((s for s in a.submissions if s.student_id == sp.id), None)
        if my_sub:
            a_out.submissions = [_sub_to_out(my_sub, a.due_date)]
        out.append(a_out)
    return out


@router.get("/{assignment_id}", response_model=s.AssignmentOut)
def get_assignment(assignment_id: int, user: m.User = Depends(get_current_user), db: Session = Depends(get_db)):
    asgn = get_or_404(db, m.Assignment, assignment_id, "Assignment")
    if user.role in ADMIN_ROLES:
        ensure_branch(user, asgn.branch_id)
    elif user.role == FACULTY:
        fp = faculty_profile_for(db, user)
        if not fp or asgn.batch.faculty_id != fp.id:
            raise HTTPException(status.HTTP_403_FORBIDDEN, "Not your batch assignment")
    elif user.role == STUDENT:
        sp = student_profile_for(db, user)
        if not sp or not db.scalar(select(m.Enrollment.id).where(m.Enrollment.batch_id == asgn.batch_id, m.Enrollment.student_id == sp.id)):
            raise HTTPException(status.HTTP_403_FORBIDDEN, "Not enrolled in this batch")
    return _asgn_to_out(asgn, include_submissions=True)


@router.post("", response_model=s.AssignmentOut, status_code=201)
def create_assignment(
    body: s.AssignmentIn,
    user: m.User = Depends(require_roles(*ADMIN_ROLES, FACULTY)),
    db: Session = Depends(get_db),
):
    batch = load_batch(db, user, body.batch_id)

    asgn = m.Assignment(
        branch_id=batch.branch_id,
        batch_id=batch.id,
        chapter_id=body.chapter_id,
        title=body.title.strip(),
        assignment_type=body.assignment_type,
        subject=body.subject.strip(),
        assigned_date=body.assigned_date,
        due_date=body.due_date,
        max_marks=body.max_marks,
        instructions=(body.instructions or "").strip(),
        created_by=user.id,
    )
    db.add(asgn)
    db.flush()

    # Automatically create pending submission entries for all enrolled students
    enrolled_student_ids = list(
        db.scalars(select(m.Enrollment.student_id).where(m.Enrollment.batch_id == batch.id))
    )
    for sid in enrolled_student_ids:
        sub = m.AssignmentSubmission(
            branch_id=batch.branch_id,
            assignment_id=asgn.id,
            student_id=sid,
            status="pending",
        )
        db.add(sub)

    db.commit()
    db.refresh(asgn)
    return _asgn_to_out(asgn, include_submissions=True)


@router.patch("/{assignment_id}", response_model=s.AssignmentOut)
def update_assignment(
    assignment_id: int,
    body: s.AssignmentPatch,
    user: m.User = Depends(require_roles(*ADMIN_ROLES, FACULTY)),
    db: Session = Depends(get_db),
):
    asgn = get_or_404(db, m.Assignment, assignment_id, "Assignment")
    if user.role == FACULTY:
        fp = faculty_profile_for(db, user)
        if not fp or asgn.batch.faculty_id != fp.id:
            raise HTTPException(status.HTTP_403_FORBIDDEN, "Not allowed to edit another batch assignment")
    else:
        ensure_branch(user, asgn.branch_id)

    patch_data = body.model_dump(exclude_unset=True)
    for k, v in patch_data.items():
        setattr(asgn, k, v)

    db.commit()
    db.refresh(asgn)
    return _asgn_to_out(asgn, include_submissions=True)


@router.delete("/{assignment_id}", status_code=204)
def delete_assignment(
    assignment_id: int,
    user: m.User = Depends(require_roles(*ADMIN_ROLES, FACULTY)),
    db: Session = Depends(get_db),
):
    asgn = get_or_404(db, m.Assignment, assignment_id, "Assignment")
    if user.role == FACULTY:
        fp = faculty_profile_for(db, user)
        if not fp or asgn.batch.faculty_id != fp.id:
            raise HTTPException(status.HTTP_403_FORBIDDEN, "Not allowed to delete another batch assignment")
    else:
        ensure_branch(user, asgn.branch_id)

    db.delete(asgn)
    db.commit()
    return None


@router.post("/{assignment_id}/submissions", response_model=s.AssignmentOut)
def bulk_check_submissions(
    assignment_id: int,
    body: s.BulkCheckSubmissionsIn,
    user: m.User = Depends(require_roles(*ADMIN_ROLES, FACULTY)),
    db: Session = Depends(get_db),
):
    asgn = get_or_404(db, m.Assignment, assignment_id, "Assignment")
    if user.role == FACULTY:
        fp = faculty_profile_for(db, user)
        if not fp or asgn.batch.faculty_id != fp.id:
            raise HTTPException(status.HTTP_403_FORBIDDEN, "Not your batch assignment")
    else:
        ensure_branch(user, asgn.branch_id)

    existing_subs = {s.student_id: s for s in asgn.submissions}
    today = date.today()

    for item in body.submissions:
        sub = existing_subs.get(item.student_id)
        if not sub:
            sub = m.AssignmentSubmission(
                branch_id=asgn.branch_id,
                assignment_id=asgn.id,
                student_id=item.student_id,
            )
            db.add(sub)
            existing_subs[item.student_id] = sub

        sub.status = item.status
        if item.marks_obtained is not None:
            if item.marks_obtained > asgn.max_marks:
                raise HTTPException(
                    status.HTTP_400_BAD_REQUEST,
                    f"Marks obtained ({item.marks_obtained}) cannot exceed maximum marks ({asgn.max_marks})",
                )
            sub.marks_obtained = item.marks_obtained
        if item.faculty_remarks is not None:
            sub.faculty_remarks = item.faculty_remarks.strip()

        if item.status in ("checked", "submitted"):
            sub.submitted_on = sub.submitted_on or today
        if item.status == "checked":
            sub.checked_by = user.id
            sub.checked_on = today

    db.commit()
    db.refresh(asgn)
    return _asgn_to_out(asgn, include_submissions=True)


@router.patch("/submissions/{submission_id}", response_model=s.AssignmentSubmissionOut)
def update_single_submission(
    submission_id: int,
    body: s.AssignmentSubmissionItemIn,
    user: m.User = Depends(require_roles(*ADMIN_ROLES, FACULTY)),
    db: Session = Depends(get_db),
):
    sub = get_or_404(db, m.AssignmentSubmission, submission_id, "Submission")
    asgn = sub.assignment
    if user.role == FACULTY:
        fp = faculty_profile_for(db, user)
        if not fp or asgn.batch.faculty_id != fp.id:
            raise HTTPException(status.HTTP_403_FORBIDDEN, "Not your batch assignment")
    else:
        ensure_branch(user, sub.branch_id)

    sub.status = body.status
    if body.marks_obtained is not None:
        if body.marks_obtained > asgn.max_marks:
            raise HTTPException(status.HTTP_400_BAD_REQUEST, "Marks exceed max marks")
        sub.marks_obtained = body.marks_obtained
    if body.faculty_remarks is not None:
        sub.faculty_remarks = body.faculty_remarks.strip()

    today = date.today()
    if body.status in ("checked", "submitted") and not sub.submitted_on:
        sub.submitted_on = today
    if body.status == "checked":
        sub.checked_by = user.id
        sub.checked_on = today

    db.commit()
    db.refresh(sub)
    return _sub_to_out(sub, asgn.due_date)


@router.get("/{assignment_id}/alerts", response_model=List[s.MissingHomeworkAlertOut])
def get_missing_homework_alerts(
    assignment_id: int,
    user: m.User = Depends(require_roles(*ADMIN_ROLES, FACULTY)),
    db: Session = Depends(get_db),
):
    asgn = get_or_404(db, m.Assignment, assignment_id, "Assignment")
    if user.role == FACULTY:
        fp = faculty_profile_for(db, user)
        if not fp or asgn.batch.faculty_id != fp.id:
            raise HTTPException(status.HTTP_403_FORBIDDEN, "Not your batch assignment")
    else:
        ensure_branch(user, asgn.branch_id)

    branch = db.get(m.Branch, asgn.branch_id)
    pending_subs = [s for s in asgn.submissions if s.status == "pending"]
    return [_build_missing_hw_alert(asgn, s, branch) for s in pending_subs]
