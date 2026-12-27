from __future__ import annotations

import urllib.parse
from datetime import date, timedelta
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

router = APIRouter(prefix="/syllabus", tags=["syllabus"])
FACULTY = m.Role.faculty.value
STUDENT = m.Role.student.value
PARENT = m.Role.parent.value


def _chapter_to_out(ch: m.SyllabusChapter) -> s.SyllabusChapterOut:
    today = date.today()
    is_delayed = bool(
        ch.target_completion_date
        and ch.target_completion_date < today
        and ch.status not in ("completed", "revision_done")
    )
    batch_name = ch.batch.name if ch.batch else ""
    class_level = ch.batch.class_level if ch.batch else ""

    return s.SyllabusChapterOut(
        id=ch.id,
        branch_id=ch.branch_id,
        batch_id=ch.batch_id,
        batch_name=batch_name,
        class_level=class_level,
        subject=ch.subject,
        chapter_number=ch.chapter_number,
        chapter_title=ch.chapter_title,
        total_lectures_planned=ch.total_lectures_planned,
        lectures_completed=ch.lectures_completed,
        status=ch.status,
        target_completion_date=ch.target_completion_date,
        actual_completion_date=ch.actual_completion_date,
        notes=ch.notes or "",
        is_delayed=is_delayed,
    )


def _batch_summary(batch: m.Batch, chapters: List[m.SyllabusChapter]) -> s.BatchSyllabusSummaryOut:
    chapters_sorted = sorted(chapters, key=lambda c: c.chapter_number)
    total = len(chapters_sorted)
    completed = sum(1 for c in chapters_sorted if c.status == "completed")
    revision = sum(1 for c in chapters_sorted if c.status == "revision_done")
    in_prog = sum(1 for c in chapters_sorted if c.status == "in_progress")
    not_started = sum(1 for c in chapters_sorted if c.status == "not_started")
    done = completed + revision

    pct = round((done / total * 100.0), 1) if total > 0 else 0.0

    today = date.today()
    has_delay = any(
        c.target_completion_date and c.target_completion_date < today and c.status not in ("completed", "revision_done")
        for c in chapters_sorted
    )

    if has_delay:
        pacing = "Behind Schedule"
    elif done == total and total > 0:
        pacing = "Completed"
    elif done > 0 or in_prog > 0:
        pacing = "On Track"
    else:
        pacing = "Not Started"

    current = next((c.chapter_title for c in chapters_sorted if c.status == "in_progress"), None)
    if not current:
        current = next((c.chapter_title for c in chapters_sorted if c.status == "not_started"), None)
    if not current and total > 0:
        current = "All Chapters Completed (Revision Stage)"

    fac_name = batch.faculty.user.full_name if (batch.faculty and batch.faculty.user) else None

    return s.BatchSyllabusSummaryOut(
        batch_id=batch.id,
        batch_name=batch.name,
        class_level=batch.class_level,
        subject=batch.subject,
        faculty_name=fac_name,
        total_chapters=total,
        completed_chapters=completed,
        in_progress_chapters=in_prog,
        not_started_chapters=not_started,
        revision_done_chapters=revision,
        completion_percentage=pct,
        pacing_status=pacing,
        current_topic=current,
        chapters=[_chapter_to_out(c) for c in chapters_sorted],
    )


def _milestone_to_out(ms: m.AcademicMilestone) -> s.AcademicMilestoneOut:
    today = date.today()
    days_rem = (ms.target_date - today).days
    return s.AcademicMilestoneOut(
        id=ms.id,
        branch_id=ms.branch_id,
        batch_id=ms.batch_id,
        batch_name=ms.batch.name if ms.batch else None,
        class_level=ms.class_level or (ms.batch.class_level if ms.batch else None),
        title=ms.title,
        milestone_type=ms.milestone_type,
        target_date=ms.target_date,
        status=ms.status,
        description=ms.description or "",
        days_remaining=days_rem,
    )


# ---- Batches Syllabus Endpoints ----------------------------------------

@router.get("/batches", response_model=List[s.BatchSyllabusSummaryOut])
def list_batches_syllabus(
    branch_id: Optional[int] = None,
    user: m.User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Retrieve syllabus summaries for all batches accessible to the caller."""
    b_query = select(m.Batch).where(m.Batch.is_active == True)

    if user.role in ADMIN_ROLES:
        scope = read_branch(user, branch_id)
        if scope is not None:
            b_query = b_query.where(m.Batch.branch_id == scope)
    elif user.role == FACULTY:
        fp = faculty_profile_for(db, user)
        if not fp:
            return []
        b_query = b_query.where(m.Batch.faculty_id == fp.id)
    elif user.role in (STUDENT, PARENT):
        sp = student_profile_for(db, user)
        if not sp:
            return []
        b_query = b_query.join(m.Enrollment, m.Enrollment.batch_id == m.Batch.id).where(m.Enrollment.student_id == sp.id)

    batches = list(db.scalars(b_query.order_by(m.Batch.name)).all())
    if not batches:
        return []

    batch_ids = [b.id for b in batches]
    chapters_all = list(
        db.scalars(
            select(m.SyllabusChapter).where(m.SyllabusChapter.batch_id.in_(batch_ids))
        ).all()
    )

    chapters_by_batch: dict[int, list[m.SyllabusChapter]] = {b.id: [] for b in batches}
    for ch in chapters_all:
        chapters_by_batch.setdefault(ch.batch_id, []).append(ch)

    return [_batch_summary(b, chapters_by_batch.get(b.id, [])) for b in batches]


@router.get("/batches/{batch_id}", response_model=s.BatchSyllabusSummaryOut)
def get_batch_syllabus(batch_id: int, user: m.User = Depends(get_current_user), db: Session = Depends(get_db)):
    batch = load_batch(db, user, batch_id)
    chapters = list(
        db.scalars(
            select(m.SyllabusChapter).where(m.SyllabusChapter.batch_id == batch.id)
        ).all()
    )
    return _batch_summary(batch, chapters)


@router.post("/chapters", response_model=s.SyllabusChapterOut, status_code=201)
def create_chapter(
    body: s.SyllabusChapterIn,
    user: m.User = Depends(require_roles(*ADMIN_ROLES, FACULTY)),
    db: Session = Depends(get_db),
):
    batch = load_batch(db, user, body.batch_id)

    chapter = m.SyllabusChapter(
        branch_id=batch.branch_id,
        batch_id=batch.id,
        subject=body.subject.strip(),
        chapter_number=body.chapter_number,
        chapter_title=body.chapter_title.strip(),
        total_lectures_planned=body.total_lectures_planned,
        lectures_completed=body.lectures_completed,
        status=body.status,
        target_completion_date=body.target_completion_date,
        actual_completion_date=body.actual_completion_date,
        notes=(body.notes or "").strip(),
    )
    db.add(chapter)
    db.commit()
    db.refresh(chapter)
    return _chapter_to_out(chapter)


@router.patch("/chapters/{chapter_id}", response_model=s.SyllabusChapterOut)
def update_chapter(
    chapter_id: int,
    body: s.SyllabusChapterPatch,
    user: m.User = Depends(require_roles(*ADMIN_ROLES, FACULTY)),
    db: Session = Depends(get_db),
):
    chapter = get_or_404(db, m.SyllabusChapter, chapter_id, "Syllabus Chapter")
    # Verify faculty permissions for this batch
    if user.role == FACULTY:
        fp = faculty_profile_for(db, user)
        if not fp or chapter.batch.faculty_id != fp.id:
            raise HTTPException(status.HTTP_403_FORBIDDEN, "Not allowed to edit chapters for another batch")
    else:
        ensure_branch(user, chapter.branch_id)

    patch_data = body.model_dump(exclude_unset=True)
    for field, val in patch_data.items():
        setattr(chapter, field, val)

    # If status is updated to completed, automatically record actual completion date if missing
    if body.status == "completed" and not chapter.actual_completion_date:
        chapter.actual_completion_date = date.today()

    db.commit()
    db.refresh(chapter)
    return _chapter_to_out(chapter)


@router.delete("/chapters/{chapter_id}", status_code=204)
def delete_chapter(
    chapter_id: int,
    user: m.User = Depends(require_roles(*ADMIN_ROLES, FACULTY)),
    db: Session = Depends(get_db),
):
    chapter = get_or_404(db, m.SyllabusChapter, chapter_id, "Syllabus Chapter")
    if user.role == FACULTY:
        fp = faculty_profile_for(db, user)
        if not fp or chapter.batch.faculty_id != fp.id:
            raise HTTPException(status.HTTP_403_FORBIDDEN, "Not allowed to delete chapters for another batch")
    else:
        ensure_branch(user, chapter.branch_id)

    db.delete(chapter)
    db.commit()
    return None


# ---- Academic Milestones Endpoints ------------------------------------

@router.get("/milestones", response_model=List[s.AcademicMilestoneOut])
def list_milestones(
    branch_id: Optional[int] = None,
    user: m.User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    query = select(m.AcademicMilestone).order_by(m.AcademicMilestone.target_date)

    if user.role in ADMIN_ROLES:
        scope = read_branch(user, branch_id)
        if scope is not None:
            query = query.where(m.AcademicMilestone.branch_id == scope)
    else:
        # Faculty and Students see milestones of their branch
        query = query.where(m.AcademicMilestone.branch_id == user.branch_id)

    milestones = list(db.scalars(query).all())
    return [_milestone_to_out(ms) for ms in milestones]


@router.post("/milestones", response_model=s.AcademicMilestoneOut, status_code=201)
def create_milestone(
    body: s.AcademicMilestoneIn,
    user: m.User = Depends(require_roles(*ADMIN_ROLES)),
    db: Session = Depends(get_db),
):
    branch_id = body.branch_id or user.branch_id
    if not branch_id:
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "Branch ID is required")
    ensure_branch(user, branch_id)

    ms = m.AcademicMilestone(
        branch_id=branch_id,
        batch_id=body.batch_id,
        class_level=body.class_level,
        title=body.title.strip(),
        milestone_type=body.milestone_type,
        target_date=body.target_date,
        status=body.status,
        description=(body.description or "").strip(),
    )
    db.add(ms)
    db.commit()
    db.refresh(ms)
    return _milestone_to_out(ms)


@router.patch("/milestones/{milestone_id}", response_model=s.AcademicMilestoneOut)
def update_milestone(
    milestone_id: int,
    body: s.AcademicMilestonePatch,
    user: m.User = Depends(require_roles(*ADMIN_ROLES)),
    db: Session = Depends(get_db),
):
    ms = get_or_404(db, m.AcademicMilestone, milestone_id, "Academic Milestone")
    ensure_branch(user, ms.branch_id)

    for field, val in body.model_dump(exclude_unset=True).items():
        setattr(ms, field, val)

    db.commit()
    db.refresh(ms)
    return _milestone_to_out(ms)


@router.delete("/milestones/{milestone_id}", status_code=204)
def delete_milestone(
    milestone_id: int,
    user: m.User = Depends(require_roles(*ADMIN_ROLES)),
    db: Session = Depends(get_db),
):
    ms = get_or_404(db, m.AcademicMilestone, milestone_id, "Academic Milestone")
    ensure_branch(user, ms.branch_id)
    db.delete(ms)
    db.commit()
    return None


# ---- Automated WhatsApp Milestone Reminders ---------------------------

def _clean_phone(phone: Optional[str]) -> str:
    if not phone:
        return ""
    digits = "".join(ch for ch in str(phone) if ch.isdigit())
    if len(digits) == 10:
        return f"91{digits}"
    return digits


def _build_milestone_reminder(
    ms: m.AcademicMilestone,
    sp: m.StudentProfile,
    branch: m.Branch,
    batch: Optional[m.Batch] = None,
) -> s.SyllabusMilestoneReminderOut:
    g_name = sp.guardian_name or "Parent"
    s_name = sp.user.full_name if sp.user else "Student"
    adm_no = sp.admission_no or ""
    b_name = branch.name or "Study Circle"
    b_phone = branch.phone or "+91 98250 11001"
    clean_p = _clean_phone(sp.guardian_phone)
    date_str = ms.target_date.strftime("%d %b %Y")
    days_rem = (ms.target_date - date.today()).days

    days_phrase = (
        f"in {days_rem} days"
        if days_rem > 1
        else ("TOMORROW" if days_rem == 1 else ("TODAY" if days_rem == 0 else f"{abs(days_rem)} days ago"))
    )
    cat_label = ms.milestone_type.replace("_", " ").title()
    batch_label = f" ({batch.name})" if batch else ""

    msg = (
        f"Dear {g_name},\n\n"
        f"Greetings from Study Circle ({b_name})!\n"
        f"This is an official academic milestone notice for your ward *{s_name}* (Class {sp.class_level} CBSE • Adm No: *{adm_no}*):\n\n"
        f"📌 *Milestone*: *{ms.title}*{batch_label}\n"
        f"🗓️ *Target Date*: *{date_str}* ({days_phrase})\n"
        f"🎯 *Category*: {cat_label}\n"
        f"📝 *Details*: {ms.description}\n\n"
        f"Kindly ensure your ward adheres to the NCERT revision schedule and completes the syllabus assignments on time.\n\n"
        f"For questions regarding milestone prep, contact our branch desk at {b_phone}.\n\n"
        f"Warm regards,\n"
        f"Study Circle Academic Coordinator"
    )

    wa_url = (
        f"https://api.whatsapp.com/send?phone={clean_p}&text={urllib.parse.quote(msg)}"
        if clean_p
        else f"https://api.whatsapp.com/send?text={urllib.parse.quote(msg)}"
    )

    return s.SyllabusMilestoneReminderOut(
        milestone_id=ms.id,
        milestone_title=ms.title,
        milestone_type=ms.milestone_type,
        target_date=ms.target_date,
        days_remaining=days_rem,
        student_id=sp.id,
        student_name=s_name,
        admission_no=adm_no,
        class_level=sp.class_level,
        guardian_name=g_name,
        guardian_phone=sp.guardian_phone or "",
        branch_name=b_name,
        branch_phone=b_phone,
        batch_name=batch.name if batch else None,
        formatted_message=msg,
        whatsapp_url=wa_url,
    )


@router.get("/reminders", response_model=List[s.SyllabusMilestoneReminderOut])
def get_milestone_reminders(
    milestone_id: Optional[int] = None,
    branch_id: Optional[int] = None,
    batch_id: Optional[int] = None,
    days_ahead: int = Query(60, ge=1, le=180),
    user: m.User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    today = date.today()
    max_date = today + timedelta(days=days_ahead)

    ms_query = select(m.AcademicMilestone).where(
        m.AcademicMilestone.target_date >= today,
        m.AcademicMilestone.target_date <= max_date,
        m.AcademicMilestone.status != "achieved",
    )

    if milestone_id:
        ms_query = ms_query.where(m.AcademicMilestone.id == milestone_id)

    if user.role in ADMIN_ROLES:
        scope = read_branch(user, branch_id)
        if scope is not None:
            ms_query = ms_query.where(m.AcademicMilestone.branch_id == scope)
    elif user.role == FACULTY:
        ms_query = ms_query.where(m.AcademicMilestone.branch_id == user.branch_id)
    elif user.role in (STUDENT, PARENT):
        ms_query = ms_query.where(m.AcademicMilestone.branch_id == user.branch_id)

    milestones = list(db.scalars(ms_query.order_by(m.AcademicMilestone.target_date)).all())
    if not milestones:
        return []

    results = []
    for ms in milestones:
        branch = db.get(m.Branch, ms.branch_id)
        if not branch:
            continue

        if user.role in (STUDENT, PARENT):
            sp = student_profile_for(db, user)
            results.append(_build_milestone_reminder(ms, sp, branch, ms.batch))
            continue

        s_query = (
            select(m.StudentProfile)
            .join(m.User, m.User.id == m.StudentProfile.user_id)
            .where(m.StudentProfile.branch_id == ms.branch_id, m.User.is_active == True)
        )
        if ms.batch_id:
            s_query = s_query.join(m.Enrollment, m.Enrollment.student_id == m.StudentProfile.id).where(m.Enrollment.batch_id == ms.batch_id)
        elif ms.class_level:
            s_query = s_query.where(m.StudentProfile.class_level == ms.class_level)

        if batch_id:
            s_query = s_query.join(m.Enrollment, m.Enrollment.student_id == m.StudentProfile.id).where(m.Enrollment.batch_id == batch_id)

        students = list(db.scalars(s_query.order_by(m.User.full_name)).all())
        for sp in students:
            results.append(_build_milestone_reminder(ms, sp, branch, ms.batch))

    return results


@router.get("/milestones/{milestone_id}/reminders", response_model=List[s.SyllabusMilestoneReminderOut])
def get_single_milestone_reminders(
    milestone_id: int,
    user: m.User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    ms = get_or_404(db, m.AcademicMilestone, milestone_id, "Academic Milestone")
    branch = db.get(m.Branch, ms.branch_id)

    if user.role in (STUDENT, PARENT):
        sp = student_profile_for(db, user)
        return [_build_milestone_reminder(ms, sp, branch, ms.batch)]

    ensure_branch(user, ms.branch_id)
    s_query = (
        select(m.StudentProfile)
        .join(m.User, m.User.id == m.StudentProfile.user_id)
        .where(m.StudentProfile.branch_id == ms.branch_id, m.User.is_active == True)
    )
    if ms.batch_id:
        s_query = s_query.join(m.Enrollment, m.Enrollment.student_id == m.StudentProfile.id).where(m.Enrollment.batch_id == ms.batch_id)
    elif ms.class_level:
        s_query = s_query.where(m.StudentProfile.class_level == ms.class_level)

    students = list(db.scalars(s_query.order_by(m.User.full_name)).all())
    return [_build_milestone_reminder(ms, sp, branch, ms.batch) for sp in students]
