from __future__ import annotations

from datetime import datetime, timezone
from typing import Dict, List, Optional

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from .. import models as m
from .. import schemas as s
from ..database import get_db
from ..deps import ADMIN_ROLES, ensure_branch, get_current_user, read_branch, require_roles
from ..services import faculty_profile_for, get_or_404, student_profile_for

router = APIRouter(prefix="/feedback", tags=["feedback"])
FACULTY = m.Role.faculty.value
STUDENT = m.Role.student.value


@router.get("/surveys", response_model=List[s.FeedbackSurveyOut])
def list_surveys(
    status_filter: Optional[str] = Query(None, alias="status"),
    branch_id: Optional[int] = Query(None),
    db: Session = Depends(get_db),
    user: m.User = Depends(get_current_user),
):
    """List surveys scoped by role and branch."""
    stmt = select(m.FeedbackSurvey).order_by(m.FeedbackSurvey.created_at.desc())

    if user.role == m.Role.super_admin.value:
        if branch_id:
            stmt = stmt.where(
                (m.FeedbackSurvey.branch_id == branch_id) | (m.FeedbackSurvey.branch_id.is_(None))
            )
    else:
        # Branch admin, faculty, student see branch or institute-wide surveys
        stmt = stmt.where(
            (m.FeedbackSurvey.branch_id == user.branch_id) | (m.FeedbackSurvey.branch_id.is_(None))
        )

    if status_filter:
        stmt = stmt.where(m.FeedbackSurvey.status == status_filter)

    surveys = db.scalars(stmt).all()
    results = []
    for srv in surveys:
        feedbacks = srv.feedbacks or []
        count = len(feedbacks)
        avg = round(sum(f.overall_rating for f in feedbacks) / count, 2) if count > 0 else 0.0
        results.append(
            s.FeedbackSurveyOut(
                id=srv.id,
                branch_id=srv.branch_id,
                branch_name=srv.branch.name if srv.branch else "All Branches",
                title=srv.title,
                description=srv.description or "",
                academic_year=srv.academic_year,
                term=srv.term,
                start_date=srv.start_date,
                end_date=srv.end_date,
                status=srv.status,
                created_at=srv.created_at,
                total_responses=count,
                average_rating=avg,
            )
        )
    return results


@router.post("/surveys", response_model=s.FeedbackSurveyOut, status_code=status.HTTP_201_CREATED)
def create_survey(
    payload: s.FeedbackSurveyIn,
    db: Session = Depends(get_db),
    user: m.User = Depends(require_roles(*ADMIN_ROLES)),
):
    """Create a feedback survey cycle (admin only)."""
    if user.role != m.Role.super_admin.value:
        target_branch = user.branch_id
    else:
        target_branch = payload.branch_id

    survey = m.FeedbackSurvey(
        branch_id=target_branch,
        title=payload.title.strip(),
        description=payload.description.strip() if payload.description else "",
        academic_year=payload.academic_year,
        term=payload.term,
        start_date=payload.start_date,
        end_date=payload.end_date,
        status=payload.status,
        created_by=user.id,
    )
    db.add(survey)
    db.commit()
    db.refresh(survey)

    return s.FeedbackSurveyOut(
        id=survey.id,
        branch_id=survey.branch_id,
        branch_name=survey.branch.name if survey.branch else "All Branches",
        title=survey.title,
        description=survey.description or "",
        academic_year=survey.academic_year,
        term=survey.term,
        start_date=survey.start_date,
        end_date=survey.end_date,
        status=survey.status,
        created_at=survey.created_at,
        total_responses=0,
        average_rating=0.0,
    )


@router.patch("/surveys/{survey_id}", response_model=s.FeedbackSurveyOut)
def update_survey(
    survey_id: int,
    payload: s.FeedbackSurveyPatch,
    db: Session = Depends(get_db),
    user: m.User = Depends(require_roles(*ADMIN_ROLES)),
):
    """Update survey status or dates."""
    survey = get_or_404(db, m.FeedbackSurvey, survey_id)
    if user.role != m.Role.super_admin.value:
        if survey.branch_id and survey.branch_id != user.branch_id:
            raise HTTPException(status_code=403, detail="Cannot modify survey from another branch")

    if payload.title is not None:
        survey.title = payload.title.strip()
    if payload.description is not None:
        survey.description = payload.description.strip()
    if payload.status is not None:
        survey.status = payload.status
    if payload.end_date is not None:
        survey.end_date = payload.end_date

    db.commit()
    db.refresh(survey)

    feedbacks = survey.feedbacks or []
    count = len(feedbacks)
    avg = round(sum(f.overall_rating for f in feedbacks) / count, 2) if count > 0 else 0.0

    return s.FeedbackSurveyOut(
        id=survey.id,
        branch_id=survey.branch_id,
        branch_name=survey.branch.name if survey.branch else "All Branches",
        title=survey.title,
        description=survey.description or "",
        academic_year=survey.academic_year,
        term=survey.term,
        start_date=survey.start_date,
        end_date=survey.end_date,
        status=survey.status,
        created_at=survey.created_at,
        total_responses=count,
        average_rating=avg,
    )


@router.get("/surveys/{survey_id}/pending", response_model=List[s.BatchPendingFeedbackOut])
def get_pending_feedback_for_student(
    survey_id: int,
    db: Session = Depends(get_db),
    user: m.User = Depends(require_roles(m.Role.student.value, m.Role.parent.value)),
):
    """Check batches where student has or has not yet submitted feedback for the survey."""
    survey = get_or_404(db, m.FeedbackSurvey, survey_id)
    student = student_profile_for(db, user)
    if not student:
        return []

    # Get student enrollments
    enrollments = db.scalars(
        select(m.Enrollment).where(m.Enrollment.student_id == student.id)
    ).all()

    # Get already submitted feedbacks for this survey and student
    submitted_batches = set(
        db.scalars(
            select(m.FacultyFeedback.batch_id).where(
                m.FacultyFeedback.survey_id == survey_id,
                m.FacultyFeedback.student_id == student.id,
            )
        ).all()
    )

    results = []
    for enr in enrollments:
        batch = db.get(m.Batch, enr.batch_id)
        if not batch or not batch.is_active:
            continue
        # Check survey branch scope
        if survey.branch_id and survey.branch_id != batch.branch_id:
            continue

        fac_user_id = batch.faculty.user_id if batch.faculty else None
        fac_name = batch.faculty.user.full_name if (batch.faculty and batch.faculty.user) else "Unassigned Faculty"

        results.append(
            s.BatchPendingFeedbackOut(
                survey_id=survey.id,
                survey_title=survey.title,
                batch_id=batch.id,
                batch_name=batch.name,
                class_level=batch.class_level,
                subject=batch.subject,
                faculty_id=fac_user_id or 0,
                faculty_name=fac_name,
                is_submitted=(batch.id in submitted_batches),
            )
        )
    return results


@router.post("", response_model=s.FacultyFeedbackOut, status_code=status.HTTP_201_CREATED)
def submit_faculty_feedback(
    payload: s.FacultyFeedbackIn,
    db: Session = Depends(get_db),
    user: m.User = Depends(require_roles(m.Role.student.value, m.Role.parent.value)),
):
    """Submit rating and review for a faculty/batch in an active survey."""
    survey = get_or_404(db, m.FeedbackSurvey, payload.survey_id)
    if survey.status != "active":
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="This feedback survey is currently closed.",
        )

    student = student_profile_for(db, user)
    if not student:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Student profile not found",
        )
    batch = get_or_404(db, m.Batch, payload.batch_id)

    # Verify student is enrolled in this batch
    enrolled = db.scalar(
        select(m.Enrollment).where(
            m.Enrollment.student_id == student.id,
            m.Enrollment.batch_id == batch.id,
        )
    )
    if not enrolled:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="You are not enrolled in this batch.",
        )

    if not batch.faculty or not batch.faculty.user:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="This batch does not have an assigned faculty member to review.",
        )

    # Verify no duplicate submission
    existing = db.scalar(
        select(m.FacultyFeedback).where(
            m.FacultyFeedback.survey_id == survey.id,
            m.FacultyFeedback.batch_id == batch.id,
            m.FacultyFeedback.student_id == student.id,
        )
    )
    if existing:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="You have already submitted feedback for this batch in this survey.",
        )

    # Calculate overall rating
    overall = round(
        (
            payload.concept_clarity
            + payload.teaching_pace
            + payload.doubt_solving
            + payload.material_quality
            + payload.discipline_engagement
        )
        / 5.0,
        2,
    )

    fb = m.FacultyFeedback(
        survey_id=survey.id,
        branch_id=batch.branch_id,
        batch_id=batch.id,
        faculty_id=batch.faculty.user.id,
        student_id=student.id,
        concept_clarity=payload.concept_clarity,
        teaching_pace=payload.teaching_pace,
        doubt_solving=payload.doubt_solving,
        material_quality=payload.material_quality,
        discipline_engagement=payload.discipline_engagement,
        overall_rating=overall,
        pace_feedback=payload.pace_feedback,
        strengths=payload.strengths.strip() if payload.strengths else None,
        suggestions=payload.suggestions.strip() if payload.suggestions else None,
        is_anonymous=payload.is_anonymous,
    )
    db.add(fb)
    db.commit()
    db.refresh(fb)

    return s.FacultyFeedbackOut(
        id=fb.id,
        survey_id=fb.survey_id,
        survey_title=survey.title,
        branch_id=fb.branch_id,
        branch_name=fb.branch.name if fb.branch else "",
        batch_id=fb.batch_id,
        batch_name=batch.name,
        faculty_id=fb.faculty_id,
        faculty_name=batch.faculty.user.full_name,
        subject=batch.subject,
        concept_clarity=fb.concept_clarity,
        teaching_pace=fb.teaching_pace,
        doubt_solving=fb.doubt_solving,
        material_quality=fb.material_quality,
        discipline_engagement=fb.discipline_engagement,
        overall_rating=fb.overall_rating,
        pace_feedback=fb.pace_feedback,
        strengths=fb.strengths,
        suggestions=fb.suggestions,
        is_anonymous=fb.is_anonymous,
        student_name=None if fb.is_anonymous else user.full_name,
        created_at=fb.created_at,
    )


@router.get("/surveys/{survey_id}/scorecards", response_model=List[s.FacultyScorecardOut])
def get_survey_scorecards(
    survey_id: int,
    branch_id: Optional[int] = Query(None),
    db: Session = Depends(get_db),
    user: m.User = Depends(require_roles(*ADMIN_ROLES)),
):
    """Admin cross-branch or campus faculty leaderboard and scorecards."""
    survey = get_or_404(db, m.FeedbackSurvey, survey_id)

    stmt = select(m.FacultyFeedback).where(m.FacultyFeedback.survey_id == survey_id)

    if user.role == m.Role.super_admin.value:
        if branch_id:
            stmt = stmt.where(m.FacultyFeedback.branch_id == branch_id)
    else:
        stmt = stmt.where(m.FacultyFeedback.branch_id == user.branch_id)

    feedbacks = db.scalars(stmt).all()

    # Group feedbacks by faculty_id
    grouped: Dict[int, List[m.FacultyFeedback]] = {}
    for fb in feedbacks:
        grouped.setdefault(fb.faculty_id, []).append(fb)

    scorecards = []
    for fac_id, fb_list in grouped.items():
        if not fb_list:
            continue
        first = fb_list[0]
        count = len(fb_list)
        overall_avg = round(sum(f.overall_rating for f in fb_list) / count, 2)
        clarity_avg = round(sum(f.concept_clarity for f in fb_list) / count, 2)
        pace_avg = round(sum(f.teaching_pace for f in fb_list) / count, 2)
        doubt_avg = round(sum(f.doubt_solving for f in fb_list) / count, 2)
        mat_avg = round(sum(f.material_quality for f in fb_list) / count, 2)
        disc_avg = round(sum(f.discipline_engagement for f in fb_list) / count, 2)

        pace_dist = {"too_fast": 0, "just_right": 0, "too_slow": 0}
        for f in fb_list:
            pace_dist[f.pace_feedback] = pace_dist.get(f.pace_feedback, 0) + 1

        batch_names = list(dict.fromkeys(f.batch.name for f in fb_list if f.batch))
        comments = [
            s.FacultyCommentOut(
                strengths=f.strengths,
                suggestions=f.suggestions,
                overall_rating=f.overall_rating,
                pace_feedback=f.pace_feedback,
                created_at=f.created_at,
            )
            for f in fb_list
            if f.strengths or f.suggestions
        ]

        scorecards.append(
            s.FacultyScorecardOut(
                faculty_id=fac_id,
                faculty_name=first.faculty.full_name if first.faculty else "Faculty",
                branch_id=first.branch_id,
                branch_name=first.branch.name if first.branch else "",
                subject=first.batch.subject if first.batch else "",
                batches=batch_names,
                total_reviews=count,
                overall_score=overall_avg,
                concept_clarity_avg=clarity_avg,
                teaching_pace_avg=pace_avg,
                doubt_solving_avg=doubt_avg,
                material_quality_avg=mat_avg,
                discipline_engagement_avg=disc_avg,
                pace_sentiment=pace_dist,
                anonymous_comments=comments,
            )
        )

    # Sort scorecards by overall_score descending
    scorecards.sort(key=lambda sc: (sc.overall_score, sc.total_reviews), reverse=True)
    return scorecards


@router.get("/faculty/me", response_model=s.FacultyScorecardOut)
def get_faculty_personal_scorecard(
    survey_id: Optional[int] = Query(None),
    faculty_id: Optional[int] = Query(None),
    db: Session = Depends(get_db),
    user: m.User = Depends(get_current_user),
):
    """Faculty reviews their own anonymous performance scorecard."""
    target_faculty_id = user.id
    if user.role in ADMIN_ROLES and faculty_id:
        target_faculty_id = faculty_id
    elif user.role != m.Role.faculty.value:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Only faculty can view personal scorecards.",
        )

    stmt = select(m.FacultyFeedback).where(m.FacultyFeedback.faculty_id == target_faculty_id)
    if survey_id:
        stmt = stmt.where(m.FacultyFeedback.survey_id == survey_id)
    else:
        # Default to latest active or latest survey
        latest_survey = db.scalars(
            select(m.FeedbackSurvey).order_by(m.FeedbackSurvey.created_at.desc())
        ).first()
        if latest_survey:
            stmt = stmt.where(m.FacultyFeedback.survey_id == latest_survey.id)

    fb_list = db.scalars(stmt).all()

    fac_user = db.get(m.User, target_faculty_id)
    if not fac_user:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Faculty not found")

    count = len(fb_list)
    overall_avg = round(sum(f.overall_rating for f in fb_list) / count, 2) if count > 0 else 5.0
    clarity_avg = round(sum(f.concept_clarity for f in fb_list) / count, 2) if count > 0 else 5.0
    pace_avg = round(sum(f.teaching_pace for f in fb_list) / count, 2) if count > 0 else 5.0
    doubt_avg = round(sum(f.doubt_solving for f in fb_list) / count, 2) if count > 0 else 5.0
    mat_avg = round(sum(f.material_quality for f in fb_list) / count, 2) if count > 0 else 5.0
    disc_avg = round(sum(f.discipline_engagement for f in fb_list) / count, 2) if count > 0 else 5.0

    pace_dist = {"too_fast": 0, "just_right": 0, "too_slow": 0}
    for f in fb_list:
        pace_dist[f.pace_feedback] = pace_dist.get(f.pace_feedback, 0) + 1

    branch_name = fac_user.branch.name if fac_user.branch else "Study Circle"
    batch_names = list(dict.fromkeys(f.batch.name for f in fb_list if f.batch))
    subject = fb_list[0].batch.subject if fb_list and fb_list[0].batch else "CBSE"

    # Anonymous comments without student names or identifiers
    comments = [
        s.FacultyCommentOut(
            strengths=f.strengths,
            suggestions=f.suggestions,
            overall_rating=f.overall_rating,
            pace_feedback=f.pace_feedback,
            created_at=f.created_at,
        )
        for f in fb_list
        if f.strengths or f.suggestions
    ]

    return s.FacultyScorecardOut(
        faculty_id=target_faculty_id,
        faculty_name=fac_user.full_name,
        branch_id=fac_user.branch_id or 1,
        branch_name=branch_name,
        subject=subject,
        batches=batch_names,
        total_reviews=count,
        overall_score=overall_avg,
        concept_clarity_avg=clarity_avg,
        teaching_pace_avg=pace_avg,
        doubt_solving_avg=doubt_avg,
        material_quality_avg=mat_avg,
        discipline_engagement_avg=disc_avg,
        pace_sentiment=pace_dist,
        anonymous_comments=comments,
    )
