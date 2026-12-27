from __future__ import annotations

from typing import List, Optional

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from .. import models as m
from .. import schemas as s
from ..database import get_db
from ..deps import ADMIN_ROLES, ensure_branch, get_current_user, require_roles, write_branch
from ..services import faculty_profile_for, get_or_404, student_profile_for
from .batches import load_batch

router = APIRouter(prefix="/study-materials", tags=["study_materials"])
FACULTY = m.Role.faculty.value
STUDENT = m.Role.student.value
PARENT = m.Role.parent.value


def _material_to_out(sm: m.StudyMaterial, student_id: Optional[int] = None) -> s.StudyMaterialOut:
    is_bookmarked = False
    if student_id:
        is_bookmarked = any(l.student_id == student_id and l.action == "bookmark" for l in sm.access_logs)

    return s.StudyMaterialOut(
        id=sm.id,
        branch_id=sm.branch_id,
        branch_name=sm.branch.name if sm.branch else "Study Circle",
        batch_id=sm.batch_id,
        batch_name=sm.batch.name if sm.batch else None,
        class_level=sm.class_level,
        subject=sm.subject,
        chapter_number=sm.chapter_number,
        chapter_title=sm.chapter_title,
        title=sm.title,
        material_type=sm.material_type,
        description=sm.description,
        file_url=sm.file_url,
        file_type=sm.file_type,
        file_size_bytes=sm.file_size_bytes,
        video_duration_minutes=sm.video_duration_minutes,
        status=sm.status,
        downloads_count=sm.downloads_count,
        views_count=sm.views_count,
        uploaded_by=sm.uploaded_by,
        author_name=sm.author.full_name if sm.author else "Study Circle Faculty",
        created_at=sm.created_at,
        updated_at=sm.updated_at,
        is_bookmarked=is_bookmarked,
    )


@router.get("", response_model=List[s.StudyMaterialOut])
def list_study_materials(
    branch_id: Optional[int] = Query(None),
    class_level: Optional[str] = Query(None),
    subject: Optional[str] = Query(None),
    material_type: Optional[str] = Query(None),
    batch_id: Optional[int] = Query(None),
    bookmarked_only: Optional[bool] = Query(False),
    search: Optional[str] = Query(None),
    limit: int = Query(200, le=500),
    user: m.User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """List study materials filtered by class, subject, and type, with student role-based scoping."""
    q = select(m.StudyMaterial).order_by(
        m.StudyMaterial.chapter_number.asc(),
        m.StudyMaterial.id.desc(),
    )

    my_sp_id: Optional[int] = None

    if user.role in ADMIN_ROLES:
        effective_branch = user.branch_id or branch_id
        if effective_branch:
            q = q.where(m.StudyMaterial.branch_id == effective_branch)
    elif user.role == FACULTY:
        fp = faculty_profile_for(db, user)
        effective_branch = user.branch_id or (fp.branch_id if fp else None)
        if effective_branch:
            q = q.where(m.StudyMaterial.branch_id == effective_branch)
    elif user.role in (STUDENT, PARENT):
        sp = student_profile_for(db, user)
        if not sp:
            return []
        my_sp_id = sp.id
        q = q.where(m.StudyMaterial.status == "published")
        q = q.where(m.StudyMaterial.branch_id == sp.branch_id)
        if sp.class_level:
            q = q.where(m.StudyMaterial.class_level == sp.class_level)

        enrolled_batch_ids = list(db.scalars(select(m.Enrollment.batch_id).where(m.Enrollment.student_id == sp.id)))
        # Either general material (batch_id is None) or enrolled in batch
        q = q.where(
            (m.StudyMaterial.batch_id.is_(None)) | (m.StudyMaterial.batch_id.in_(enrolled_batch_ids))
        )

    if class_level:
        q = q.where(m.StudyMaterial.class_level == class_level)
    if subject:
        q = q.where(m.StudyMaterial.subject == subject)
    if material_type:
        q = q.where(m.StudyMaterial.material_type == material_type)
    if batch_id:
        q = q.where(m.StudyMaterial.batch_id == batch_id)

    materials = list(db.scalars(q.limit(limit)))

    if bookmarked_only and my_sp_id:
        materials = [
            m_it for m_it in materials
            if any(l.student_id == my_sp_id and l.action == "bookmark" for l in m_it.access_logs)
        ]

    if search:
        s_low = search.strip().lower()
        materials = [
            m_it for m_it in materials
            if s_low in m_it.title.lower()
            or s_low in m_it.chapter_title.lower()
            or s_low in m_it.subject.lower()
            or s_low in (m_it.description or "").lower()
        ]

    return [_material_to_out(m_it, my_sp_id) for m_it in materials]


@router.get("/kpis", response_model=s.StudyMaterialKpisOut)
def get_study_material_kpis(
    branch_id: Optional[int] = Query(None),
    class_level: Optional[str] = Query(None),
    user: m.User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Academic resource repository metrics and student engagement."""
    q = select(m.StudyMaterial)
    if user.role in ADMIN_ROLES:
        effective_branch = user.branch_id or branch_id
        if effective_branch:
            q = q.where(m.StudyMaterial.branch_id == effective_branch)
    elif user.role == FACULTY:
        fp = faculty_profile_for(db, user)
        if fp:
            q = q.where(m.StudyMaterial.branch_id == fp.branch_id)
    elif user.role in (STUDENT, PARENT):
        sp = student_profile_for(db, user)
        if sp:
            q = q.where(m.StudyMaterial.branch_id == sp.branch_id)
            if sp.class_level:
                q = q.where(m.StudyMaterial.class_level == sp.class_level)

    if class_level:
        q = q.where(m.StudyMaterial.class_level == class_level)

    rows = list(db.scalars(q))
    total = len(rows)
    notes = sum(1 for r in rows if r.material_type == "revision_notes")
    formula = sum(1 for r in rows if r.material_type == "formula_sheet")
    pyqs = sum(1 for r in rows if r.material_type == "pyq_bank")
    videos = sum(1 for r in rows if r.material_type == "lecture_video")
    total_dl = sum(r.downloads_count for r in rows)
    total_views = sum(r.views_count for r in rows)

    return s.StudyMaterialKpisOut(
        total_materials=total,
        revision_notes_count=notes,
        formula_sheets_count=formula,
        pyq_banks_count=pyqs,
        lecture_videos_count=videos,
        total_downloads=total_dl,
        total_views=total_views,
    )


@router.post("", response_model=s.StudyMaterialOut, status_code=status.HTTP_201_CREATED)
def create_study_material(
    body: s.StudyMaterialIn,
    user: m.User = Depends(require_roles(*ADMIN_ROLES, FACULTY)),
    db: Session = Depends(get_db),
):
    """Upload or publish new chapter revision notes, formula sheet, or video lecture link."""
    bid = write_branch(user, body.branch_id)

    if body.batch_id:
        batch = load_batch(db, user, body.batch_id)
        if batch.branch_id != bid:
            raise HTTPException(status.HTTP_400_BAD_REQUEST, "Batch belongs to another branch")

    sm = m.StudyMaterial(
        branch_id=bid,
        batch_id=body.batch_id,
        class_level=body.class_level.strip(),
        subject=body.subject.strip(),
        chapter_number=body.chapter_number,
        chapter_title=body.chapter_title.strip(),
        title=body.title.strip(),
        material_type=body.material_type,
        description=body.description.strip() if body.description else None,
        file_url=body.file_url.strip(),
        file_type=body.file_type,
        file_size_bytes=body.file_size_bytes,
        video_duration_minutes=body.video_duration_minutes,
        status=body.status,
        uploaded_by=user.id,
    )
    db.add(sm)
    db.commit()
    db.refresh(sm)
    return _material_to_out(sm)


@router.get("/{material_id}", response_model=s.StudyMaterialOut)
def get_study_material(
    material_id: int,
    user: m.User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    sm = get_or_404(db, m.StudyMaterial, material_id, "Study Material")
    my_sp_id = None

    if user.role in (STUDENT, PARENT):
        sp = student_profile_for(db, user)
        if not sp or sp.branch_id != sm.branch_id:
            raise HTTPException(status.HTTP_403_FORBIDDEN, "Cannot view material from another branch")
        my_sp_id = sp.id

        # Log view and increment view count
        sm.views_count += 1
        log = m.StudyMaterialAccessLog(
            material_id=sm.id,
            student_id=sp.id,
            action="view",
        )
        db.add(log)
        db.commit()
        db.refresh(sm)
    elif user.role in ADMIN_ROLES:
        ensure_branch(user, sm.branch_id)

    return _material_to_out(sm, my_sp_id)


@router.patch("/{material_id}", response_model=s.StudyMaterialOut)
def update_study_material(
    material_id: int,
    body: s.StudyMaterialPatch,
    user: m.User = Depends(require_roles(*ADMIN_ROLES, FACULTY)),
    db: Session = Depends(get_db),
):
    sm = get_or_404(db, m.StudyMaterial, material_id, "Study Material")
    ensure_branch(user, sm.branch_id)

    if user.role == FACULTY and sm.uploaded_by != user.id:
        raise HTTPException(status.HTTP_403_FORBIDDEN, "Faculty can only update their own uploaded study materials")

    data = body.model_dump(exclude_unset=True)
    for field, val in data.items():
        setattr(sm, field, val)

    db.commit()
    db.refresh(sm)
    return _material_to_out(sm)


@router.delete("/{material_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_study_material(
    material_id: int,
    user: m.User = Depends(require_roles(*ADMIN_ROLES, FACULTY)),
    db: Session = Depends(get_db),
):
    sm = get_or_404(db, m.StudyMaterial, material_id, "Study Material")
    ensure_branch(user, sm.branch_id)

    if user.role == FACULTY and sm.uploaded_by != user.id:
        raise HTTPException(status.HTTP_403_FORBIDDEN, "Faculty can only delete their own uploaded study materials")

    db.delete(sm)
    db.commit()
    return None


@router.post("/{material_id}/access", response_model=s.StudyMaterialOut)
def record_student_access(
    material_id: int,
    body: s.StudyMaterialAccessIn,
    user: m.User = Depends(require_roles(STUDENT, PARENT)),
    db: Session = Depends(get_db),
):
    """Log student download or view for resource analytics."""
    sm = get_or_404(db, m.StudyMaterial, material_id, "Study Material")
    sp = student_profile_for(db, user)
    if not sp or sp.branch_id != sm.branch_id:
        raise HTTPException(status.HTTP_403_FORBIDDEN, "Access denied")

    if body.action == "download":
        sm.downloads_count += 1
    elif body.action == "view":
        sm.views_count += 1

    log = m.StudyMaterialAccessLog(
        material_id=sm.id,
        student_id=sp.id,
        action=body.action,
    )
    db.add(log)
    db.commit()
    db.refresh(sm)
    return _material_to_out(sm, sp.id)


@router.post("/{material_id}/bookmark", response_model=s.StudyMaterialOut)
def toggle_material_bookmark(
    material_id: int,
    user: m.User = Depends(require_roles(STUDENT, PARENT)),
    db: Session = Depends(get_db),
):
    """Toggle bookmark / favorite on a study material for revision."""
    sm = get_or_404(db, m.StudyMaterial, material_id, "Study Material")
    sp = student_profile_for(db, user)
    if not sp or sp.branch_id != sm.branch_id:
        raise HTTPException(status.HTTP_403_FORBIDDEN, "Access denied")

    existing = db.scalar(
        select(m.StudyMaterialAccessLog).where(
            m.StudyMaterialAccessLog.material_id == sm.id,
            m.StudyMaterialAccessLog.student_id == sp.id,
            m.StudyMaterialAccessLog.action == "bookmark",
        )
    )

    if existing:
        db.delete(existing)
    else:
        new_log = m.StudyMaterialAccessLog(
            material_id=sm.id,
            student_id=sp.id,
            action="bookmark",
        )
        db.add(new_log)

    db.commit()
    db.refresh(sm)
    return _material_to_out(sm, sp.id)
