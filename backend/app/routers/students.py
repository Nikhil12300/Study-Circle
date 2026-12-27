from __future__ import annotations
from datetime import date
from typing import List, Optional
import urllib.parse

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy import func, or_, select
from sqlalchemy.orm import Session

from .. import models as m
from .. import schemas as s
from ..database import get_db
from ..deps import ADMIN_ROLES, ensure_branch, get_current_user, read_branch, require_roles, write_branch
from ..security import hash_password
from ..services import (
    email_taken,
    faculty_profile_for,
    generate_admission_no,
    get_or_404,
    student_out,
    student_profile_for,
)
from .exams import calculate_grade

router = APIRouter(prefix="/students", tags=["students"])
FACULTY = m.Role.faculty.value
STUDENT = m.Role.student.value
PARENT = m.Role.parent.value
STUDENT_ROLES = (m.Role.student.value, m.Role.parent.value)


def _faculty_student_ids(db: Session, user: m.User):
    """Subquery of student ids enrolled in batches taught by this faculty member."""
    fp = faculty_profile_for(db, user)
    return select(m.Enrollment.student_id).join(m.Batch, m.Batch.id == m.Enrollment.batch_id).where(
        m.Batch.faculty_id == (fp.id if fp else -1)
    )


@router.post("", response_model=s.StudentOut, status_code=201)
def create_student(body: s.StudentIn, user: m.User = Depends(require_roles(*ADMIN_ROLES)), db: Session = Depends(get_db)):
    branch_id = write_branch(user, body.branch_id)
    branch = get_or_404(db, m.Branch, branch_id, "Branch")
    if email_taken(db, body.email):
        raise HTTPException(status.HTTP_409_CONFLICT, "Email already registered")

    parent_user = None
    if body.guardian_email:
        p_email = body.guardian_email.lower()
        if p_email == body.email.lower():
            raise HTTPException(status.HTTP_400_BAD_REQUEST, "Student and parent cannot use the same email address")
        existing_parent = db.scalar(select(m.User).where(func.lower(m.User.email) == p_email))
        if existing_parent:
            if existing_parent.role != PARENT:
                raise HTTPException(status.HTTP_409_CONFLICT, "Guardian email is already registered with another role")
            parent_user = existing_parent
        else:
            parent_pw = body.parent_password or "Welcome@123"
            parent_user = m.User(
                email=p_email,
                password_hash=hash_password(parent_pw),
                full_name=body.guardian_name or f"Parent of {body.full_name}",
                phone=body.guardian_phone or "",
                role=PARENT,
                branch_id=branch_id,
            )
            db.add(parent_user)
            db.flush()

    u = m.User(email=body.email.lower(), password_hash=hash_password(body.password), full_name=body.full_name,
               phone=body.phone, role=STUDENT, branch_id=branch_id)
    admission_no = generate_admission_no(db, branch)
    p = m.StudentProfile(
        user=u,
        parent_user=parent_user,
        parent_user_id=parent_user.id if parent_user else None,
        branch_id=branch_id,
        admission_no=admission_no,
        class_level=body.class_level,
        guardian_name=body.guardian_name,
        guardian_phone=body.guardian_phone,
        guardian_email=body.guardian_email.lower() if body.guardian_email else None,
    )
    db.add_all([u, p])
    try:
        db.commit()
    except Exception:
        db.rollback()
        # Retry with freshly computed admission number in case of race condition
        admission_no = generate_admission_no(db, branch)
        p.admission_no = admission_no
        db.add_all([u, p])
        db.commit()
    return student_out(p)


@router.get("", response_model=List[s.StudentOut])
def list_students(
    branch_id: Optional[int] = None,
    class_level: Optional[str] = None,
    q: Optional[str] = Query(None, description="Search name, email or admission number"),
    limit: int = Query(100, ge=1, le=500),
    offset: int = Query(0, ge=0),
    user: m.User = Depends(require_roles(*ADMIN_ROLES, FACULTY)),
    db: Session = Depends(get_db),
):
    stmt = select(m.StudentProfile).join(m.User, m.User.id == m.StudentProfile.user_id)
    scope = read_branch(user, branch_id)
    if scope is not None:
        stmt = stmt.where(m.StudentProfile.branch_id == scope)
    if user.role == FACULTY:
        stmt = stmt.where(m.StudentProfile.id.in_(_faculty_student_ids(db, user)))
    if class_level:
        stmt = stmt.where(m.StudentProfile.class_level == class_level)
    if q:
        like = f"%{q.lower()}%"
        stmt = stmt.where(or_(func.lower(m.User.full_name).like(like), func.lower(m.User.email).like(like),
                              func.lower(m.StudentProfile.admission_no).like(like)))
    stmt = stmt.order_by(m.User.full_name).limit(limit).offset(offset)
    return [student_out(p) for p in db.scalars(stmt).unique()]


@router.get("/me", response_model=s.StudentOut)
def my_profile(user: m.User = Depends(require_roles(STUDENT, PARENT)), db: Session = Depends(get_db)):
    prof = student_profile_for(db, user)
    if not prof:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Profile not found")
    return student_out(prof)


@router.get("/{student_id}", response_model=s.StudentOut)
def get_student(student_id: int, user: m.User = Depends(get_current_user), db: Session = Depends(get_db)):
    p = get_or_404(db, m.StudentProfile, student_id, "Student")
    if user.role == STUDENT:
        if p.user_id != user.id:
            raise HTTPException(status.HTTP_404_NOT_FOUND, "Student not found")
    elif user.role == PARENT:
        if p.parent_user_id != user.id:
            raise HTTPException(status.HTTP_404_NOT_FOUND, "Student not found")
    else:
        ensure_branch(user, p.branch_id)
        if user.role == FACULTY and p.id not in set(db.scalars(_faculty_student_ids(db, user))):
            raise HTTPException(status.HTTP_404_NOT_FOUND, "Student not found")
    return student_out(p)


@router.patch("/{student_id}", response_model=s.StudentOut)
def update_student(student_id: int, body: s.StudentPatch, user: m.User = Depends(require_roles(*ADMIN_ROLES)), db: Session = Depends(get_db)):
    p = get_or_404(db, m.StudentProfile, student_id, "Student")
    ensure_branch(user, p.branch_id)
    data = body.model_dump(exclude_unset=True)
    for k in ("full_name", "phone", "is_active"):
        if k in data:
            setattr(p.user, k, data[k])
    for k in ("class_level", "guardian_name", "guardian_phone", "guardian_email"):
        if k in data:
            setattr(p, k, data[k])
    db.commit()
    return student_out(p)


@router.post("/{student_id}/parent-credentials", response_model=s.ParentCredentialsOut)
def manage_parent_credentials(
    student_id: int,
    body: s.ParentCredentialsIn,
    user: m.User = Depends(require_roles(*ADMIN_ROLES)),
    db: Session = Depends(get_db),
):
    p = get_or_404(db, m.StudentProfile, student_id, "Student")
    ensure_branch(user, p.branch_id)

    p_email = body.guardian_email.lower()
    if p_email == p.user.email.lower():
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "Parent email cannot be identical to student email")

    parent_user = p.parent_user
    if parent_user:
        # Check if the new email belongs to another user
        if parent_user.email.lower() != p_email and email_taken(db, p_email):
            raise HTTPException(status.HTTP_409_CONFLICT, "Guardian email already taken by another user")
        parent_user.email = p_email
        parent_user.password_hash = hash_password(body.password)
        if body.guardian_name:
            parent_user.full_name = body.guardian_name
            p.guardian_name = body.guardian_name
        if body.guardian_phone:
            parent_user.phone = body.guardian_phone
            p.guardian_phone = body.guardian_phone
        p.guardian_email = p_email
        db.commit()
        return s.ParentCredentialsOut(
            student_id=p.id,
            parent_user_id=parent_user.id,
            parent_email=parent_user.email,
            parent_name=parent_user.full_name,
            message="Parent credentials updated successfully",
        )
    else:
        existing_user = db.scalar(select(m.User).where(func.lower(m.User.email) == p_email))
        if existing_user:
            if existing_user.role != PARENT:
                raise HTTPException(status.HTTP_409_CONFLICT, "Email is already registered with a non-parent role")
            parent_user = existing_user
            parent_user.password_hash = hash_password(body.password)
            if body.guardian_name:
                parent_user.full_name = body.guardian_name
            if body.guardian_phone:
                parent_user.phone = body.guardian_phone
        else:
            parent_user = m.User(
                email=p_email,
                password_hash=hash_password(body.password),
                full_name=body.guardian_name or p.guardian_name or f"Parent of {p.user.full_name}",
                phone=body.guardian_phone or p.guardian_phone or "",
                role=PARENT,
                branch_id=p.branch_id,
            )
            db.add(parent_user)
            db.flush()

        p.parent_user_id = parent_user.id
        p.guardian_email = p_email
        if body.guardian_name:
            p.guardian_name = body.guardian_name
        if body.guardian_phone:
            p.guardian_phone = body.guardian_phone
        db.commit()
        return s.ParentCredentialsOut(
            student_id=p.id,
            parent_user_id=parent_user.id,
            parent_email=parent_user.email,
            parent_name=parent_user.full_name,
            message="Parent account created and linked successfully",
        )


def _clean_phone(phone: Optional[str]) -> str:
    if not phone:
        return ""
    digits = "".join(ch for ch in str(phone) if ch.isdigit())
    if len(digits) == 10:
        return f"91{digits}"
    return digits


def _compute_student_ai_analytics(
    db: Session,
    sp: m.StudentProfile,
    scholastic_items: List[s.ReportCardScholasticItem],
    overall_out: s.ReportCardOverall,
    att_out: s.ReportCardAttendance,
    branch: Optional[m.Branch],
) -> s.StudentAIExamAnalyticsOut:
    user = sp.user
    s_name = user.full_name if user else "Student"
    g_name = sp.guardian_name or "Parent"
    clean_p = _clean_phone(sp.guardian_phone)
    b_name = branch.name if branch else "Study Circle"
    b_phone = branch.phone if branch else "+91 98250 11001"

    # 1. Peer rank & percentile in same branch and class_level
    peers = db.scalars(
        select(m.StudentProfile).where(
            m.StudentProfile.branch_id == sp.branch_id,
            m.StudentProfile.class_level == sp.class_level,
        )
    ).all()
    peer_count = max(len(peers), 1)

    if peer_count > 1:
        scores = []
        for p in peers:
            res_list = db.scalars(select(m.ExamResult).where(m.ExamResult.student_id == p.id)).all()
            if res_list:
                tot_s = sum(r.marks_obtained or 0.0 for r in res_list if not r.is_absent)
                tot_m = sum(r.exam.total_marks for r in res_list if r.exam and not r.is_absent)
                pct = (tot_s / tot_m) * 100.0 if tot_m > 0 else 0.0
            else:
                pct = 0.0
            scores.append((p.id, pct))
        scores.sort(key=lambda x: x[1], reverse=True)
        rank = next((idx + 1 for idx, (sid, _) in enumerate(scores) if sid == sp.id), 1)
    else:
        rank = 1

    percentile = round(max(((peer_count - rank + 1) / peer_count) * 100.0, 1.0), 1)

    # 2. Subject Breakdown
    subjects_map = {}
    for item in scholastic_items:
        sub = item.subject or "CBSE General"
        subjects_map.setdefault(sub, []).append(item)

    subject_breakdown = []
    weakest_subs = []
    strongest_subs = []

    for sub, items in subjects_map.items():
        tot_m = sum(it.total_marks for it in items)
        tot_s = sum(it.marks_obtained or 0.0 for it in items if not it.is_absent)
        sub_pct = round((tot_s / tot_m) * 100.0, 1) if tot_m > 0 else 0.0
        sub_grade = calculate_grade(sub_pct, False)[0] or "—"

        if len(items) >= 2:
            prev_pct = items[-2].percentage or 0.0
            curr_pct = items[-1].percentage or 0.0
            if curr_pct >= prev_pct + 4.0:
                trend = "improving"
            elif curr_pct <= prev_pct - 4.0:
                trend = "declining"
            else:
                trend = "steady"
        else:
            trend = "steady"

        subject_breakdown.append(
            s.SubjectAnalyticsItem(
                subject=sub,
                tests_count=len(items),
                total_marks=tot_m,
                scored_marks=round(tot_s, 1),
                percentage=sub_pct,
                grade=sub_grade,
                trend=trend,
            )
        )
        if sub_pct >= 75.0:
            strongest_subs.append((sub, sub_pct, sub_grade))
        elif sub_pct < 65.0:
            weakest_subs.append((sub, sub_pct, sub_grade))

    subject_breakdown.sort(key=lambda s_item: s_item.percentage, reverse=True)

    # 3. Strengths
    strengths = []
    for sub, p_val, gr in strongest_subs[:2]:
        strengths.append(f"Strong academic performance in {sub} ({p_val}% • Grade {gr}).")
    if overall_out.tests_absent == 0 and overall_out.tests_taken > 0:
        strengths.append("Consistent exam attendance with 0 unexcused test absences.")
    if percentile >= 75.0:
        strengths.append(f"Ranked in top {100 - int(percentile)}% cohort tier ({percentile}th percentile) across {b_name} campus.")
    if not strengths:
        strengths.append(f"Successfully cleared {overall_out.tests_passed} out of {overall_out.tests_taken} scheduled curriculum tests.")

    # 4. Growth Areas
    growth_areas = []
    for sub, p_val, gr in weakest_subs[:2]:
        growth_areas.append(f"{sub} score average ({p_val}%) requires dedicated doubt-clearing and numerical practice.")
    if att_out.percentage < 75.0:
        growth_areas.append(f"Attendance deficit ({att_out.percentage}%) is below CBSE 75% board examination eligibility requirement.")
    if overall_out.tests_absent > 0:
        growth_areas.append(f"Missed {overall_out.tests_absent} scheduled test(s); compensatory revision drills recommended.")
    if not growth_areas:
        growth_areas.append("Target 95%+ precision on high-weightage multi-step CBSE board questions.")

    # 5. Recommendations
    recommendations = []
    if weakest_subs:
        recommendations.append(f"Attend weekly faculty doubt clinic for {weakest_subs[0][0]} on Tuesday & Thursday.")
    else:
        recommendations.append("Attend advanced problem-solving sessions for Olympiad & CBSE exemplar questions.")
    recommendations.append("Practice 3 timed sample papers under strict 3-hour CBSE exam conditions.")
    recommendations.append("Maintain an active mistakes notebook and revise formula charts daily for 30 minutes.")

    # 6. Readiness Score & Tier
    readiness_score = int(round(min(max(0.70 * overall_out.aggregate_percentage + 0.30 * att_out.percentage, 0), 100)))
    if readiness_score >= 88:
        readiness_tier = "CBSE Board Exemplary (Projected 90%+)"
    elif readiness_score >= 75:
        readiness_tier = "Board Exam Ready (Projected 75–89%)"
    elif readiness_score >= 55:
        readiness_tier = "Targeted Revision Required (Projected 60–74%)"
    else:
        readiness_tier = "Critical Intervention (Remedial Coaching Recommended)"

    # 7. WhatsApp Progress Message
    str_bullet = "\n".join(f"• {st}" for st in strengths[:2])
    gw_bullet = "\n".join(f"• {gw}" for gw in growth_areas[:2])
    rec_bullet = "\n".join(f"• {rc}" for rc in recommendations[:2])

    wa_msg = (
        f"📊 *STUDY CIRCLE CBSE STUDENT PROGRESS CARD*\n\n"
        f"Dear {g_name},\n\n"
        f"Academic performance summary for your ward *{s_name}* (Class {sp.class_level}th CBSE • Adm: *{sp.admission_no}*):\n\n"
        f"📈 *Scholastic Summary*:\n"
        f"• Aggregate Percentage: *{overall_out.aggregate_percentage}%* (Grade: *{overall_out.overall_grade}*)\n"
        f"• Percentile Ranking: *{percentile}th Percentile* (Rank #{rank} of {peer_count})\n"
        f"• CBSE Board Readiness: *{readiness_score}/100* ({readiness_tier})\n"
        f"• Roll Call Attendance: *{att_out.percentage}%* ({'✓ Board Eligible' if att_out.board_eligible else '⚠️ Attendance Shortage'})\n\n"
        f"🌟 *Key Strengths*:\n{str_bullet}\n\n"
        f"🎯 *Focus Areas*:\n{gw_bullet}\n\n"
        f"👨‍🏫 *Faculty Action Plan*:\n{rec_bullet}\n\n"
        f"For detailed subject breakdown, contact branch desk at {b_phone} ({b_name} Campus).\n\n"
        f"Warm regards,\n"
        f"Academic Dean & Evaluation Cell\n"
        f"Study Circle Surat"
    )

    wa_url = (
        f"https://api.whatsapp.com/send?phone={clean_p}&text={urllib.parse.quote(wa_msg)}"
        if clean_p
        else f"https://api.whatsapp.com/send?text={urllib.parse.quote(wa_msg)}"
    )

    return s.StudentAIExamAnalyticsOut(
        student_id=sp.id,
        student_name=s_name,
        admission_no=sp.admission_no,
        class_level=sp.class_level,
        branch_name=b_name,
        branch_phone=b_phone,
        guardian_name=g_name,
        guardian_phone=sp.guardian_phone or "",
        aggregate_percentage=overall_out.aggregate_percentage,
        overall_grade=overall_out.overall_grade,
        percentile_rank=percentile,
        batch_rank=rank,
        batch_total_students=peer_count,
        readiness_score=readiness_score,
        readiness_tier=readiness_tier,
        attendance_pct=att_out.percentage,
        board_eligible=att_out.board_eligible,
        subject_breakdown=subject_breakdown,
        strengths=strengths,
        growth_areas=growth_areas,
        faculty_recommendations=recommendations,
        whatsapp_progress_message=wa_msg,
        whatsapp_url=wa_url,
    )


def _build_report_card(db: Session, sp: m.StudentProfile) -> s.StudentReportCardOut:
    today = date.today()
    branch = db.get(m.Branch, sp.branch_id)
    user = sp.user

    # Enrolled batches
    enrolled_batches = list(
        db.scalars(
            select(m.Batch)
            .join(m.Enrollment, m.Enrollment.batch_id == m.Batch.id)
            .where(m.Enrollment.student_id == sp.id)
        )
    )
    enrolled_batch_ids = [b.id for b in enrolled_batches]
    batch_names = [b.name for b in enrolled_batches]

    # Attendance
    att_records = list(
        db.scalars(
            select(m.AttendanceRecord).where(m.AttendanceRecord.student_id == sp.id)
        )
    )
    total_classes = len(att_records)
    present_cnt = sum(1 for r in att_records if r.status == "present")
    late_cnt = sum(1 for r in att_records if r.status == "late")
    absent_cnt = sum(1 for r in att_records if r.status == "absent")
    leave_cnt = sum(1 for r in att_records if r.status == "leave")
    attended = present_cnt + late_cnt
    att_pct = round((attended / total_classes) * 100.0, 1) if total_classes else 0.0
    board_eligible = att_pct >= 75.0

    att_out = s.ReportCardAttendance(
        total_classes=total_classes,
        present=present_cnt,
        late=late_cnt,
        absent=absent_cnt,
        leave=leave_cnt,
        percentage=att_pct,
        board_eligible=board_eligible,
    )

    # Scholastic marks
    scholastic_items: List[s.ReportCardScholasticItem] = []
    total_max_marks = 0.0
    total_scored_marks = 0.0
    tests_taken = 0
    tests_passed = 0
    tests_absent = 0

    if enrolled_batch_ids:
        exams = list(
            db.scalars(
                select(m.Exam)
                .where(m.Exam.batch_id.in_(enrolled_batch_ids))
                .order_by(m.Exam.exam_date.asc(), m.Exam.id.asc())
            )
        )

        for exam in exams:
            res = next((r for r in exam.results if r.student_id == sp.id), None)
            present_marks = [r.marks_obtained for r in exam.results if not r.is_absent and r.marks_obtained is not None]
            b_avg = round(sum(present_marks) / len(present_marks), 1) if present_marks else None
            h_mark = max(present_marks) if present_marks else None

            marks = res.marks_obtained if res else None
            is_ab = res.is_absent if res else False
            rem = res.remarks if res else ""
            pct = round((marks / exam.total_marks) * 100.0, 1) if (marks is not None and exam.total_marks > 0) else None
            grade, passed = calculate_grade(pct, is_ab)
            if not is_ab and marks is not None:
                passed = marks >= exam.passing_marks

            scholastic_items.append(
                s.ReportCardScholasticItem(
                    exam_id=exam.id,
                    title=exam.title,
                    exam_type=exam.exam_type,
                    subject=exam.subject,
                    batch_name=exam.batch.name if exam.batch else "",
                    exam_date=exam.exam_date,
                    total_marks=exam.total_marks,
                    passing_marks=exam.passing_marks,
                    marks_obtained=marks,
                    is_absent=is_ab,
                    percentage=pct,
                    grade=grade,
                    passed=passed,
                    batch_avg=b_avg,
                    highest_marks=h_mark,
                    remarks=rem,
                )
            )

            total_max_marks += exam.total_marks
            if is_ab:
                tests_absent += 1
            elif marks is not None:
                tests_taken += 1
                total_scored_marks += marks
                if passed:
                    tests_passed += 1

    aggregate_pct = round((total_scored_marks / total_max_marks) * 100.0, 1) if total_max_marks > 0 else 0.0
    overall_grade = calculate_grade(aggregate_pct, False)[0] or "—"
    if aggregate_pct >= 75.0:
        result_status = "PASSED WITH DISTINCTION"
    elif aggregate_pct >= 33.0:
        result_status = "PASSED"
    else:
        result_status = "NEEDS IMPROVEMENT"

    overall_out = s.ReportCardOverall(
        total_max_marks=total_max_marks,
        total_scored=round(total_scored_marks, 1),
        aggregate_percentage=aggregate_pct,
        overall_grade=overall_grade,
        result_status=result_status,
        tests_taken=tests_taken,
        tests_passed=tests_passed,
        tests_absent=tests_absent,
    )

    student_info = s.ReportCardStudentInfo(
        id=sp.id,
        full_name=user.full_name if user else "Student",
        admission_no=sp.admission_no,
        class_level=sp.class_level,
        guardian_name=sp.guardian_name,
        guardian_phone=sp.guardian_phone,
        email=user.email if user else "",
        phone=user.phone if user else "",
        branch_name=branch.name if branch else "Study Circle",
        branch_code=branch.code if branch else "SC",
        branch_address=branch.address if branch else "Surat, Gujarat",
        branch_phone=branch.phone if branch else "+91 98250 11001",
        enrolled_batches=batch_names,
    )

    ai_analytics = _compute_student_ai_analytics(
        db=db,
        sp=sp,
        scholastic_items=scholastic_items,
        overall_out=overall_out,
        att_out=att_out,
        branch=branch,
    )

    return s.StudentReportCardOut(
        academic_session="2026–2027",
        generated_on=today,
        student=student_info,
        attendance=att_out,
        scholastic=scholastic_items,
        overall=overall_out,
        ai_analytics=ai_analytics,
    )


@router.get("/me/report-card", response_model=s.StudentReportCardOut)
def my_report_card(user: m.User = Depends(require_roles(STUDENT, PARENT)), db: Session = Depends(get_db)):
    sp = student_profile_for(db, user)
    if not sp:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Student profile not found")
    return _build_report_card(db, sp)


@router.get("/{student_id}/report-card", response_model=s.StudentReportCardOut)
def get_student_report_card(student_id: int, user: m.User = Depends(get_current_user), db: Session = Depends(get_db)):
    sp = get_or_404(db, m.StudentProfile, student_id, "Student")
    if user.role == STUDENT:
        if sp.user_id != user.id:
            raise HTTPException(status.HTTP_404_NOT_FOUND, "Report card not found")
    elif user.role == PARENT:
        if sp.parent_user_id != user.id:
            raise HTTPException(status.HTTP_404_NOT_FOUND, "Report card not found")
    else:
        ensure_branch(user, sp.branch_id)
        if user.role == FACULTY and sp.id not in set(db.scalars(_faculty_student_ids(db, user))):
            raise HTTPException(status.HTTP_404_NOT_FOUND, "Report card not found")
    return _build_report_card(db, sp)

