from __future__ import annotations
from datetime import date, datetime
from typing import Dict, List, Optional

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy import case, func, select
from sqlalchemy.orm import Session

from .. import models as m
from .. import schemas as s
from ..database import get_db
from ..deps import ADMIN_ROLES, ensure_branch, get_current_user, read_branch, require_roles
from ..services import get_or_404, student_profile_for
from .batches import load_batch

router = APIRouter(prefix="/reports", tags=["reports"])
SUPER = m.Role.super_admin.value


def _count(db: Session, model, branch_id: Optional[int], *extra) -> int:
    stmt = select(func.count()).select_from(model)
    if branch_id is not None:
        stmt = stmt.where(model.branch_id == branch_id)
    for cond in extra:
        stmt = stmt.where(cond)
    return db.scalar(stmt) or 0


def _fee_totals(db: Session, branch_id: Optional[int]) -> Dict:
    inv_q = select(func.coalesce(func.sum(m.FeeInvoice.amount), 0))
    pay_q = select(func.coalesce(func.sum(m.FeePayment.amount), 0))
    if branch_id is not None:
        inv_q = inv_q.where(m.FeeInvoice.branch_id == branch_id)
        pay_q = pay_q.where(m.FeePayment.branch_id == branch_id)
    billed, collected = db.scalar(inv_q), db.scalar(pay_q)

    # Overdue = outstanding balance on invoices already past their due date.
    paid_per_inv = (
        select(m.FeePayment.invoice_id.label("iid"), func.sum(m.FeePayment.amount).label("paid"))
        .group_by(m.FeePayment.invoice_id).subquery()
    )
    over_q = (
        select(func.coalesce(func.sum(m.FeeInvoice.amount - func.coalesce(paid_per_inv.c.paid, 0)), 0))
        .select_from(m.FeeInvoice)
        .outerjoin(paid_per_inv, paid_per_inv.c.iid == m.FeeInvoice.id)
        .where(m.FeeInvoice.due_date < date.today(), m.FeeInvoice.amount > func.coalesce(paid_per_inv.c.paid, 0))
    )
    if branch_id is not None:
        over_q = over_q.where(m.FeeInvoice.branch_id == branch_id)
    return {"billed": billed, "collected": collected, "outstanding": billed - collected, "overdue": db.scalar(over_q)}


def _attendance_today(db: Session, branch_id: Optional[int]) -> Dict:
    stmt = select(
        func.count(),
        func.coalesce(func.sum(case((m.AttendanceRecord.status.in_(("present", "late")), 1), else_=0)), 0),
    ).where(m.AttendanceRecord.on_date == date.today())
    if branch_id is not None:
        stmt = stmt.where(m.AttendanceRecord.branch_id == branch_id)
    total, attended = db.execute(stmt).one()
    return {"marked": total, "attended": int(attended), "percentage": round(100 * attended / total, 1) if total else None}


def _snapshot(db: Session, branch_id: Optional[int]) -> Dict:
    return {
        "students": _count(db, m.StudentProfile, branch_id),
        "faculty": _count(db, m.FacultyProfile, branch_id),
        "batches": _count(db, m.Batch, branch_id, m.Batch.is_active.is_(True)),
        "attendance_today": _attendance_today(db, branch_id),
        "fees": _fee_totals(db, branch_id),
    }


@router.get("/dashboard")
def dashboard(branch_id: Optional[int] = None, user: m.User = Depends(require_roles(*ADMIN_ROLES)), db: Session = Depends(get_db)):
    """Headline numbers. Branch admins always get their own branch; super admin gets all unless filtered."""
    scope = read_branch(user, branch_id)
    return {"scope": "all" if scope is None else scope, **_snapshot(db, scope)}


@router.get("/branches")
def branch_comparison(user: m.User = Depends(require_roles(SUPER)), db: Session = Depends(get_db)):
    """One row per branch for the central admin's comparison view."""
    rows = []
    for b in db.scalars(select(m.Branch).order_by(m.Branch.name)):
        rows.append({"branch_id": b.id, "code": b.code, "name": b.name, "city": b.city, "is_active": b.is_active, **_snapshot(db, b.id)})
    return rows


@router.get("/attendance")
def batch_attendance_report(
    batch_id: int,
    date_from: Optional[date] = None,
    date_to: Optional[date] = None,
    user: m.User = Depends(require_roles(*ADMIN_ROLES, m.Role.faculty.value)),
    db: Session = Depends(get_db),
):
    """Per-student attendance percentage for one batch."""
    batch = load_batch(db, user, batch_id)
    stmt = (
        select(
            m.StudentProfile.id, m.User.full_name, m.StudentProfile.admission_no,
            func.count(m.AttendanceRecord.id),
            func.coalesce(func.sum(case((m.AttendanceRecord.status.in_(("present", "late")), 1), else_=0)), 0),
        )
        .select_from(m.Enrollment)
        .join(m.StudentProfile, m.StudentProfile.id == m.Enrollment.student_id)
        .join(m.User, m.User.id == m.StudentProfile.user_id)
        .outerjoin(
            m.AttendanceRecord,
            (m.AttendanceRecord.student_id == m.StudentProfile.id) & (m.AttendanceRecord.batch_id == batch.id)
            & (m.AttendanceRecord.on_date >= (date_from or date.min)) & (m.AttendanceRecord.on_date <= (date_to or date.max)),
        )
        .where(m.Enrollment.batch_id == batch.id)
        .group_by(m.StudentProfile.id, m.User.full_name, m.StudentProfile.admission_no)
        .order_by(m.User.full_name)
    )
    return {
        "batch_id": batch.id, "batch_name": batch.name,
        "students": [
            {"student_id": sid, "full_name": name, "admission_no": adm, "sessions": total, "attended": int(att),
             "percentage": round(100 * att / total, 1) if total else None}
            for sid, name, adm, total, att in db.execute(stmt).all()
        ],
    }


@router.get("/fees/monthly")
def monthly_collection(
    year: int = Query(default_factory=lambda: date.today().year, ge=2000, le=2100),
    branch_id: Optional[int] = None,
    user: m.User = Depends(require_roles(*ADMIN_ROLES)),
    db: Session = Depends(get_db),
):
    """Collections per calendar month (computed in Python to stay portable across SQLite/PostgreSQL)."""
    scope = read_branch(user, branch_id)
    stmt = select(m.FeePayment.paid_on, m.FeePayment.amount).where(m.FeePayment.paid_on >= date(year, 1, 1), m.FeePayment.paid_on <= date(year, 12, 31))
    if scope is not None:
        stmt = stmt.where(m.FeePayment.branch_id == scope)
    months = [0] * 12
    for paid_on, amount in db.execute(stmt):
        months[paid_on.month - 1] += amount
    return {"year": year, "months": [{"month": i + 1, "collected": v} for i, v in enumerate(months)], "total": sum(months)}


@router.get("/fees/defaulters")
def defaulters(branch_id: Optional[int] = None, user: m.User = Depends(require_roles(*ADMIN_ROLES)), db: Session = Depends(get_db)):
    """Students with overdue balances, largest first."""
    scope = read_branch(user, branch_id)
    stmt = select(m.FeeInvoice).where(m.FeeInvoice.due_date < date.today())
    if scope is not None:
        stmt = stmt.where(m.FeeInvoice.branch_id == scope)
    totals: Dict[int, int] = {}
    for inv in db.scalars(stmt):
        bal = inv.amount - sum(p.amount for p in inv.payments)
        if bal > 0:
            totals[inv.student_id] = totals.get(inv.student_id, 0) + bal
    out = []
    for sid, bal in totals.items():
        sp = db.get(m.StudentProfile, sid)
        out.append({"student_id": sid, "full_name": sp.user.full_name, "admission_no": sp.admission_no,
                    "branch_id": sp.branch_id, "guardian_phone": sp.guardian_phone, "overdue_balance": bal})
    return sorted(out, key=lambda r: -r["overdue_balance"])


def _cbse_grade_str(pct: Optional[float]) -> str:
    if pct is None:
        return "—"
    if pct >= 90:
        return "A1"
    if pct >= 80:
        return "A2"
    if pct >= 70:
        return "B1"
    if pct >= 60:
        return "B2"
    if pct >= 50:
        return "C1"
    if pct >= 40:
        return "C2"
    if pct >= 33:
        return "D"
    return "E"


def _compute_student_trends(db: Session, sp: m.StudentProfile) -> s.StudentPerformanceTrendsOut:
    user = sp.user
    s_name = user.full_name if user else "Student"
    branch = db.get(m.Branch, sp.branch_id)
    b_name = branch.name if branch else "Study Circle Surat"

    # 1. Attendance Summary
    att_stmt = select(
        func.count(),
        func.coalesce(func.sum(case((m.AttendanceRecord.status.in_(("present", "late")), 1), else_=0)), 0),
    ).where(m.AttendanceRecord.student_id == sp.id)
    att_total, att_present = db.execute(att_stmt).one()
    attendance_pct = round(100.0 * att_present / att_total, 1) if att_total else 100.0

    # 2. Student's Graded Exam Results
    exam_rows = (
        db.query(m.ExamResult, m.Exam)
        .join(m.Exam, m.ExamResult.exam_id == m.Exam.id)
        .filter(m.ExamResult.student_id == sp.id)
        .order_by(m.Exam.exam_date.asc())
        .all()
    )

    valid_results = []
    for er, ex in exam_rows:
        if er.marks_obtained is not None and ex.total_marks > 0 and not er.is_absent:
            pct_val = round((er.marks_obtained / ex.total_marks) * 100, 1)
            valid_results.append({
                "exam_id": ex.id,
                "title": ex.title,
                "subject": ex.subject,
                "exam_date": ex.exam_date,
                "marks_obtained": er.marks_obtained,
                "total_marks": ex.total_marks,
                "percentage": pct_val,
                "year_month": (ex.exam_date.year, ex.exam_date.month),
            })

    total_tests = len(valid_results)
    cumulative_avg = (
        round(sum(r["percentage"] for r in valid_results) / total_tests, 1)
        if total_tests > 0
        else 0.0
    )

    # 3. Peer Cohort (same branch & class level)
    cohort_sids = [
        row[0]
        for row in db.query(m.StudentProfile.id)
        .join(m.User, m.StudentProfile.user_id == m.User.id)
        .filter(
            m.StudentProfile.branch_id == sp.branch_id,
            m.StudentProfile.class_level == sp.class_level,
            m.User.is_active.is_(True),
        )
        .all()
    ]
    if not cohort_sids:
        cohort_sids = [sp.id]

    cohort_results = (
        db.query(m.ExamResult, m.Exam)
        .join(m.Exam, m.ExamResult.exam_id == m.Exam.id)
        .filter(m.ExamResult.student_id.in_(cohort_sids))
        .all()
    )

    cohort_by_month: Dict[tuple, list] = {}
    cohort_by_student: Dict[int, list] = {sid: [] for sid in cohort_sids}
    cohort_by_subject: Dict[str, list] = {}

    for er, ex in cohort_results:
        if er.marks_obtained is not None and ex.total_marks > 0 and not er.is_absent:
            p_val = (er.marks_obtained / ex.total_marks) * 100
            ym = (ex.exam_date.year, ex.exam_date.month)
            cohort_by_month.setdefault(ym, []).append(p_val)
            cohort_by_student.setdefault(er.student_id, []).append(p_val)
            cohort_by_subject.setdefault(ex.subject, []).append(p_val)

    # 4. Monthly Trajectory Points
    all_yms = sorted(set(list(cohort_by_month.keys()) + [r["year_month"] for r in valid_results]))
    if not all_yms:
        today = date.today()
        all_yms = [(today.year, today.month)]

    trajectory_points: List[s.MonthlyTrajectoryPoint] = []
    for yr, mo in all_yms:
        st_mo_pcts = [r["percentage"] for r in valid_results if r["year_month"] == (yr, mo)]
        st_avg = round(sum(st_mo_pcts) / len(st_mo_pcts), 1) if st_mo_pcts else None
        co_pcts = cohort_by_month.get((yr, mo), [])
        co_avg = round(sum(co_pcts) / len(co_pcts), 1) if co_pcts else None

        d_obj = date(yr, mo, 1)
        trajectory_points.append(
            s.MonthlyTrajectoryPoint(
                month_key=f"{yr}-{mo:02d}",
                month_label=d_obj.strftime("%b %Y"),
                student_avg_pct=st_avg,
                cohort_avg_pct=co_avg,
                tests_count=len(st_mo_pcts),
            )
        )

    # 5. Subject Mastery & Comparison
    subjects_map: Dict[str, list] = {}
    for r in valid_results:
        subjects_map.setdefault(r["subject"], []).append(r)

    subject_mastery: List[s.SubjectMasteryItem] = []
    for sub, res_list in sorted(subjects_map.items()):
        sub_pcts = [item["percentage"] for item in res_list]
        st_sub_avg = round(sum(sub_pcts) / len(sub_pcts), 1)

        co_sub_list = cohort_by_subject.get(sub, [])
        co_sub_avg = round(sum(co_sub_list) / len(co_sub_list), 1) if co_sub_list else st_sub_avg
        highest_sub = round(max(co_sub_list), 1) if co_sub_list else st_sub_avg

        if len(sub_pcts) >= 2:
            delta = sub_pcts[-1] - sub_pcts[0]
            traj = "improving" if delta >= 3.0 else ("declining" if delta <= -3.0 else "steady")
        else:
            traj = "steady"

        if st_sub_avg >= 88:
            status = "Mastery (90%+)"
        elif st_sub_avg >= 75:
            status = "Proficient (75-89%)"
        elif st_sub_avg >= 60:
            status = "Developing (60-74%)"
        else:
            status = "Critical Support (<60%)"

        subject_mastery.append(
            s.SubjectMasteryItem(
                subject=sub,
                student_avg_pct=st_sub_avg,
                cohort_avg_pct=co_sub_avg,
                highest_pct=highest_sub,
                tests_taken=len(res_list),
                trajectory=traj,
                status=status,
            )
        )

    # 6. Predictive Board Model
    if total_tests == 0:
        predictive_board = s.PredictiveBoardModelOut(
            projected_percentage=72.0,
            range_min=67.0,
            range_max=77.0,
            projected_grade="B1",
            confidence_level="Developing Data",
            tier_label="Baseline Assessment Track (Awaiting First Periodic Test)",
            consistency_score=50,
            attendance_factor="0.0% neutral modifier",
            key_drivers=["Complete chapter unit tests to establish personalized projection model."],
        )
    else:
        scores = [r["percentage"] for r in valid_results]
        weights = [1.0 + 0.15 * i for i in range(len(scores))]
        weighted_avg = sum(w * sc for w, sc in zip(weights, scores)) / sum(weights)

        mean_sc = sum(scores) / len(scores)
        variance = sum((sc - mean_sc) ** 2 for sc in scores) / len(scores)
        std_dev = variance ** 0.5
        consistency_score = int(round(max(0, min(100, 100 - (std_dev * 2.8)))))

        if attendance_pct >= 90:
            att_mod = 1.0
            att_factor_str = f"+1.0% Consistency stability bonus ({attendance_pct}% attendance)"
        elif attendance_pct >= 75:
            att_mod = 0.0
            att_factor_str = f"0.0% Neutral ({attendance_pct}% attendance complies with CBSE 75%)"
        else:
            att_mod = -3.5
            att_factor_str = f"-3.5% Roll call attendance shortage penalty ({attendance_pct}% < 75%)"

        raw_proj = (weighted_avg * 0.95) + (attendance_pct * 0.05) + att_mod
        proj_pct = round(max(0.0, min(99.5, raw_proj)), 1)

        if std_dev < 5.0 and total_tests >= 3:
            conf = "High Confidence"
            spread = 2.5
        elif std_dev < 11.0 or total_tests >= 2:
            conf = "Moderate Confidence"
            spread = 4.0
        else:
            conf = "Developing Data"
            spread = 6.0

        range_min = round(max(0.0, proj_pct - spread), 1)
        range_max = round(min(100.0, proj_pct + spread), 1)
        proj_grade = _cbse_grade_str(proj_pct)

        if proj_pct >= 90:
            tier_label = "CBSE Board Exemplary Honors (Projected 90%+)"
        elif proj_pct >= 80:
            tier_label = "Board First Class with Distinction (80%–89%)"
        elif proj_pct >= 65:
            tier_label = "Targeted Revision Track (65%–79%)"
        else:
            tier_label = "Intensive Remedial Coaching Required (<65%)"

        key_drivers = []
        if len(scores) >= 2 and scores[-1] > scores[0]:
            diff = round(scores[-1] - scores[0], 1)
            key_drivers.append(f"Positive momentum: +{diff}% gain from initial diagnostic to latest test.")
        if subject_mastery:
            top_sub = max(subject_mastery, key=lambda x: x.student_avg_pct)
            key_drivers.append(f"Academic Anchor: {top_sub.subject} ({top_sub.student_avg_pct}%) consistently elevates score.")
            lowest_sub = min(subject_mastery, key=lambda x: x.student_avg_pct)
            if lowest_sub.student_avg_pct < 70:
                key_drivers.append(f"Growth Opportunity: {lowest_sub.subject} ({lowest_sub.student_avg_pct}%) requires targeted doubt clearing.")
        if attendance_pct >= 90:
            key_drivers.append(f"Strong roll call compliance ({attendance_pct}%) provides reliable study consistency.")
        elif attendance_pct < 75:
            key_drivers.append(f"Attendance warning: Below 75% CBSE threshold may risk board eligibility.")

        predictive_board = s.PredictiveBoardModelOut(
            projected_percentage=proj_pct,
            range_min=range_min,
            range_max=range_max,
            projected_grade=proj_grade,
            confidence_level=conf,
            tier_label=tier_label,
            consistency_score=consistency_score,
            attendance_factor=att_factor_str,
            key_drivers=key_drivers[:4],
        )

    # 7. Cohort Quartile Standing
    peer_averages = []
    for sid, sc_list in cohort_by_student.items():
        if sc_list:
            peer_averages.append((sid, sum(sc_list) / len(sc_list)))
        else:
            peer_averages.append((sid, 0.0))

    peer_averages.sort(key=lambda x: x[1], reverse=True)
    cohort_total = len(peer_averages)
    rank = next((idx + 1 for idx, (sid, _) in enumerate(peer_averages) if sid == sp.id), cohort_total)
    percentile = (
        round(((cohort_total - rank) / cohort_total) * 100, 1)
        if cohort_total > 1
        else 99.0
    )

    if percentile >= 75:
        quartile = "Quartile 1 (Top 25%)"
        badge = "CBSE Board Rankers Circle"
    elif percentile >= 50:
        quartile = "Quartile 2 (Top 50%)"
        badge = "Core Board Ready"
    elif percentile >= 25:
        quartile = "Quartile 3 (50-75%)"
        badge = "Targeted Revision Track"
    else:
        quartile = "Quartile 4 (Bottom 25%)"
        badge = "Remedial Coaching Track"

    quartile_standing = s.StudentQuartileStanding(
        cohort_rank=rank,
        cohort_total=cohort_total,
        percentile_rank=percentile,
        quartile=quartile,
        badge_label=badge,
    )

    return s.StudentPerformanceTrendsOut(
        student_id=sp.id,
        student_name=s_name,
        admission_no=sp.admission_no,
        class_level=sp.class_level,
        branch_name=b_name,
        cumulative_avg_pct=cumulative_avg,
        total_tests_taken=total_tests,
        attendance_pct=attendance_pct,
        trajectory_points=trajectory_points,
        subject_mastery=subject_mastery,
        predictive_board=predictive_board,
        quartile_standing=quartile_standing,
    )


@router.get("/students/me/trends", response_model=s.StudentPerformanceTrendsOut)
def get_my_trends(
    db: Session = Depends(get_db),
    user: m.User = Depends(require_roles(m.Role.student.value, m.Role.parent.value)),
):
    """Retrieve personal performance trajectory and predictive board model for logged-in student."""
    sp = student_profile_for(db, user)
    if not sp:
        raise HTTPException(status_code=404, detail="Student profile not found")
    return _compute_student_trends(db, sp)


@router.get("/students/compare", response_model=s.StudentsSideBySideComparisonOut)
def compare_students(
    student_id_1: int = Query(...),
    student_id_2: int = Query(...),
    db: Session = Depends(get_db),
    user: m.User = Depends(require_roles(*ADMIN_ROLES, m.Role.faculty.value)),
):
    """Compare two students side-by-side on subjects, attendance, and projected board outcome."""
    sp1 = get_or_404(db, m.StudentProfile, student_id_1, "Student 1")
    sp2 = get_or_404(db, m.StudentProfile, student_id_2, "Student 2")
    ensure_branch(user, sp1.branch_id)
    ensure_branch(user, sp2.branch_id)

    trends1 = _compute_student_trends(db, sp1)
    trends2 = _compute_student_trends(db, sp2)

    sub_map_1 = {sm.subject: sm.student_avg_pct for sm in trends1.subject_mastery}
    sub_map_2 = {sm.subject: sm.student_avg_pct for sm in trends2.subject_mastery}

    common_subs = sorted(set(sub_map_1.keys()).union(set(sub_map_2.keys())))
    cohort_avgs = {}
    for sm in trends1.subject_mastery:
        cohort_avgs[sm.subject] = sm.cohort_avg_pct
    for sm in trends2.subject_mastery:
        if sm.subject not in cohort_avgs:
            cohort_avgs[sm.subject] = sm.cohort_avg_pct

    item_1 = s.StudentComparisonItem(
        student_id=sp1.id,
        student_name=trends1.student_name,
        admission_no=sp1.admission_no,
        class_level=sp1.class_level,
        cumulative_avg_pct=trends1.cumulative_avg_pct,
        attendance_pct=trends1.attendance_pct,
        tests_taken=trends1.total_tests_taken,
        projected_board_pct=trends1.predictive_board.projected_percentage,
        projected_grade=trends1.predictive_board.projected_grade,
        subject_scores=sub_map_1,
    )

    item_2 = s.StudentComparisonItem(
        student_id=sp2.id,
        student_name=trends2.student_name,
        admission_no=sp2.admission_no,
        class_level=sp2.class_level,
        cumulative_avg_pct=trends2.cumulative_avg_pct,
        attendance_pct=trends2.attendance_pct,
        tests_taken=trends2.total_tests_taken,
        projected_board_pct=trends2.predictive_board.projected_percentage,
        projected_grade=trends2.predictive_board.projected_grade,
        subject_scores=sub_map_2,
    )

    return s.StudentsSideBySideComparisonOut(
        student_a=item_1,
        student_b=item_2,
        common_subjects=common_subs,
        cohort_averages=cohort_avgs,
    )


@router.get("/students/{student_id}/trends", response_model=s.StudentPerformanceTrendsOut)
def get_student_trends(
    student_id: int,
    db: Session = Depends(get_db),
    user: m.User = Depends(get_current_user),
):
    """Retrieve historical score trajectory, subject breakdown, and predictive CBSE board model for a student."""
    sp = get_or_404(db, m.StudentProfile, student_id, "Student")
    if user.role in (m.Role.student.value, m.Role.parent.value):
        my_sp = student_profile_for(db, user)
        if not my_sp or my_sp.id != sp.id:
            raise HTTPException(status_code=403, detail="Forbidden")
    else:
        ensure_branch(user, sp.branch_id)
    return _compute_student_trends(db, sp)

