from __future__ import annotations

import csv
import io
import json
from datetime import datetime, timezone
from typing import Dict, List, Optional

from fastapi import APIRouter, Depends, HTTPException, Query, Response, status
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from .. import models as m
from .. import schemas as s
from ..database import get_db
from ..deps import ADMIN_ROLES, ensure_branch, get_current_user, read_branch, require_roles
from ..services import faculty_profile_for, get_or_404, student_profile_for

router = APIRouter(prefix="/omr", tags=["omr"])
FACULTY = m.Role.faculty.value
STUDENT = m.Role.student.value


def _parse_dict(raw: Optional[str]) -> Dict[str, str]:
    if not raw:
        return {}
    try:
        data = json.loads(raw)
        return {str(k): str(v).upper() for k, v in data.items()}
    except Exception:
        return {}


def _evaluate_student(
    responses: Dict[str, str],
    answer_key: Dict[str, str],
    num_questions: int,
    correct_marks: float,
    negative_marks: float,
) -> tuple[int, int, int, float, float]:
    correct_count = 0
    incorrect_count = 0
    unattempted_count = 0

    for q in range(1, num_questions + 1):
        q_str = str(q)
        ans = responses.get(q_str, "").strip().upper()
        correct_ans = answer_key.get(q_str, "").strip().upper()

        if not ans:
            unattempted_count += 1
        elif correct_ans and ans == correct_ans:
            correct_count += 1
        else:
            incorrect_count += 1

    max_marks = num_questions * correct_marks
    raw_score = (correct_count * correct_marks) - (incorrect_count * negative_marks)
    total_score = max(0.0, round(raw_score, 2))
    percentage = round((total_score / max_marks * 100.0), 1) if max_marks > 0 else 0.0

    return correct_count, incorrect_count, unattempted_count, total_score, percentage


def _sub_to_out(sub: m.OMRSubmission, max_possible: float) -> s.OMRSubmissionOut:
    sp = sub.student
    u = sp.user if sp else None

    return s.OMRSubmissionOut(
        id=sub.id,
        omr_sheet_id=sub.omr_sheet_id,
        student_id=sub.student_id,
        student_name=u.full_name if u else "Student",
        admission_no=sp.admission_no if sp else "",
        class_level=sp.class_level if sp else "",
        guardian_name=sp.guardian_name if sp else "",
        guardian_phone=sp.guardian_phone if sp else "",
        student_responses=_parse_dict(sub.student_responses),
        correct_count=sub.correct_count,
        incorrect_count=sub.incorrect_count,
        unattempted_count=sub.unattempted_count,
        total_score=sub.total_score,
        max_score=max_possible,
        percentage=sub.percentage,
        synced_to_exam_result=sub.synced_to_exam_result,
        created_at=sub.created_at,
    )


def _compute_item_analysis(
    sheet: m.OMRSheet,
    submissions: List[m.OMRSubmission],
) -> List[s.OMRQuestionAnalysisOut]:
    answer_key = _parse_dict(sheet.answer_key)
    analysis: List[s.OMRQuestionAnalysisOut] = []

    for q in range(1, sheet.num_questions + 1):
        q_str = str(q)
        corr = answer_key.get(q_str, "")
        total_attempts = 0
        correct_attempts = 0
        dist = {"A": 0, "B": 0, "C": 0, "D": 0}

        for sub in submissions:
            res_dict = _parse_dict(sub.student_responses)
            chosen = res_dict.get(q_str, "")
            if chosen:
                total_attempts += 1
                if chosen in dist:
                    dist[chosen] += 1
                if corr and chosen == corr:
                    correct_attempts += 1

        accuracy = (
            round((correct_attempts / len(submissions) * 100.0), 1)
            if submissions
            else 0.0
        )

        analysis.append(
            s.OMRQuestionAnalysisOut(
                question_num=q,
                correct_option=corr,
                total_attempts=total_attempts,
                correct_attempts=correct_attempts,
                accuracy_percentage=accuracy,
                option_distribution=dist,
            )
        )
    return analysis


def _sheet_to_out(
    sheet: m.OMRSheet,
    db: Session,
    include_submissions: bool = False,
    include_analysis: bool = False,
) -> s.OMRSheetOut:
    batch = sheet.batch
    branch = sheet.branch
    exam = sheet.exam
    subs = sheet.submissions or []

    # Total enrolled students in batch
    enrolled_count = (
        db.scalar(
            select(func.count(m.Enrollment.id))
            .where(m.Enrollment.batch_id == sheet.batch_id)
        )
        if batch
        else 0
    ) or 0

    max_possible = sheet.num_questions * sheet.correct_marks
    eval_count = len(subs)
    avg_score = round(sum(s.total_score for s in subs) / eval_count, 2) if eval_count > 0 else 0.0
    highest_score = max((s.total_score for s in subs), default=0.0)

    sub_outs = [_sub_to_out(s, max_possible) for s in subs] if include_submissions else None
    analysis_outs = _compute_item_analysis(sheet, subs) if include_analysis else None

    return s.OMRSheetOut(
        id=sheet.id,
        branch_id=sheet.branch_id,
        branch_name=branch.name if branch else "",
        batch_id=sheet.batch_id,
        batch_name=batch.name if batch else "",
        class_level=batch.class_level if batch else "",
        exam_id=sheet.exam_id,
        exam_title=exam.title if exam else "",
        exam_date=exam.exam_date if exam else sheet.created_at.date(),
        title=sheet.title,
        subject=sheet.subject,
        num_questions=sheet.num_questions,
        options_per_question=sheet.options_per_question,
        correct_marks=sheet.correct_marks,
        negative_marks=sheet.negative_marks,
        max_possible_marks=max_possible,
        answer_key=_parse_dict(sheet.answer_key),
        total_students=enrolled_count or eval_count,
        evaluated_count=eval_count,
        batch_average_score=avg_score,
        batch_highest_score=highest_score,
        created_at=sheet.created_at,
        submissions=sub_outs,
        item_analysis=analysis_outs,
    )


# ---- Endpoints ---------------------------------------------------------

@router.get("", response_model=List[s.OMRSheetOut])
def list_omr_sheets(
    branch_id: Optional[int] = None,
    batch_id: Optional[int] = None,
    exam_id: Optional[int] = None,
    subject: Optional[str] = None,
    user: m.User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    query = select(m.OMRSheet).order_by(m.OMRSheet.id.desc())

    if user.role in ADMIN_ROLES:
        scope = read_branch(user, branch_id)
        if scope is not None:
            query = query.where(m.OMRSheet.branch_id == scope)
    elif user.role == FACULTY:
        fp = faculty_profile_for(db, user)
        if not fp:
            return []
        query = query.join(m.Batch, m.Batch.id == m.OMRSheet.batch_id).where(m.Batch.faculty_id == fp.id)
    elif user.role == STUDENT:
        sp = student_profile_for(db, user)
        if not sp:
            return []
        enrolled_batch_ids = list(db.scalars(select(m.Enrollment.batch_id).where(m.Enrollment.student_id == sp.id)))
        if not enrolled_batch_ids:
            return []
        query = query.where(m.OMRSheet.batch_id.in_(enrolled_batch_ids))

    if batch_id:
        query = query.where(m.OMRSheet.batch_id == batch_id)
    if exam_id:
        query = query.where(m.OMRSheet.exam_id == exam_id)
    if subject:
        query = query.where(m.OMRSheet.subject.ilike(f"%{subject}%"))

    sheets = list(db.scalars(query).all())
    return [_sheet_to_out(sh, db, include_submissions=False, include_analysis=False) for sh in sheets]


@router.get("/{omr_id}", response_model=s.OMRSheetOut)
def get_omr_sheet(
    omr_id: int,
    user: m.User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    sheet = get_or_404(db, m.OMRSheet, omr_id, "OMR Sheet")

    if user.role in ADMIN_ROLES:
        ensure_branch(user, sheet.branch_id)
    elif user.role == FACULTY:
        fp = faculty_profile_for(db, user)
        if not fp or sheet.batch.faculty_id != fp.id:
            raise HTTPException(status.HTTP_403_FORBIDDEN, "Not your batch OMR sheet")
    elif user.role == STUDENT:
        sp = student_profile_for(db, user)
        if not sp or not db.scalar(
            select(m.Enrollment.id).where(
                m.Enrollment.batch_id == sheet.batch_id,
                m.Enrollment.student_id == sp.id,
            )
        ):
            raise HTTPException(status.HTTP_403_FORBIDDEN, "Not enrolled in this batch")

    return _sheet_to_out(sheet, db, include_submissions=True, include_analysis=True)


@router.post("", response_model=s.OMRSheetOut, status_code=status.HTTP_201_CREATED)
def create_omr_sheet(
    payload: s.OMRSheetIn,
    user: m.User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    if user.role not in (*ADMIN_ROLES, FACULTY):
        raise HTTPException(status.HTTP_403_FORBIDDEN, "Only faculty and admin can generate OMR sheets")

    batch = get_or_404(db, m.Batch, payload.batch_id, "Batch")
    exam = get_or_404(db, m.Exam, payload.exam_id, "Exam")

    if user.role in ADMIN_ROLES:
        ensure_branch(user, batch.branch_id)
    elif user.role == FACULTY:
        fp = faculty_profile_for(db, user)
        if not fp or batch.faculty_id != fp.id:
            raise HTTPException(status.HTTP_403_FORBIDDEN, "Not your batch")

    clean_key = {str(k): str(v).strip().upper() for k, v in (payload.answer_key or {}).items()}

    sheet = m.OMRSheet(
        branch_id=batch.branch_id,
        batch_id=batch.id,
        exam_id=exam.id,
        title=payload.title.strip(),
        subject=payload.subject.strip(),
        num_questions=payload.num_questions,
        options_per_question=payload.options_per_question,
        correct_marks=payload.correct_marks,
        negative_marks=payload.negative_marks,
        answer_key=json.dumps(clean_key),
        created_by=user.id,
    )
    db.add(sheet)
    db.commit()
    db.refresh(sheet)

    return _sheet_to_out(sheet, db, include_submissions=False, include_analysis=False)


@router.patch("/{omr_id}", response_model=s.OMRSheetOut)
def update_omr_sheet(
    omr_id: int,
    payload: s.OMRSheetPatch,
    user: m.User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    sheet = get_or_404(db, m.OMRSheet, omr_id, "OMR Sheet")

    if user.role in ADMIN_ROLES:
        ensure_branch(user, sheet.branch_id)
    elif user.role == FACULTY:
        fp = faculty_profile_for(db, user)
        if not fp or sheet.batch.faculty_id != fp.id:
            raise HTTPException(status.HTTP_403_FORBIDDEN, "Not your batch OMR sheet")
    else:
        raise HTTPException(status.HTTP_403_FORBIDDEN, "Permission denied")

    re_evaluate = False
    if payload.title is not None and payload.title.strip():
        sheet.title = payload.title.strip()
    if payload.correct_marks is not None and payload.correct_marks > 0:
        sheet.correct_marks = payload.correct_marks
        re_evaluate = True
    if payload.negative_marks is not None and payload.negative_marks >= 0:
        sheet.negative_marks = payload.negative_marks
        re_evaluate = True
    if payload.answer_key is not None:
        clean_key = {str(k): str(v).strip().upper() for k, v in payload.answer_key.items()}
        sheet.answer_key = json.dumps(clean_key)
        re_evaluate = True

    # If answer key or marking scheme updated, re-evaluate all submissions
    if re_evaluate and sheet.submissions:
        key_dict = _parse_dict(sheet.answer_key)
        for sub in sheet.submissions:
            res_dict = _parse_dict(sub.student_responses)
            corr, incorr, unatt, total_sc, pct = _evaluate_student(
                res_dict,
                key_dict,
                sheet.num_questions,
                sheet.correct_marks,
                sheet.negative_marks,
            )
            sub.correct_count = corr
            sub.incorrect_count = incorr
            sub.unattempted_count = unatt
            sub.total_score = total_sc
            sub.percentage = pct

            if sub.synced_to_exam_result:
                # Sync with ExamResult
                ex_res = db.scalar(
                    select(m.ExamResult).where(
                        m.ExamResult.exam_id == sheet.exam_id,
                        m.ExamResult.student_id == sub.student_id,
                    )
                )
                if ex_res:
                    ex_res.marks_obtained = total_sc
                    ex_res.remarks = f"OMR Evaluated: {corr}/{sheet.num_questions} Correct ({pct}%)"

    db.commit()
    db.refresh(sheet)
    return _sheet_to_out(sheet, db, include_submissions=True, include_analysis=True)


@router.post("/{omr_id}/scan", response_model=s.OMRSheetOut)
def scan_and_grade_omr(
    omr_id: int,
    payload: s.OMRBulkScanIn,
    user: m.User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    sheet = get_or_404(db, m.OMRSheet, omr_id, "OMR Sheet")

    if user.role in ADMIN_ROLES:
        ensure_branch(user, sheet.branch_id)
    elif user.role == FACULTY:
        fp = faculty_profile_for(db, user)
        if not fp or sheet.batch.faculty_id != fp.id:
            raise HTTPException(status.HTTP_403_FORBIDDEN, "Not your batch OMR sheet")
    else:
        raise HTTPException(status.HTTP_403_FORBIDDEN, "Permission denied")

    answer_key = _parse_dict(sheet.answer_key)
    existing_subs: Dict[int, m.OMRSubmission] = {s.student_id: s for s in sheet.submissions}

    for item in payload.submissions:
        student = get_or_404(db, m.StudentProfile, item.student_id, "Student")
        clean_responses = {str(k): str(v).strip().upper() for k, v in item.responses.items()}

        corr, incorr, unatt, total_sc, pct = _evaluate_student(
            clean_responses,
            answer_key,
            sheet.num_questions,
            sheet.correct_marks,
            sheet.negative_marks,
        )

        sub = existing_subs.get(student.id)
        if not sub:
            sub = m.OMRSubmission(
                branch_id=sheet.branch_id,
                omr_sheet_id=sheet.id,
                student_id=student.id,
            )
            db.add(sub)

        sub.student_responses = json.dumps(clean_responses)
        sub.correct_count = corr
        sub.incorrect_count = incorr
        sub.unattempted_count = unatt
        sub.total_score = total_sc
        sub.percentage = pct
        sub.synced_to_exam_result = payload.sync_to_exam_results

        # Sync to official ExamResult table
        if payload.sync_to_exam_results:
            ex_res = db.scalar(
                select(m.ExamResult).where(
                    m.ExamResult.exam_id == sheet.exam_id,
                    m.ExamResult.student_id == student.id,
                )
            )
            if not ex_res:
                ex_res = m.ExamResult(
                    branch_id=sheet.branch_id,
                    exam_id=sheet.exam_id,
                    student_id=student.id,
                )
                db.add(ex_res)

            ex_res.marks_obtained = total_sc
            ex_res.is_absent = item.is_absent
            ex_res.remarks = (
                "Absent on test day"
                if item.is_absent
                else f"OMR Evaluated: {corr}/{sheet.num_questions} Correct ({pct}%)"
            )

    db.commit()
    db.refresh(sheet)
    return _sheet_to_out(sheet, db, include_submissions=True, include_analysis=True)


@router.delete("/{omr_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_omr_sheet(
    omr_id: int,
    user: m.User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    sheet = get_or_404(db, m.OMRSheet, omr_id, "OMR Sheet")

    if user.role in ADMIN_ROLES:
        ensure_branch(user, sheet.branch_id)
    elif user.role == FACULTY:
        fp = faculty_profile_for(db, user)
        if not fp or sheet.batch.faculty_id != fp.id:
            raise HTTPException(status.HTTP_403_FORBIDDEN, "Not your batch OMR sheet")
    else:
        raise HTTPException(status.HTTP_403_FORBIDDEN, "Permission denied")

    db.delete(sheet)
    db.commit()
    return None


@router.get("/{omr_id}/export-csv")
def export_omr_results_csv(
    omr_id: int,
    user: m.User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    sheet = get_or_404(db, m.OMRSheet, omr_id, "OMR Sheet")
    if user.role in ADMIN_ROLES:
        ensure_branch(user, sheet.branch_id)

    max_marks = sheet.num_questions * sheet.correct_marks

    buf = io.StringIO()
    writer = csv.writer(buf)
    writer.writerow([
        "Rank",
        "Student Name",
        "Admission No",
        "Class Level",
        "Correct",
        "Incorrect",
        "Unattempted",
        f"Score (Out of {max_marks})",
        "Percentage",
        "Guardian Phone",
    ])

    sorted_subs = sorted(sheet.submissions or [], key=lambda s: s.total_score, reverse=True)
    for rank, sub in enumerate(sorted_subs, start=1):
        sp = sub.student
        u = sp.user if sp else None
        writer.writerow([
            rank,
            u.full_name if u else "Student",
            sp.admission_no if sp else "",
            sp.class_level if sp else "",
            sub.correct_count,
            sub.incorrect_count,
            sub.unattempted_count,
            sub.total_score,
            f"{sub.percentage}%",
            sp.guardian_phone if sp else "",
        ])

    csv_data = buf.getvalue()
    filename = f"OMR_Results_{sheet.title.replace(' ', '_')}.csv"
    return Response(
        content=csv_data,
        media_type="text/csv",
        headers={"Content-Disposition": f"attachment; filename={filename}"},
    )
