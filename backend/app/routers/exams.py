from __future__ import annotations

from datetime import date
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

router = APIRouter(prefix="/exams", tags=["exams"])
FACULTY = m.Role.faculty.value
STUDENT = m.Role.student.value
PARENT = m.Role.parent.value


def calculate_grade(pct: Optional[float], is_absent: bool) -> tuple[Optional[str], Optional[bool]]:
    """Determine CBSE-style letter grade and pass status."""
    if is_absent:
        return "AB", False
    if pct is None:
        return None, None
    if pct >= 90:
        return "A1", True
    if pct >= 80:
        return "A2", True
    if pct >= 70:
        return "B1", True
    if pct >= 60:
        return "B2", True
    if pct >= 50:
        return "C1", True
    if pct >= 40:
        return "C2", True
    if pct >= 33:
        return "D", True
    return "E", False


def _compute_exam_stats(exam: m.Exam, total_enrolled: int) -> dict:
    present_marks = [r.marks_obtained for r in exam.results if not r.is_absent and r.marks_obtained is not None]
    graded_count = len(exam.results)
    batch_avg = round(sum(present_marks) / len(present_marks), 1) if present_marks else None
    highest_marks = max(present_marks) if present_marks else None
    passed_count = sum(1 for m_val in present_marks if m_val >= exam.passing_marks)
    pass_pct = round((passed_count / len(present_marks)) * 100, 1) if present_marks else None
    return {
        "students_count": total_enrolled,
        "graded_count": graded_count,
        "batch_avg": batch_avg,
        "highest_marks": highest_marks,
        "pass_percentage": pass_pct,
    }


def _exam_to_out(exam: m.Exam, total_enrolled: int) -> s.ExamOut:
    stats = _compute_exam_stats(exam, total_enrolled)
    return s.ExamOut(
        id=exam.id,
        branch_id=exam.branch_id,
        batch_id=exam.batch_id,
        batch_name=exam.batch.name if exam.batch else "",
        class_level=exam.batch.class_level if exam.batch else "",
        title=exam.title,
        exam_type=exam.exam_type,
        subject=exam.subject,
        total_marks=exam.total_marks,
        passing_marks=exam.passing_marks,
        exam_date=exam.exam_date,
        created_by=exam.created_by,
        **stats,
    )


@router.get("", response_model=List[s.ExamOut])
def list_exams(
    branch_id: Optional[int] = Query(None),
    batch_id: Optional[int] = Query(None),
    exam_type: Optional[str] = Query(None),
    limit: int = Query(200, le=500),
    user: m.User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """List exams filtered and scoped by role and branch."""
    q = select(m.Exam).order_by(m.Exam.exam_date.desc(), m.Exam.id.desc())

    if user.role in ADMIN_ROLES:
        effective_branch = user.branch_id or branch_id
        if effective_branch:
            q = q.where(m.Exam.branch_id == effective_branch)
    elif user.role == FACULTY:
        fp = faculty_profile_for(db, user)
        if not fp:
            return []
        faculty_batch_ids = list(db.scalars(select(m.Batch.id).where(m.Batch.faculty_id == fp.id)))
        if not faculty_batch_ids:
            return []
        q = q.where(m.Exam.batch_id.in_(faculty_batch_ids))
    elif user.role in (STUDENT, PARENT):
        sp = student_profile_for(db, user)
        if not sp:
            return []
        enrolled_batch_ids = list(db.scalars(select(m.Enrollment.batch_id).where(m.Enrollment.student_id == sp.id)))
        if not enrolled_batch_ids:
            return []
        q = q.where(m.Exam.batch_id.in_(enrolled_batch_ids))

    if batch_id:
        q = q.where(m.Exam.batch_id == batch_id)
    if exam_type:
        q = q.where(m.Exam.exam_type == exam_type)

    exams = list(db.scalars(q.limit(limit)))
    if not exams:
        return []

    # Get enrollment counts per batch
    batch_ids = {e.batch_id for e in exams}
    enrollment_counts = dict(
        db.execute(
            select(m.Enrollment.batch_id, func.count(m.Enrollment.id))
            .where(m.Enrollment.batch_id.in_(batch_ids))
            .group_by(m.Enrollment.batch_id)
        ).all()
    )

    return [_exam_to_out(e, enrollment_counts.get(e.batch_id, 0)) for e in exams]


@router.post("", response_model=s.ExamOut, status_code=status.HTTP_201_CREATED)
def create_exam(
    body: s.ExamIn,
    user: m.User = Depends(require_roles(*ADMIN_ROLES, FACULTY)),
    db: Session = Depends(get_db),
):
    """Create a new exam or test series for a batch."""
    batch = load_batch(db, user, body.batch_id)
    if body.passing_marks > body.total_marks:
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "Passing marks cannot exceed total marks")

    exam = m.Exam(
        branch_id=batch.branch_id,
        batch_id=batch.id,
        title=body.title.strip(),
        exam_type=body.exam_type,
        subject=body.subject.strip(),
        total_marks=body.total_marks,
        passing_marks=body.passing_marks,
        exam_date=body.exam_date,
        created_by=user.id,
    )
    db.add(exam)
    db.commit()
    db.refresh(exam)

    total_enrolled = db.scalar(
        select(func.count(m.Enrollment.id)).where(m.Enrollment.batch_id == batch.id)
    ) or 0
    return _exam_to_out(exam, total_enrolled)


@router.get("/student/me", response_model=List[s.StudentExamRecordOut])
def get_my_exam_records(
    user: m.User = Depends(require_roles(STUDENT, PARENT)),
    db: Session = Depends(get_db),
):
    """Retrieve full exam results and performance record for the signed-in student."""
    sp = student_profile_for(db, user)
    if not sp:
        return []

    # Get all batches student is enrolled in
    enrolled_batch_ids = list(db.scalars(select(m.Enrollment.batch_id).where(m.Enrollment.student_id == sp.id)))
    if not enrolled_batch_ids:
        return []

    exams = list(
        db.scalars(
            select(m.Exam)
            .where(m.Exam.batch_id.in_(enrolled_batch_ids))
            .order_by(m.Exam.exam_date.desc(), m.Exam.id.desc())
        )
    )

    out = []
    for exam in exams:
        result = next((r for r in exam.results if r.student_id == sp.id), None)
        present_marks = [r.marks_obtained for r in exam.results if not r.is_absent and r.marks_obtained is not None]
        batch_avg = round(sum(present_marks) / len(present_marks), 1) if present_marks else None
        highest_marks = max(present_marks) if present_marks else None

        marks = result.marks_obtained if result else None
        is_absent = result.is_absent if result else False
        remarks = result.remarks if result else ""

        pct = round((marks / exam.total_marks) * 100, 1) if (marks is not None and exam.total_marks > 0) else None
        grade, passed = calculate_grade(pct, is_absent)
        if not is_absent and marks is not None:
            passed = marks >= exam.passing_marks

        out.append(
            s.StudentExamRecordOut(
                exam_id=exam.id,
                exam_title=exam.title,
                exam_type=exam.exam_type,
                subject=exam.subject,
                batch_id=exam.batch_id,
                batch_name=exam.batch.name if exam.batch else "",
                class_level=exam.batch.class_level if exam.batch else "",
                exam_date=exam.exam_date,
                total_marks=exam.total_marks,
                passing_marks=exam.passing_marks,
                marks_obtained=marks,
                is_absent=is_absent,
                remarks=remarks,
                percentage=pct,
                grade=grade,
                passed=passed,
                batch_avg=batch_avg,
                highest_marks=highest_marks,
            )
        )
    return out


@router.get("/student/{student_id}", response_model=List[s.StudentExamRecordOut])
def get_student_exam_records(
    student_id: int,
    user: m.User = Depends(require_roles(*ADMIN_ROLES, FACULTY)),
    db: Session = Depends(get_db),
):
    """View exam results and progress report for a specific student."""
    sp = get_or_404(db, m.StudentProfile, student_id, "Student")
    ensure_branch(user, sp.branch_id)

    enrolled_batch_ids = list(db.scalars(select(m.Enrollment.batch_id).where(m.Enrollment.student_id == sp.id)))
    if user.role == FACULTY:
        fp = faculty_profile_for(db, user)
        if not fp:
            return []
        faculty_batches = set(db.scalars(select(m.Batch.id).where(m.Batch.faculty_id == fp.id)))
        enrolled_batch_ids = [b for b in enrolled_batch_ids if b in faculty_batches]

    if not enrolled_batch_ids:
        return []

    exams = list(
        db.scalars(
            select(m.Exam)
            .where(m.Exam.batch_id.in_(enrolled_batch_ids))
            .order_by(m.Exam.exam_date.desc(), m.Exam.id.desc())
        )
    )

    out = []
    for exam in exams:
        result = next((r for r in exam.results if r.student_id == sp.id), None)
        present_marks = [r.marks_obtained for r in exam.results if not r.is_absent and r.marks_obtained is not None]
        batch_avg = round(sum(present_marks) / len(present_marks), 1) if present_marks else None
        highest_marks = max(present_marks) if present_marks else None

        marks = result.marks_obtained if result else None
        is_absent = result.is_absent if result else False
        remarks = result.remarks if result else ""

        pct = round((marks / exam.total_marks) * 100, 1) if (marks is not None and exam.total_marks > 0) else None
        grade, passed = calculate_grade(pct, is_absent)
        if not is_absent and marks is not None:
            passed = marks >= exam.passing_marks

        out.append(
            s.StudentExamRecordOut(
                exam_id=exam.id,
                exam_title=exam.title,
                exam_type=exam.exam_type,
                subject=exam.subject,
                batch_id=exam.batch_id,
                batch_name=exam.batch.name if exam.batch else "",
                class_level=exam.batch.class_level if exam.batch else "",
                exam_date=exam.exam_date,
                total_marks=exam.total_marks,
                passing_marks=exam.passing_marks,
                marks_obtained=marks,
                is_absent=is_absent,
                remarks=remarks,
                percentage=pct,
                grade=grade,
                passed=passed,
                batch_avg=batch_avg,
                highest_marks=highest_marks,
            )
        )
    return out


@router.get("/{exam_id}", response_model=s.ExamDetailOut)
def get_exam_details(
    exam_id: int,
    user: m.User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Get exam details with all student results roster."""
    exam = get_or_404(db, m.Exam, exam_id, "Exam")
    batch = load_batch(db, user, exam.batch_id)

    # Fetch all students currently enrolled in the batch
    enrollments = list(
        db.scalars(
            select(m.Enrollment)
            .where(m.Enrollment.batch_id == batch.id)
            .order_by(m.Enrollment.id.asc())
        )
    )
    student_ids = [e.student_id for e in enrollments]
    students = {
        s.id: s
        for s in db.scalars(
            select(m.StudentProfile).where(m.StudentProfile.id.in_(student_ids))
        )
    }

    results_map = {r.student_id: r for r in exam.results}
    roster = []
    for sid in student_ids:
        sp = students.get(sid)
        if not sp:
            continue
        res = results_map.get(sid)
        marks = res.marks_obtained if res else None
        is_absent = res.is_absent if res else False
        remarks = res.remarks if res else ""
        pct = round((marks / exam.total_marks) * 100, 1) if (marks is not None and exam.total_marks > 0) else None
        grade, passed = calculate_grade(pct, is_absent)
        if not is_absent and marks is not None:
            passed = marks >= exam.passing_marks

        roster.append(
            s.ExamResultOut(
                id=res.id if res else None,
                exam_id=exam.id,
                student_id=sp.id,
                student_name=sp.user.full_name if sp.user else "Student",
                admission_no=sp.admission_no,
                class_level=sp.class_level,
                marks_obtained=marks,
                is_absent=is_absent,
                remarks=remarks,
                percentage=pct,
                grade=grade,
                passed=passed,
            )
        )

    base_out = _exam_to_out(exam, len(student_ids))
    return s.ExamDetailOut(**base_out.model_dump(), results=roster)


@router.post("/{exam_id}/marks", response_model=s.ExamDetailOut)
def record_marks(
    exam_id: int,
    body: s.ExamMarksBulkIn,
    user: m.User = Depends(require_roles(*ADMIN_ROLES, FACULTY)),
    db: Session = Depends(get_db),
):
    """Bulk record or update marks for students in an exam."""
    exam = get_or_404(db, m.Exam, exam_id, "Exam")
    batch = load_batch(db, user, exam.batch_id)

    enrolled = set(db.scalars(select(m.Enrollment.student_id).where(m.Enrollment.batch_id == batch.id)))
    entry_ids = [r.student_id for r in body.results]
    if len(entry_ids) != len(set(entry_ids)):
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "Duplicate student in marks entries")

    unknown = set(entry_ids) - enrolled
    if unknown:
        raise HTTPException(status.HTTP_400_BAD_REQUEST, f"Students not enrolled in this batch: {sorted(unknown)}")

    for entry in body.results:
        if not entry.is_absent:
            if entry.marks_obtained is not None:
                if entry.marks_obtained < 0 or entry.marks_obtained > exam.total_marks:
                    raise HTTPException(
                        status.HTTP_400_BAD_REQUEST,
                        f"Marks for student {entry.student_id} must be between 0 and {exam.total_marks}",
                    )

    existing_results = {r.student_id: r for r in exam.results}
    for entry in body.results:
        marks = None if entry.is_absent else entry.marks_obtained
        res = existing_results.get(entry.student_id)
        if res:
            res.marks_obtained = marks
            res.is_absent = entry.is_absent
            res.remarks = entry.remarks.strip()
        else:
            res = m.ExamResult(
                branch_id=exam.branch_id,
                exam_id=exam.id,
                student_id=entry.student_id,
                marks_obtained=marks,
                is_absent=entry.is_absent,
                remarks=entry.remarks.strip(),
            )
            db.add(res)

    db.commit()
    db.refresh(exam)
    return get_exam_details(exam.id, user, db)


@router.patch("/{exam_id}", response_model=s.ExamOut)
def update_exam(
    exam_id: int,
    body: s.ExamPatch,
    user: m.User = Depends(require_roles(*ADMIN_ROLES, FACULTY)),
    db: Session = Depends(get_db),
):
    """Update exam metadata."""
    exam = get_or_404(db, m.Exam, exam_id, "Exam")
    batch = load_batch(db, user, exam.batch_id)

    if body.title is not None:
        exam.title = body.title.strip()
    if body.exam_type is not None:
        exam.exam_type = body.exam_type
    if body.subject is not None:
        exam.subject = body.subject.strip()
    if body.total_marks is not None:
        if body.total_marks <= 0:
            raise HTTPException(status.HTTP_400_BAD_REQUEST, "Total marks must be positive")
        exam.total_marks = body.total_marks
    if body.passing_marks is not None:
        if body.passing_marks < 0 or body.passing_marks > exam.total_marks:
            raise HTTPException(status.HTTP_400_BAD_REQUEST, "Passing marks must be between 0 and total marks")
        exam.passing_marks = body.passing_marks
    if body.exam_date is not None:
        exam.exam_date = body.exam_date

    db.commit()
    db.refresh(exam)
    total_enrolled = db.scalar(select(func.count(m.Enrollment.id)).where(m.Enrollment.batch_id == batch.id)) or 0
    return _exam_to_out(exam, total_enrolled)


@router.delete("/{exam_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_exam(
    exam_id: int,
    user: m.User = Depends(require_roles(*ADMIN_ROLES, FACULTY)),
    db: Session = Depends(get_db),
):
    """Delete an exam and its associated marks records."""
    exam = get_or_404(db, m.Exam, exam_id, "Exam")
    load_batch(db, user, exam.batch_id)
    db.delete(exam)
    db.commit()
    return None


# ---- AI Exam Performance Analytics & Progress Reporting ----------------
@router.get("/students/{student_id}/analytics", response_model=s.StudentAIExamAnalyticsOut)
def get_student_exam_analytics(
    student_id: int,
    user: m.User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Retrieve AI-driven exam analytics, percentile ranking, CBSE readiness, strengths & recommendations."""
    from .students import _build_report_card

    sp = get_or_404(db, m.StudentProfile, student_id, "Student")
    if user.role in (STUDENT, PARENT):
        my_sp = student_profile_for(db, user)
        if not my_sp or my_sp.id != sp.id:
            raise HTTPException(status.HTTP_403_FORBIDDEN, "Cannot access another student's analytics")
    elif user.role in ADMIN_ROLES:
        ensure_branch(user, sp.branch_id)

    rep = _build_report_card(db, sp)
    if not rep.ai_analytics:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "AI analytics not available")
    return rep.ai_analytics


@router.get("/batches/{batch_id}/analytics", response_model=s.BatchExamAnalyticsOut)
def get_batch_exam_analytics(
    batch_id: int,
    user: m.User = Depends(require_roles(*ADMIN_ROLES, FACULTY)),
    db: Session = Depends(get_db),
):
    """Retrieve batch-wide aggregate performance analytics, topper stats, and pass rates."""
    batch = load_batch(db, user, batch_id)

    enrolled_sids = list(db.scalars(select(m.Enrollment.student_id).where(m.Enrollment.batch_id == batch.id)))
    exams = list(db.scalars(select(m.Exam).where(m.Exam.batch_id == batch.id).order_by(m.Exam.exam_date.asc())))

    if not enrolled_sids or not exams:
        return s.BatchExamAnalyticsOut(
            batch_id=batch.id,
            batch_name=batch.name,
            subject=batch.subject,
            class_level=batch.class_level,
            total_students=len(enrolled_sids),
            exams_count=len(exams),
            batch_average_pct=0.0,
            highest_pct=0.0,
            lowest_pct=0.0,
            pass_rate_pct=0.0,
            topper_name="N/A",
            topper_admission_no="",
            topper_pct=0.0,
            needs_attention_count=0,
        )

    # Compute per-student scores
    student_scores = []
    students_map = {
        sp.id: sp
        for sp in db.scalars(select(m.StudentProfile).where(m.StudentProfile.id.in_(enrolled_sids)))
    }

    for sid in enrolled_sids:
        sp = students_map.get(sid)
        if not sp:
            continue
        tot_m = 0.0
        tot_s = 0.0
        for ex in exams:
            r = next((res for res in ex.results if res.student_id == sid and not res.is_absent), None)
            if r and r.marks_obtained is not None:
                tot_s += r.marks_obtained
                tot_m += ex.total_marks
        pct = round((tot_s / tot_m) * 100.0, 1) if tot_m > 0 else 0.0
        u_name = sp.user.full_name if (sp and sp.user) else "Student"
        student_scores.append((sid, u_name, sp.admission_no, pct))

    percentages = [s_pct for _, _, _, s_pct in student_scores if s_pct > 0] or [0.0]
    avg_pct = round(sum(percentages) / len(percentages), 1)
    high_pct = max(percentages)
    low_pct = min(percentages)

    # Topper
    student_scores.sort(key=lambda x: x[3], reverse=True)
    topper = student_scores[0] if student_scores else (0, "N/A", "", 0.0)

    # Pass rate across all present test attempts
    all_res = [r for ex in exams for r in ex.results if not r.is_absent and r.marks_obtained is not None]
    passed_attempts = sum(1 for r in all_res if r.marks_obtained >= r.exam.passing_marks)
    pass_rate = round((passed_attempts / len(all_res)) * 100.0, 1) if all_res else 0.0
    needs_att = sum(1 for _, _, _, p in student_scores if p < 50.0)

    return s.BatchExamAnalyticsOut(
        batch_id=batch.id,
        batch_name=batch.name,
        subject=batch.subject,
        class_level=batch.class_level,
        total_students=len(enrolled_sids),
        exams_count=len(exams),
        batch_average_pct=avg_pct,
        highest_pct=high_pct,
        lowest_pct=low_pct,
        pass_rate_pct=pass_rate,
        topper_name=topper[1],
        topper_admission_no=topper[2],
        topper_pct=topper[3],
        needs_attention_count=needs_att,
    )


@router.post("/students/{student_id}/share-report", response_model=s.StudentAIExamAnalyticsOut)
def share_student_exam_report(
    student_id: int,
    user: m.User = Depends(require_roles(*ADMIN_ROLES, FACULTY)),
    db: Session = Depends(get_db),
):
    """Generate and return AI progress card formatted for WhatsApp dispatch to parent."""
    from .students import _build_report_card

    sp = get_or_404(db, m.StudentProfile, student_id, "Student")
    ensure_branch(user, sp.branch_id)
    rep = _build_report_card(db, sp)
    if not rep.ai_analytics:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "AI analytics not available")
    return rep.ai_analytics


# ---- CBSE Hall Tickets & Admit Cards ---------------------------------

DEFAULT_EXAM_INSTRUCTIONS = (
    "1. Reporting Time: Candidates must report to the examination center strictly by the scheduled reporting time.\n"
    "2. Verification: Candidates must present this printed Hall Ticket along with their Study Circle Student ID Card.\n"
    "3. Seating: Candidates must take their assigned desk in the designated examination room. No desk swapping is permitted.\n"
    "4. Stationery: Only transparent stationery pouches containing blue/black ballpoint pens, HB pencils, eraser, and geometry box are permitted.\n"
    "5. Prohibited Items: Mobile phones, smartwatches, digital calculators, Bluetooth devices, and loose paper sheets are strictly forbidden.\n"
    "6. Discipline: Any malpractice will result in immediate disqualification from the CBSE mock/term examination."
)


def _admit_card_to_out(ac: m.AdmitCard) -> s.AdmitCardOut:
    sp = ac.student
    ex = ac.exam
    br = ac.branch
    s_name = sp.user.full_name if (sp and sp.user) else "Student"
    g_name = sp.guardian_name if sp else "Parent"
    g_phone = sp.guardian_phone if sp else ""
    adm_no = sp.admission_no if sp else ""
    class_lvl = sp.class_level if sp else (ex.batch.class_level if (ex and ex.batch) else "")
    b_name = ex.batch.name if (ex and ex.batch) else ""

    return s.AdmitCardOut(
        id=ac.id,
        branch_id=ac.branch_id,
        branch_name=br.name if br else "Study Circle Surat",
        branch_code=br.code if br else "SUR",
        branch_phone=br.phone if br else "+91 98250 11001",
        branch_address=br.address if br else "Ghod Dod Road, Surat, Gujarat",
        exam_id=ac.exam_id,
        exam_title=ex.title if ex else "Examination",
        exam_type=ex.exam_type if ex else "mock_board",
        subject=ex.subject if ex else "",
        total_marks=ex.total_marks if ex else 100.0,
        passing_marks=ex.passing_marks if ex else 33.0,
        exam_date=ex.exam_date if ex else date.today(),
        student_id=ac.student_id,
        student_name=s_name,
        admission_no=adm_no,
        class_level=class_lvl,
        batch_name=b_name,
        guardian_name=g_name,
        guardian_phone=g_phone,
        roll_number=ac.roll_number,
        center_name=ac.center_name,
        center_code=ac.center_code,
        room_no=ac.room_no,
        desk_no=ac.desk_no,
        reporting_time=ac.reporting_time,
        exam_start_time=ac.exam_start_time,
        exam_end_time=ac.exam_end_time,
        status=ac.status,
        attendance_status=ac.attendance_status,
        attendance_percentage=ac.attendance_percentage,
        fee_clearance_status=ac.fee_clearance_status,
        instructions=ac.instructions,
        qr_payload=ac.qr_payload,
        created_at=ac.created_at,
    )


@router.get("/me/admit-cards", response_model=List[s.AdmitCardOut])
def get_my_admit_cards(
    user: m.User = Depends(require_roles(STUDENT, PARENT)),
    db: Session = Depends(get_db),
):
    """Retrieve all active admit cards / hall tickets for the signed-in student."""
    sp = student_profile_for(db, user)
    if not sp:
        return []
    cards = (
        db.scalars(
            select(m.AdmitCard)
            .where(m.AdmitCard.student_id == sp.id)
            .order_by(m.AdmitCard.created_at.desc())
        )
        .all()
    )
    return [_admit_card_to_out(c) for c in cards]


@router.get("/admit-cards/verify/{qr_payload}", response_model=s.AdmitCardVerificationOut)
def verify_admit_card_qr(
    qr_payload: str,
    user: m.User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Verify an admit card at the exam center gate via QR code payload."""
    card = db.scalar(select(m.AdmitCard).where(m.AdmitCard.qr_payload == qr_payload.strip()))
    if not card:
        return s.AdmitCardVerificationOut(
            is_valid=False,
            card=None,
            message="Invalid QR Code: No matching admit card found in Surat Examination Database.",
        )
    if card.status == "cancelled":
        return s.AdmitCardVerificationOut(
            is_valid=False,
            card=_admit_card_to_out(card),
            message="Admit Card has been CANCELLED by the Center Superintendent.",
        )
    return s.AdmitCardVerificationOut(
        is_valid=True,
        card=_admit_card_to_out(card),
        message=f"Verified Candidate: {card.student.user.full_name} • Seat: {card.room_no} / {card.desk_no}",
    )


@router.get("/admit-cards/{admit_card_id}", response_model=s.AdmitCardOut)
def get_admit_card_by_id(
    admit_card_id: int,
    user: m.User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Get single admit card details for print rendering."""
    card = get_or_404(db, m.AdmitCard, admit_card_id, "Admit Card")
    if user.role in (STUDENT, PARENT):
        sp = student_profile_for(db, user)
        if not sp or sp.id != card.student_id:
            raise HTTPException(status.HTTP_403_FORBIDDEN, "Cannot view admit card of another student")
    elif user.role in ADMIN_ROLES:
        ensure_branch(user, card.branch_id)
    return _admit_card_to_out(card)


@router.patch("/admit-cards/{admit_card_id}", response_model=s.AdmitCardOut)
def update_admit_card(
    admit_card_id: int,
    body: s.AdmitCardPatch,
    user: m.User = Depends(require_roles(*ADMIN_ROLES, FACULTY)),
    db: Session = Depends(get_db),
):
    """Update seat allocation, room, or status for an admit card."""
    card = get_or_404(db, m.AdmitCard, admit_card_id, "Admit Card")
    ensure_branch(user, card.branch_id)
    for field, val in body.model_dump(exclude_unset=True).items():
        setattr(card, field, val)
    db.commit()
    db.refresh(card)
    return _admit_card_to_out(card)


@router.delete("/admit-cards/{admit_card_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_admit_card(
    admit_card_id: int,
    user: m.User = Depends(require_roles(*ADMIN_ROLES)),
    db: Session = Depends(get_db),
):
    """Delete an individual admit card."""
    card = get_or_404(db, m.AdmitCard, admit_card_id, "Admit Card")
    ensure_branch(user, card.branch_id)
    db.delete(card)
    db.commit()
    return None


@router.post("/{exam_id}/admit-cards/generate", response_model=s.AdmitCardBatchSummaryOut, status_code=status.HTTP_201_CREATED)
def generate_batch_admit_cards(
    exam_id: int,
    body: s.GenerateBatchAdmitCardsIn,
    user: m.User = Depends(require_roles(*ADMIN_ROLES, FACULTY)),
    db: Session = Depends(get_db),
):
    """Bulk generate CBSE Hall Tickets / Admit Cards for all students in the exam's batch."""
    exam = get_or_404(db, m.Exam, exam_id, "Exam")
    ensure_branch(user, exam.branch_id)
    br = db.get(m.Branch, exam.branch_id)

    # Get enrolled students for batch
    enrollments = (
        db.scalars(
            select(m.Enrollment)
            .where(m.Enrollment.batch_id == exam.batch_id)
        )
        .all()
    )
    if not enrollments:
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "No active students enrolled in this exam batch")

    # Sort students deterministically by admission_no
    enrollments.sort(key=lambda e: (e.student.admission_no if e.student else ""))

    rooms = [body.room_prefix.strip()] + [r.strip() for r in (body.additional_rooms or []) if r.strip()]
    if not rooms:
        rooms = ["Room 101 (Hall A)"]

    desks_per_room = max(1, body.desks_per_room)
    center_name = body.center_name or f"Study Circle Academic Campus, {br.name if br else 'Surat'}"
    center_code = body.center_code or f"SC-{br.code if br else 'SUR'}-01"
    instructions = body.custom_instructions or DEFAULT_EXAM_INSTRUCTIONS

    created_or_updated: List[m.AdmitCard] = []

    for idx, enr in enumerate(enrollments):
        sp = enr.student
        if not sp:
            continue

        room_idx = idx // desks_per_room
        desk_idx = (idx % desks_per_room) + 1
        room_name = rooms[room_idx] if room_idx < len(rooms) else f"Overflow Hall - Room {101 + room_idx}"
        desk_name = f"D-{desk_idx:02d}"

        # Roll Number: e.g. SUR-10-02-004
        class_str = sp.class_level or (exam.batch.class_level if exam.batch else "CBSE")
        roll_pfx = body.roll_prefix or f"SUR-{class_str}-{exam.batch_id:02d}"
        roll_num = f"{roll_pfx}-{sp.id:03d}"
        qr_code = f"SC-SURAT-HT:EX{exam.id}:ST{sp.id}:RL{roll_num}"

        # Attendance check
        att_records = db.scalars(select(m.AttendanceRecord).where(m.AttendanceRecord.student_id == sp.id)).all()
        total_att = len(att_records)
        present_att = sum(1 for r in att_records if r.status in ("present", "late"))
        att_pct = round((present_att / total_att) * 100, 1) if total_att > 0 else 100.0

        if att_pct >= 75.0:
            att_status = "eligible"
        elif att_pct >= 65.0:
            att_status = "conditionally_permitted"
        else:
            att_status = "shortage_warning"

        # Fee clearance check
        invs = db.scalars(select(m.FeeInvoice).where(m.FeeInvoice.student_id == sp.id)).all()
        tot_billed = sum(i.amount for i in invs)
        tot_paid = sum(sum(p.amount for p in i.payments) for i in invs)
        balance = max(tot_billed - tot_paid, 0)
        fee_status = "cleared" if balance == 0 else "pending_clearance"

        # Check existing
        card = db.scalar(
            select(m.AdmitCard).where(m.AdmitCard.exam_id == exam.id, m.AdmitCard.student_id == sp.id)
        )
        if card:
            card.roll_number = roll_num
            card.center_name = center_name
            card.center_code = center_code
            card.room_no = room_name
            card.desk_no = desk_name
            card.reporting_time = body.reporting_time
            card.exam_start_time = body.exam_start_time
            card.exam_end_time = body.exam_end_time
            card.attendance_status = att_status
            card.attendance_percentage = att_pct
            card.fee_clearance_status = fee_status
            card.instructions = instructions
            card.qr_payload = qr_code
        else:
            card = m.AdmitCard(
                branch_id=exam.branch_id,
                exam_id=exam.id,
                student_id=sp.id,
                roll_number=roll_num,
                center_name=center_name,
                center_code=center_code,
                room_no=room_name,
                desk_no=desk_name,
                reporting_time=body.reporting_time,
                exam_start_time=body.exam_start_time,
                exam_end_time=body.exam_end_time,
                status="active",
                attendance_status=att_status,
                attendance_percentage=att_pct,
                fee_clearance_status=fee_status,
                instructions=instructions,
                qr_payload=qr_code,
            )
            db.add(card)

        created_or_updated.append(card)

    db.commit()
    for c in created_or_updated:
        db.refresh(c)

    out_cards = [_admit_card_to_out(c) for c in created_or_updated]
    eligible_count = sum(1 for c in created_or_updated if c.attendance_status == "eligible")
    conditional_count = sum(1 for c in created_or_updated if c.attendance_status != "eligible")

    return s.AdmitCardBatchSummaryOut(
        exam_id=exam.id,
        exam_title=exam.title,
        batch_name=exam.batch.name if exam.batch else "",
        class_level=exam.batch.class_level if exam.batch else "",
        exam_date=exam.exam_date,
        total_generated=len(out_cards),
        eligible_count=eligible_count,
        conditional_count=conditional_count,
        admit_cards=out_cards,
    )


@router.get("/{exam_id}/admit-cards", response_model=List[s.AdmitCardOut])
def list_exam_admit_cards(
    exam_id: int,
    room_no: Optional[str] = Query(None),
    status_filter: Optional[str] = Query(None, alias="status"),
    search: Optional[str] = Query(None),
    user: m.User = Depends(require_roles(*ADMIN_ROLES, FACULTY)),
    db: Session = Depends(get_db),
):
    """List and filter all hall tickets generated for this exam."""
    exam = get_or_404(db, m.Exam, exam_id, "Exam")
    ensure_branch(user, exam.branch_id)

    q = select(m.AdmitCard).where(m.AdmitCard.exam_id == exam.id)
    if room_no:
        q = q.where(m.AdmitCard.room_no == room_no)
    if status_filter:
        q = q.where(m.AdmitCard.status == status_filter)

    cards = list(db.scalars(q.order_by(m.AdmitCard.room_no.asc(), m.AdmitCard.desk_no.asc())))
    if search:
        s_low = search.strip().lower()
        cards = [
            c for c in cards
            if s_low in (c.student.user.full_name or "").lower()
            or s_low in (c.roll_number or "").lower()
            or s_low in (c.student.admission_no or "").lower()
            or s_low in (c.room_no or "").lower()
            or s_low in (c.desk_no or "").lower()
        ]

    return [_admit_card_to_out(c) for c in cards]


