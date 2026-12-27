"""Demo data: 5 Surat branches with admins, faculty, batches, students, attendance and fees.

Study Circle - Surat Batch Coaching Institute for CBSE 9th-12th Students:
1. City Light (Head Branch) [9th-10th & 11th-12th Science & Commerce] (Code: CLT)
2. Adajan [9th-10th & 11th-12th Commerce only] (Code: ADJ)
3. J9 [11th-12th Commerce only] (Code: J9)
4. Vesu [9th-10th only] (Code: VES)
5. Katargam [9th-10th & 11th-12th Commerce only] (Code: KTG)

Usage:  python -m app.seed          (adds demo data if the database is empty)
        python -m app.seed --reset  (drops everything first)
"""
from __future__ import annotations

import random
import sys
from datetime import date, datetime, timedelta, timezone
from typing import Optional

from sqlalchemy import select
from sqlalchemy.orm import Session

from . import models as m
from .database import Base, SessionLocal, engine
from .routers.timetable import DEFAULT_BRANCH_ROOMS
from .security import hash_password

SUPER_EMAIL, SUPER_PASSWORD = "admin@studycircle.in", "Admin@123"
DEMO_PASSWORD = "Welcome@123"

# Official Study Circle Faculty Roster (16 Faculties & Specializations)
OFFICIAL_FACULTY_MEMBERS = [
    ("Sahil Sir", "Accountancy", "M.Com, CA-Inter, CBSE Board Accountancy Specialist"),
    ("Lakshya Sir", "Economics", "M.A. Economics, CBSE Senior Faculty"),
    ("Ansh Sir", "Business Studies", "M.Com, MBA (Finance), Case Study & Management Specialist"),
    ("Girish Sir", "Entrepreneurship", "M.Com, Entrepreneurship Specialist"),
    ("Nisarg Sir", "Economics", "M.A. Economics, Micro & Macro Economics Mentor"),
    ("Saanch Ma'am", "Accountancy", "M.Com, Accountancy Faculty"),
    ("Yogesh Sir", "Biology & Chemistry", "M.Sc. Life Sciences, NEET & CBSE Faculty"),
    ("Mukesh Sir", "Physics", "M.Sc. Physics, Numerical Problem Expert"),
    ("Nikhil Sir", "Mathematics & Science", "M.Sc. Mathematics, Foundation Expert"),
    ("Jinesh Sir", "Mathematics", "M.Sc. Mathematics, Senior Board Expert"),
    ("Sweta Ma'am", "English", "M.A. English Literature, B.Ed."),
    ("Swarlin Ma'am", "Social Science (SS)", "M.A. History & Political Science, B.Ed."),
    ("Seema Ma'am", "Hindi", "M.A. Hindi, B.Ed., CBSE Grammar Specialist"),
    ("Preeti Ma'am", "English", "M.A. English, B.Ed., Language & Literature Mentor"),
    ("Rishabh Sir", "Accountancy", "M.Com, F.C.A., Advanced Accounting"),
    ("Zeel Ma'am", "Social Science (SS)", "M.A., B.Ed., Social Science Specialist"),
]

# 5 Core Branches in Surat with distinct academic curricula and assigned official faculties
BRANCH_CONFIGS = [
    {
        "code": "CLT",
        "name": "Study Circle City Light (Head Branch)",
        "city": "Surat",
        "address": "City Light Town, Surat, Gujarat",
        "phone": "+91 98250 11001",
        "faculty": [
            ("Nikhil Sir", "Mathematics & Science", "M.Sc. Mathematics, Foundation Expert"),
            ("Sahil Sir", "Accountancy", "M.Com, CA-Inter, CBSE Board Accountancy Specialist"),
            ("Mukesh Sir", "Physics", "M.Sc. Physics, Numerical Problem Expert"),
            ("Lakshya Sir", "Economics", "M.A. Economics, CBSE Senior Faculty"),
            ("Yogesh Sir", "Biology & Chemistry", "M.Sc. Life Sciences, NEET & CBSE Faculty"),
            ("Swarlin Ma'am", "Social Science (SS)", "M.A. History & Political Science, B.Ed."),
        ],
        "batches": [
            ("Class 9 Science & Mathematics", "9", "Science & Mathematics", 1800, "Mon-Wed-Fri 4:30-6:00 PM"),
            ("Class 11 CBSE Commerce (Accountancy)", "11", "Accountancy", 2400, "Tue-Thu-Sat 4:30-6:00 PM"),
            ("Class 11 CBSE Science (Physics)", "11", "Physics", 2800, "Mon-Wed-Fri 6:30-8:30 PM"),
            ("Class 12 CBSE Commerce (Economics)", "12", "Economics", 2600, "Tue-Thu-Sat 6:30-8:00 PM"),
            ("Class 12 CBSE Science (Biology & Chemistry)", "12", "Biology & Chemistry", 3000, "Mon-Wed-Fri 7:00-9:00 AM"),
            ("Class 10 Board Master (SS)", "10", "Social Science (SS)", 2000, "Tue-Thu-Sat 7:00-8:30 AM"),
        ],
    },
    {
        "code": "ADJ",
        "name": "Study Circle Adajan",
        "city": "Surat",
        "address": "LP Savani Road, Adajan, Surat, Gujarat",
        "phone": "+91 98250 11002",
        "faculty": [
            ("Jinesh Sir", "Mathematics", "M.Sc. Mathematics, Senior Board Expert"),
            ("Saanch Ma'am", "Accountancy", "M.Com, Accountancy Faculty"),
            ("Ansh Sir", "Business Studies", "M.Com, MBA (Finance), Case Study & Management Specialist"),
            ("Sweta Ma'am", "English", "M.A. English Literature, B.Ed."),
        ],
        "batches": [
            ("Class 9 Foundation (Mathematics)", "9", "Mathematics", 1600, "Mon-Wed-Fri 4:00-5:30 PM"),
            ("Class 11 Commerce Elite (Accountancy)", "11", "Accountancy", 2400, "Tue-Thu-Sat 4:00-5:30 PM"),
            ("Class 12 Commerce Achievers (BST)", "12", "Business Studies", 2600, "Mon-Wed-Fri 6:00-7:30 PM"),
            ("Class 10 Board Express (English)", "10", "English", 1900, "Tue-Thu-Sat 6:00-7:30 PM"),
        ],
    },
    {
        "code": "J9",
        "name": "Study Circle J9",
        "city": "Surat",
        "address": "J9 High Street, Canal Road, Vesu-Ghanshyam Nagar, Surat, Gujarat",
        "phone": "+91 98250 11003",
        "faculty": [
            ("Nisarg Sir", "Economics", "M.A. Economics, Micro & Macro Economics Mentor"),
            ("Girish Sir", "Entrepreneurship", "M.Com, Entrepreneurship Specialist"),
        ],
        "batches": [
            ("Class 11 Commerce (Economics)", "11", "Economics", 2500, "Mon-Wed-Fri 5:30-7:00 PM"),
            ("Class 12 Commerce (Entrepreneurship)", "12", "Entrepreneurship", 2700, "Tue-Thu-Sat 5:30-7:00 PM"),
        ],
    },
    {
        "code": "VES",
        "name": "Study Circle Vesu",
        "city": "Surat",
        "address": "VIP Road, Vesu, Surat, Gujarat",
        "phone": "+91 98250 11004",
        "faculty": [
            ("Seema Ma'am", "Hindi", "M.A. Hindi, B.Ed., CBSE Grammar Specialist"),
            ("Zeel Ma'am", "Social Science (SS)", "M.A., B.Ed., Social Science Specialist"),
        ],
        "batches": [
            ("Class 9 CBSE Spark (Hindi)", "9", "Hindi", 1800, "Mon-Wed-Fri 4:30-6:00 PM"),
            ("Class 10 CBSE Champs (SS)", "10", "Social Science (SS)", 2000, "Tue-Thu-Sat 4:30-6:00 PM"),
        ],
    },
    {
        "code": "KTG",
        "name": "Study Circle Katargam",
        "city": "Surat",
        "address": "Katargam Main Road, Surat, Gujarat",
        "phone": "+91 98250 11005",
        "faculty": [
            ("Preeti Ma'am", "English", "M.A. English, B.Ed., Language & Literature Mentor"),
            ("Rishabh Sir", "Accountancy", "M.Com, F.C.A., Advanced Accounting"),
            ("Jinesh Sir", "Mathematics", "M.Sc. Mathematics, Senior Board Expert"),
            ("Yogesh Sir", "Biology & Chemistry", "M.Sc. Life Sciences, NEET & CBSE Faculty"),
        ],
        "batches": [
            ("Class 9 Foundation (English)", "9", "English", 1600, "Mon-Wed-Fri 4:00-5:30 PM"),
            ("Class 11 Commerce (Accountancy)", "11", "Accountancy", 2400, "Mon-Wed-Fri 6:00-7:30 PM"),
            ("Class 10 Board Express (Mathematics)", "10", "Mathematics", 1900, "Tue-Thu-Sat 4:00-5:30 PM"),
            ("Class 12 Science (Chemistry & Biology)", "12", "Biology & Chemistry", 2600, "Tue-Thu-Sat 6:00-7:30 PM"),
        ],
    },
]

FIRST = [
    "Aarav", "Diya", "Vihaan", "Anaya", "Reyansh", "Isha", "Kabir", "Meera", "Arjun", "Saanvi",
    "Rohan", "Kavya", "Dev", "Riya", "Yash", "Tara", "Ishaan", "Navya", "Aditya", "Pooja",
    "Harsh", "Prisha", "Tanvi", "Smit", "Dhruv", "Krisha", "Manan", "Khushi", "Nirav", "Het"
]
LAST = [
    "Patel", "Shah", "Desai", "Mehta", "Vora", "Jariwala", "Chauhan", "Modi", "Gajiwala", "Kapadia",
    "Sharma", "Verma", "Trivedi", "Joshi", "Bhavsar", "Prajapati"
]




def parse_schedule(schedule_str: str):
    parts = schedule_str.split(" ", 1)
    if len(parts) != 2:
        return ["Monday"], "16:00", "17:30"
    days_part, time_part = parts
    days = []
    if "Mon" in days_part:
        days.append("Monday")
    if "Tue" in days_part:
        days.append("Tuesday")
    if "Wed" in days_part:
        days.append("Wednesday")
    if "Thu" in days_part:
        days.append("Thursday")
    if "Fri" in days_part:
        days.append("Friday")
    if "Sat" in days_part:
        days.append("Saturday")
    if "Sun" in days_part:
        days.append("Sunday")

    is_pm = "PM" in time_part.upper()
    is_am = "AM" in time_part.upper()
    clean_time = time_part.replace("AM", "").replace("PM", "").strip()
    times = clean_time.split("-")

    def to_24(t_str: str):
        t_str = t_str.strip()
        h, m = map(int, t_str.split(":"))
        if is_pm and h < 12:
            h += 12
        elif is_am and h == 12:
            h = 0
        return f"{h:02d}:{m:02d}"

    st = to_24(times[0])
    et = to_24(times[1])
    return days, st, et


CBSE_SYLLABUS_TEMPLATES = {
    "9": [
        (1, "Matter in Our Surroundings", 6, 6, "completed", -45, -40, "NCERT text & Exemplar questions completed"),
        (2, "Is Matter Around Us Pure", 6, 6, "completed", -30, -28, "Solutions, colloids & suspensions covered"),
        (3, "Number Systems & Polynomials", 8, 8, "completed", -15, -12, "Factor theorem and algebraic identities"),
        (4, "Motion & Laws of Motion", 7, 4, "in_progress", 10, None, "Derivations of equations of motion in progress"),
        (5, "Coordinate Geometry & Linear Equations", 6, 0, "not_started", 25, None, "Cartesian plane & graphical solutions"),
        (6, "Gravitation & Floatation", 6, 0, "not_started", 40, None, "Universal law of gravitation & Archimedes principle"),
        (7, "Work, Energy and Sound", 7, 0, "not_started", 55, None, "Kinetic & potential energy; wave nature of sound"),
    ],
    "10": [
        (1, "Chemical Reactions and Equations", 6, 6, "revision_done", -50, -48, "Balancing equations and redox reactions"),
        (2, "Acids, Bases and Salts", 7, 7, "completed", -35, -32, "pH scale, chlor-alkali process & salts"),
        (3, "Real Numbers & Polynomials", 7, 7, "completed", -20, -18, "Fundamental theorem of arithmetic & zeroes"),
        (4, "Life Processes (Nutrition & Respiration)", 8, 5, "in_progress", 8, None, "Heart diagram and double circulation in progress"),
        (5, "Quadratic Equations & Arithmetic Progressions", 7, 0, "not_started", 22, None, "Quadratic formula, nth term & sum of AP"),
        (6, "Light - Reflection and Refraction", 8, 0, "not_started", 38, None, "Ray diagrams, mirror formula & lens power"),
        (7, "Electricity & Magnetic Effects", 8, 0, "not_started", 52, None, "Ohm's law, series/parallel combinations & solenoid"),
        (8, "Introduction to Trigonometry & Heights", 7, 0, "not_started", 65, None, "Trigonometric ratios, identities & elevations"),
    ],
    "11": [
        (1, "Units and Measurements", 5, 5, "completed", -50, -48, "Dimensional analysis & error propagation"),
        (2, "Motion in a Straight Line & Plane", 7, 7, "completed", -30, -28, "Vectors, projectile motion & relative velocity"),
        (3, "Introduction to Accounting / Laws of Motion", 8, 5, "in_progress", 10, None, "Free body diagrams / Journal entries"),
        (4, "Work, Energy & Power / Ledger & Trial Balance", 7, 0, "not_started", 25, None, "Conservation of energy / Ledger postings"),
        (5, "Rotational Dynamics / Bank Reconciliation (BRS)", 7, 0, "not_started", 42, None, "Moment of inertia / Bank statement timing differences"),
        (6, "Thermodynamics / Depreciation Accounting", 8, 0, "not_started", 58, None, "Laws of thermodynamics / Straight line & WDV methods"),
    ],
    "12": [
        (1, "Electric Charges & Electrostatic Potential", 8, 8, "revision_done", -55, -52, "Gauss law, electric field & capacitors"),
        (2, "Current Electricity / Partnership Fundamentals", 8, 8, "completed", -35, -32, "Kirchhoff laws, Wheatstone bridge / P&L appropriation"),
        (3, "Moving Charges & Magnetism / Partner Admission", 8, 5, "in_progress", 8, None, "Biot-Savart law / Revaluation account & goodwill"),
        (4, "Electromagnetic Induction & AC / Share Capital", 8, 0, "not_started", 22, None, "Faraday laws & LCR circuit / Issue of shares at premium"),
        (5, "Ray Optics & Optical Instruments / Debentures", 9, 0, "not_started", 38, None, "Total internal reflection & prisms / Issue of debentures"),
        (6, "Wave Optics & Modern Physics / Financial Statements", 8, 0, "not_started", 55, None, "Young double slit experiment / Ratio analysis & Cash Flow"),
    ],
}

MILESTONES_CONFIG = [
    ("Term 1 50% CBSE Syllabus Milestone", "syllabus_deadline", -25, "achieved", "Mandatory completion of first 50% NCERT units before Term 1 tests"),
    ("CBSE Mid-Term Cumulative Examination", "term_exam", -10, "achieved", "First comprehensive 80-mark assessment across all subjects"),
    ("Practical Record & Lab Activity Submissions", "practical_submission", 20, "pending", "CBSE internal assessment files and science practical journals"),
    ("100% Full NCERT Syllabus Completion Deadline", "syllabus_deadline", 40, "pending", "Target syllabus wrap-up to initiate rigorous board revisions"),
    ("CBSE Mock Board 1 (Full Syllabus Test)", "mock_board", 55, "pending", "Simulated CBSE board exam conditions with 3-hour strict evaluation"),
    ("Crash Course: 10-Year Previous Year Questions (PyQs)", "crash_course", 70, "pending", "Chapter-wise board question banks and high-probability problem sessions"),
]


def reset() -> None:
    Base.metadata.drop_all(bind=engine)
    Base.metadata.create_all(bind=engine)


def seed(db: Session) -> dict:
    if db.scalar(select(m.Branch.id)):
        return {"skipped": True}
    rng = random.Random(42)
    today = date.today()
    super_hash, demo_hash = hash_password(SUPER_PASSWORD), hash_password(DEMO_PASSWORD)

    # Super Admin (HQ Level)
    db.add(m.User(email=SUPER_EMAIL, password_hash=super_hash, full_name="Study Circle Central HQ", role=m.Role.super_admin.value))

    summary = {
        "branches": 0,
        "students": 0,
        "parents": 0,
        "faculty": 0,
        "batches": 0,
        "exams": 0,
        "timetable_slots": 0,
        "syllabus_chapters": 0,
        "milestones": 0,
        "assignments": 0,
        "submissions": 0,
        "doubts": 0,
        "doubt_replies": 0,
        "omr_sheets": 0,
        "omr_submissions": 0,
        "feedback_surveys": 0,
        "faculty_feedback": 0,
        "ptm_events": 0,
        "ptm_slots": 0,
        "question_papers": 0,
        "admit_cards": 0,
        "inquiries": 0,
        "study_materials": 0,
    }
    school_days = [d for d in (today - timedelta(days=i) for i in range(0, 21)) if d.weekday() != 6][:14]

    for bi, cfg in enumerate(BRANCH_CONFIGS):
        code = cfg["code"]
        name = cfg["name"]
        city = cfg["city"]
        address = cfg["address"]
        phone = cfg["phone"]
        batch_templates = cfg["batches"]

        branch = m.Branch(code=code, name=name, city=city, address=address, phone=phone)
        db.add(branch)
        db.flush()
        summary["branches"] += 1

        low = code.lower()
        # Branch Admin
        admin_user = m.User(
            email=f"{low}.admin@studycircle.in",
            password_hash=demo_hash,
            full_name=f"{name.replace('Study Circle ', '')} Admin",
            role=m.Role.branch_admin.value,
            branch_id=branch.id,
        )
        db.add(admin_user)
        db.flush()

        # Faculty Members (assigned from official Study Circle roster)
        faculty_list = []
        branch_faculties = cfg.get("faculty", [])
        for fi, batch_def in enumerate(batch_templates):
            if fi < len(branch_faculties):
                fname, fsub, fqual = branch_faculties[fi]
            else:
                fname, fsub, fqual = OFFICIAL_FACULTY_MEMBERS[fi % len(OFFICIAL_FACULTY_MEMBERS)]
            u = m.User(
                email=f"{low}.f{fi + 1}@studycircle.in",
                password_hash=demo_hash,
                full_name=fname,
                role=m.Role.faculty.value,
                branch_id=branch.id,
                phone=f"98765{bi}{fi}000"[:10],
            )
            fp = m.FacultyProfile(
                user=u,
                branch_id=branch.id,
                employee_code=f"{code}-F{fi + 1:03d}",
                subjects=fsub,
                qualification=fqual,
            )
            db.add_all([u, fp])
            faculty_list.append(fp)
            summary["faculty"] += 1
        db.flush()

        # Batches
        batches = []
        for (bname, level, subject, fee, schedule), fp in zip(batch_templates, faculty_list):
            b = m.Batch(
                branch_id=branch.id,
                name=bname,
                class_level=level,
                subject=subject,
                faculty_id=fp.id,
                schedule=schedule,
                start_date=today - timedelta(days=120),
                fee_amount=fee,
            )
            db.add(b)
            batches.append(b)
            summary["batches"] += 1
        db.flush()

        # Students (enrolled strictly in this branch's available class levels)
        available_levels = list(dict.fromkeys(b.class_level for b in batches))
        num_students = 12 if code in ("CLT", "ADJ") else 8
        for si in range(num_students):
            level = available_levels[si % len(available_levels)]
            u = m.User(
                email=f"{low}.s{si + 1:02d}@studycircle.in",
                password_hash=demo_hash,
                full_name=f"{rng.choice(FIRST)} {rng.choice(LAST)}",
                role=m.Role.student.value,
                branch_id=branch.id,
                phone=f"97000{bi}{si:04d}"[:10],
            )
            guardian_full_name = f"{rng.choice(FIRST)} {u.full_name.split()[-1]}"
            guardian_email = f"{low}.p{si + 1:02d}@studycircle.in"
            parent_user = m.User(
                email=guardian_email,
                password_hash=demo_hash,
                full_name=guardian_full_name,
                role=m.Role.parent.value,
                branch_id=branch.id,
                phone=f"96000{bi}{si:04d}"[:10],
            )
            sp = m.StudentProfile(
                user=u,
                parent_user=parent_user,
                branch_id=branch.id,
                admission_no=f"{code}-{today.year}-{si + 1:04d}",
                class_level=level,
                guardian_name=guardian_full_name,
                guardian_phone=f"96000{bi}{si:04d}"[:10],
                guardian_email=guardian_email,
                joined_on=today - timedelta(days=rng.randint(30, 110)),
            )
            db.add_all([u, parent_user, sp])
            db.flush()
            summary["students"] += 1
            summary["parents"] += 1

            # Enroll student in the matching class batch(es) in this branch
            matching_batches = [x for x in batches if x.class_level == level]
            for b in matching_batches:
                db.add(m.Enrollment(branch_id=branch.id, batch_id=b.id, student_id=sp.id, enrolled_on=sp.joined_on))
                attend_p = rng.choice([0.95, 0.85, 0.7, 0.55])
                for d in school_days:
                    if d.weekday() % 2 == b.id % 2:
                        continue
                    r = rng.random()
                    st = "present" if r < attend_p else ("late" if r < attend_p + 0.04 else ("leave" if r < attend_p + 0.07 else "absent"))
                    db.add(m.AttendanceRecord(
                        branch_id=branch.id, batch_id=b.id, student_id=sp.id, on_date=d, status=st,
                        marked_by=b.faculty.user_id
                    ))

                # Fee invoices & payments
                first_of_month = today.replace(day=1)
                last_month_label = (first_of_month - timedelta(days=1)).strftime("%B %Y")
                for title, due in (
                    (f"{last_month_label} fee", first_of_month - timedelta(days=20)),
                    (f"{today.strftime('%B %Y')} fee", first_of_month + timedelta(days=9 if today.day <= 9 else 40))
                ):
                    inv = m.FeeInvoice(
                        branch_id=branch.id, student_id=sp.id, batch_id=b.id, title=title, amount=b.fee_amount, due_date=due
                    )
                    db.add(inv)
                    db.flush()
                    roll = rng.random()
                    if roll < 0.6:
                        db.add(m.FeePayment(
                            branch_id=branch.id, invoice_id=inv.id, amount=inv.amount, method=rng.choice(["upi", "cash", "card"]),
                            paid_on=min(due, today) - timedelta(days=rng.randint(0, 5)), received_by=admin_user.id
                        ))
                    elif roll < 0.8:
                        db.add(m.FeePayment(
                            branch_id=branch.id, invoice_id=inv.id, amount=inv.amount // 2, method="cash",
                            paid_on=min(due, today) - timedelta(days=1), received_by=admin_user.id
                        ))

        # Seed periodic exams and marks for each batch in this branch
        for b in batches:
            enrolled_students = list(db.scalars(select(m.Enrollment.student_id).where(m.Enrollment.batch_id == b.id)))
            if not enrolled_students:
                continue

            exam_defs = [
                ("Unit Test 1", "unit_test", 50.0, 17.5, today - timedelta(days=50)),
                ("Term 1 Examination", "term_exam", 100.0, 33.0, today - timedelta(days=20)),
            ]
            if b.class_level in ("10", "12"):
                exam_defs.append(("CBSE Mock Board 1", "mock_board", 80.0, 26.4, today - timedelta(days=5)))

            for etitle, etype, total_m, pass_m, edate in exam_defs:
                exam = m.Exam(
                    branch_id=branch.id,
                    batch_id=b.id,
                    title=f"{b.name} - {etitle}",
                    exam_type=etype,
                    subject=b.subject,
                    total_marks=total_m,
                    passing_marks=pass_m,
                    exam_date=edate,
                    created_by=b.faculty.user_id if b.faculty else admin_user.id,
                )
                db.add(exam)
                db.flush()
                summary["exams"] += 1

                for sid in enrolled_students:
                    is_ab = rng.random() < 0.08
                    if is_ab:
                        res = m.ExamResult(
                            branch_id=branch.id,
                            exam_id=exam.id,
                            student_id=sid,
                            marks_obtained=None,
                            is_absent=True,
                            remarks="Medical leave",
                        )
                    else:
                        perf = rng.choice([0.94, 0.88, 0.82, 0.76, 0.68, 0.58])
                        scored = round(min(total_m, max(14.0, total_m * perf + rng.uniform(-3, 3))), 1)
                        res = m.ExamResult(
                            branch_id=branch.id,
                            exam_id=exam.id,
                            student_id=sid,
                            marks_obtained=scored,
                            is_absent=False,
                            remarks="Outstanding" if scored >= 0.85 * total_m else "Good performance",
                        )
                    db.add(res)

                # Seed an OMR Sheet and evaluated student submissions for Unit Test 1
                if etitle == "Unit Test 1":
                    import json
                    key_map = {str(q): rng.choice(["A", "B", "C", "D"]) for q in range(1, 21)}
                    omr_sheet = m.OMRSheet(
                        branch_id=branch.id,
                        batch_id=b.id,
                        exam_id=exam.id,
                        title=f"{b.name} - Objective OMR Bubble Test",
                        subject=b.subject,
                        num_questions=20,
                        options_per_question=4,
                        correct_marks=2.5,
                        negative_marks=0.5,
                        answer_key=json.dumps(key_map),
                        created_by=b.faculty.user_id if b.faculty else admin_user.id,
                    )
                    db.add(omr_sheet)
                    db.flush()
                    summary["omr_sheets"] += 1

                    for sid in enrolled_students:
                        s_responses = {}
                        corr_cnt = 0
                        incorr_cnt = 0
                        unatt_cnt = 0
                        for q in range(1, 21):
                            q_str = str(q)
                            if rng.random() < 0.1:
                                unatt_cnt += 1
                            elif rng.random() < 0.78:
                                s_responses[q_str] = key_map[q_str]
                                corr_cnt += 1
                            else:
                                wrong_opts = [o for o in ["A", "B", "C", "D"] if o != key_map[q_str]]
                                s_responses[q_str] = rng.choice(wrong_opts)
                                incorr_cnt += 1

                        omr_score = max(0.0, round(corr_cnt * 2.5 - incorr_cnt * 0.5, 1))
                        omr_pct = round((omr_score / 50.0) * 100.0, 1)

                        sub = m.OMRSubmission(
                            branch_id=branch.id,
                            omr_sheet_id=omr_sheet.id,
                            student_id=sid,
                            student_responses=json.dumps(s_responses),
                            correct_count=corr_cnt,
                            incorrect_count=incorr_cnt,
                            unattempted_count=unatt_cnt,
                            total_score=omr_score,
                            percentage=omr_pct,
                            synced_to_exam_result=True,
                        )
                        db.add(sub)
                        summary["omr_submissions"] += 1

                # Seed Admit Cards for Mock Board Exams
                if etype == "mock_board":
                    for s_idx, sid in enumerate(enrolled_students):
                        desk_num = f"D-{(s_idx + 1):02d}"
                        roll_no = f"SUR-{b.class_level}-{b.id:02d}-{sid:03d}"
                        qr = f"SC-SURAT-HT:EX{exam.id}:ST{sid}:RL{roll_no}"
                        admit = m.AdmitCard(
                            branch_id=branch.id,
                            exam_id=exam.id,
                            student_id=sid,
                            roll_number=roll_no,
                            center_name=f"Study Circle Academic Campus, {branch.name}",
                            center_code=f"SC-{branch.code}-01",
                            room_no="Hall A - Room 101",
                            desk_no=desk_num,
                            reporting_time="09:00 AM",
                            exam_start_time="09:30 AM",
                            exam_end_time="12:30 PM",
                            status="active",
                            attendance_status="eligible",
                            attendance_percentage=88.5,
                            fee_clearance_status="cleared",
                            instructions=(
                                "1. Candidates must arrive at the examination center 30 minutes before the commencement of examination.\n"
                                "2. Entry into the examination hall is prohibited after reporting time (09:10 AM).\n"
                                "3. Bring this Admit Card along with Institute ID Card and transparent stationery kit.\n"
                                "4. Electronic gadgets, smartwatches, and loose sheets are strictly prohibited.\n"
                                "5. Check seating desk number upon arrival at the notice board."
                            ),
                            qr_payload=qr,
                        )
                        db.add(admit)
                        summary["admit_cards"] += 1

        # Seed timetable slots for each batch
        branch_rooms = DEFAULT_BRANCH_ROOMS.get(code, ["Room 101", "Room 102"])
        for idx, b in enumerate(batches):
            days, start_t, end_t = parse_schedule(b.schedule)
            room = branch_rooms[idx % len(branch_rooms)]
            for day in days:
                slot = m.TimetableSlot(
                    branch_id=branch.id,
                    batch_id=b.id,
                    faculty_id=b.faculty_id,
                    day_of_week=day,
                    start_time=start_t,
                    end_time=end_t,
                    room_name=room,
                )
                db.add(slot)
                summary["timetable_slots"] += 1

            # Seed CBSE syllabus chapters for this batch
            chapters_def = CBSE_SYLLABUS_TEMPLATES.get(b.class_level, CBSE_SYLLABUS_TEMPLATES["10"])
            for ch_num, ch_title, planned_lec, comp_lec, ch_status, target_offset, actual_offset, notes in chapters_def:
                target_d = today + timedelta(days=target_offset)
                actual_d = (today + timedelta(days=actual_offset)) if actual_offset is not None else None
                ch = m.SyllabusChapter(
                    branch_id=branch.id,
                    batch_id=b.id,
                    subject=b.subject,
                    chapter_number=ch_num,
                    chapter_title=ch_title,
                    total_lectures_planned=planned_lec,
                    lectures_completed=comp_lec,
                    status=ch_status,
                    target_completion_date=target_d,
                    actual_completion_date=actual_d,
                    notes=notes,
                )
                db.add(ch)
                summary["syllabus_chapters"] += 1

            # Seed NCERT Homework & DPP assignments for this batch
            enrolled_student_ids = list(db.scalars(select(m.Enrollment.student_id).where(m.Enrollment.batch_id == b.id)))
            first_ch = db.scalar(select(m.SyllabusChapter).where(m.SyllabusChapter.batch_id == b.id).order_by(m.SyllabusChapter.chapter_number))

            asgn_defs = [
                (
                    f"{b.name} - DPP-01 (Foundations & Numerical Practice)",
                    "dpp",
                    today - timedelta(days=12),
                    today - timedelta(days=4),
                    20.0,
                    "Solve Q1 to Q15 in homework notebook; write final answers with proper units.",
                ),
                (
                    f"{b.name} - NCERT In-Text & Exemplar Problems",
                    "ncert_exercise",
                    today - timedelta(days=4),
                    today + timedelta(days=2),
                    25.0,
                    "Complete NCERT exercise questions. Highlight doubtful steps for class discussion.",
                ),
                (
                    f"{b.name} - CBSE 10-Year Board PYQ Worksheet",
                    "pyq_sheet",
                    today - timedelta(days=1),
                    today + timedelta(days=6),
                    30.0,
                    "Practice official previous years CBSE board questions with 3-mark and 5-mark answer format.",
                ),
            ]

            for a_title, a_type, a_date, d_date, m_marks, instr in asgn_defs:
                asgn = m.Assignment(
                    branch_id=branch.id,
                    batch_id=b.id,
                    chapter_id=first_ch.id if first_ch else None,
                    title=a_title,
                    assignment_type=a_type,
                    subject=b.subject,
                    assigned_date=a_date,
                    due_date=d_date,
                    max_marks=m_marks,
                    instructions=instr,
                    created_by=b.faculty.user_id if b.faculty else admin_user.id,
                )
                db.add(asgn)
                db.flush()
                summary["assignments"] += 1

                for s_idx, sid in enumerate(enrolled_student_ids):
                    if a_type == "dpp":
                        # 75% checked with marks, 25% pending (overdue!)
                        if s_idx % 4 != 0:
                            scored = round(min(m_marks, max(12.0, m_marks * rng.uniform(0.75, 0.98))), 1)
                            sub = m.AssignmentSubmission(
                                branch_id=branch.id,
                                assignment_id=asgn.id,
                                student_id=sid,
                                status="checked",
                                submitted_on=a_date + timedelta(days=4),
                                marks_obtained=scored,
                                faculty_remarks="Good presentation; neat derivations.",
                                checked_by=b.faculty.user_id if b.faculty else admin_user.id,
                                checked_on=d_date,
                            )
                        else:
                            sub = m.AssignmentSubmission(
                                branch_id=branch.id,
                                assignment_id=asgn.id,
                                student_id=sid,
                                status="pending",
                            )
                    elif a_type == "ncert_exercise":
                        # 50% submitted, 50% pending
                        if s_idx % 2 == 0:
                            sub = m.AssignmentSubmission(
                                branch_id=branch.id,
                                assignment_id=asgn.id,
                                student_id=sid,
                                status="submitted",
                                submitted_on=today - timedelta(days=1),
                            )
                        else:
                            sub = m.AssignmentSubmission(
                                branch_id=branch.id,
                                assignment_id=asgn.id,
                                student_id=sid,
                                status="pending",
                            )
                    else:
                        sub = m.AssignmentSubmission(
                            branch_id=branch.id,
                            assignment_id=asgn.id,
                            student_id=sid,
                            status="pending",
                        )
                    db.add(sub)
                    summary["submissions"] += 1

                # Seed Doubts and Faculty Q&A
                if enrolled_student_ids:
                    s_id = enrolled_student_ids[0]
                    # Doubt 1: Answered conceptual query
                    d1 = m.Doubt(
                        branch_id=branch.id,
                        batch_id=b.id,
                        student_id=s_id,
                        chapter_id=first_ch.id if first_ch else None,
                        subject=b.subject,
                        title=f"{b.subject} - NCERT In-text derivation & sign conventions",
                        question="Sir, for the numerical in Exercise 3.2, do we need to calculate using standard SI units directly or convert to CGS first? Also, does CBSE accept the alternate vector form?",
                        status="answered",
                        urgency="normal",
                    )
                    db.add(d1)
                    db.flush()
                    summary["doubts"] += 1

                    if b.faculty and b.faculty.user:
                        r1 = m.DoubtReply(
                            doubt_id=d1.id,
                            user_id=b.faculty.user.id,
                            reply_text="Always maintain MKS / SI units throughout the substitution to avoid 1-mark calculation penalties in CBSE board checking. The vector method is 100% valid as per CBSE marking schemes; just define unit vectors clearly in your opening statement.",
                            is_faculty_answer=True,
                        )
                        db.add(r1)
                        summary["doubt_replies"] += 1

                    # Doubt 2: Open / Urgent doubt for upcoming lecture/exam
                    if len(enrolled_student_ids) > 1:
                        s2_id = enrolled_student_ids[1]
                        d2 = m.Doubt(
                            branch_id=branch.id,
                            batch_id=b.id,
                            student_id=s2_id,
                            chapter_id=first_ch.id if first_ch else None,
                            subject=b.subject,
                            title=f"{b.subject} - Doubts in DPP Question 5 step 3",
                            question="I am getting stuck on the quadratic discriminant step in DPP #1 Q5. Could faculty please guide whether we factorize or use the quadratic formula?",
                            status="open",
                            urgency="urgent",
                        )
                        db.add(d2)
                        db.flush()
                        summary["doubts"] += 1

        # Seed Academic Milestones for this branch
        for m_title, m_type, offset_days, m_status, m_desc in MILESTONES_CONFIG:
            ms = m.AcademicMilestone(
                branch_id=branch.id,
                batch_id=None,
                class_level=None,
                title=m_title,
                milestone_type=m_type,
                target_date=today + timedelta(days=offset_days),
                status=m_status,
                description=m_desc,
            )
            db.add(ms)
            summary["milestones"] += 1

    # Seed Institute-Wide Feedback Survey
    super_user = db.scalar(select(m.User).where(m.User.email == SUPER_EMAIL))
    survey = m.FeedbackSurvey(
        branch_id=None,  # Institute-wide across all 5 branches
        title="Term 1 Faculty & Teaching Quality Review 2026-27",
        description="Confidential student feedback evaluation for CBSE Term 1. Rate faculty concept clarity, teaching pace, doubt resolution, and study material quality.",
        academic_year="2026-2027",
        term="Term 1",
        start_date=today - timedelta(days=20),
        end_date=today + timedelta(days=15),
        status="active",
        created_by=super_user.id if super_user else 1,
    )
    db.add(survey)
    db.flush()
    summary["feedback_surveys"] += 1

    feedback_comments = [
        ("Explains NCERT derivations step-by-step with crystal clear board diagrams.", "Could provide 2-3 extra solved numericals in DPP answer keys."),
        ("Very approachable and patient during doubt solving sessions.", "Speed of solving complex physics problems is sometimes slightly fast."),
        ("Comprehensive coverage of CBSE syllabus and previous 10-year board questions.", None),
        ("Great classroom engagement and motivates students for board preparation.", "Would appreciate quick formula revision sheets before weekly tests."),
        ("Superb explanation of chemistry organic mechanisms and memory mnemonics.", "Please allocate 10 more minutes at the end of class for one-on-one doubts."),
        ("Clear conceptual foundation; makes difficult mathematics topics easy to grasp.", None),
    ]

    # Seed feedback for all active batches
    all_batches = db.scalars(select(m.Batch)).all()
    for b in all_batches:
        if not b.faculty or not b.faculty.user:
            continue
        enrolled_students = list(db.scalars(select(m.Enrollment.student_id).where(m.Enrollment.batch_id == b.id)))
        # Seed feedback for ~75% of enrolled students so there is both completed & pending feedback
        num_feedback = max(1, int(len(enrolled_students) * 0.75))
        for sid in enrolled_students[:num_feedback]:
            c_clarity = rng.choice([4, 5, 5, 4, 5, 3])
            t_pace = rng.choice([4, 5, 4, 5, 4])
            d_solving = rng.choice([4, 5, 5, 5, 4])
            m_qual = rng.choice([4, 5, 5, 4, 5])
            d_eng = rng.choice([4, 5, 4, 5, 5])
            overall = round((c_clarity + t_pace + d_solving + m_qual + d_eng) / 5.0, 2)
            pace_sentiment = rng.choice(["just_right", "just_right", "just_right", "too_fast"])
            str_text, sug_text = rng.choice(feedback_comments)

            fb = m.FacultyFeedback(
                survey_id=survey.id,
                branch_id=b.branch_id,
                batch_id=b.id,
                faculty_id=b.faculty.user.id,
                student_id=sid,
                concept_clarity=c_clarity,
                teaching_pace=t_pace,
                doubt_solving=d_solving,
                material_quality=m_qual,
                discipline_engagement=d_eng,
                overall_rating=overall,
                pace_feedback=pace_sentiment,
                strengths=str_text,
                suggestions=sug_text,
                is_anonymous=True,
            )
            db.add(fb)
            summary["faculty_feedback"] += 1

    # Seed Parent-Teacher Meetings (PTM)
    for branch in db.scalars(select(m.Branch)).all():
        ptm = m.PTMEvent(
            branch_id=branch.id,
            title=f"{branch.name.replace('Study Circle ', '')} - Term 1 Parent-Teacher Conference",
            description="One-on-one 15-minute consultations with subject teachers to review Term 1 exam marks, notebook completeness, and board exam pacing.",
            event_date=today + timedelta(days=6),  # Upcoming Saturday
            start_time="09:00",
            end_time="13:00",
            slot_duration_minutes=15,
            status="upcoming",
            created_by=super_user.id if super_user else 1,
        )
        db.add(ptm)
        db.flush()
        summary["ptm_events"] += 1

        branch_faculty = db.scalars(
            select(m.User).where(m.User.branch_id == branch.id, m.User.role == m.Role.faculty.value)
        ).all()
        branch_students = list(
            db.scalars(select(m.StudentProfile).where(m.StudentProfile.branch_id == branch.id)).all()
        )

        parent_concerns = [
            "Discuss mathematics test score and NCERT formula recall.",
            "Want feedback on physics numerical solving speed and DPP regularity.",
            "Concerned about chemistry organic reactions revision for upcoming CBSE tests.",
            "Review student attention and classroom attendance punctuality.",
        ]

        for f_idx, fac in enumerate(branch_faculty):
            room = f"Consultation Desk {f_idx + 1}"
            curr_m = 9 * 60
            end_m = 13 * 60
            slot_num = 0

            while curr_m + 15 <= end_m:
                s_t = f"{curr_m // 60:02d}:{curr_m % 60:02d}"
                e_t = f"{(curr_m + 15) // 60:02d}:{(curr_m + 15) % 60:02d}"

                # Simulate first 2 slots booked
                is_booked = slot_num < 2 and len(branch_students) > slot_num
                st_id = branch_students[slot_num].id if is_booked else None
                p_name = branch_students[slot_num].guardian_name if is_booked else None
                p_phone = branch_students[slot_num].guardian_phone if is_booked else None
                p_notes = parent_concerns[slot_num % len(parent_concerns)] if is_booked else None

                slot = m.PTMSlot(
                    event_id=ptm.id,
                    branch_id=branch.id,
                    faculty_id=fac.id,
                    student_id=st_id,
                    slot_date=ptm.event_date,
                    start_time=s_t,
                    end_time=e_t,
                    room_name=room,
                    status="booked" if is_booked else "available",
                    parent_name=p_name,
                    parent_phone=p_phone,
                    parent_notes=p_notes,
                    booked_at=datetime.now(timezone.utc) if is_booked else None,
                )
                db.add(slot)
                summary["ptm_slots"] += 1

                curr_m += 15
                slot_num += 1

    # Seed Sample CBSE Question Papers
    for branch in db.scalars(select(m.Branch)).all():
        b_batches = db.scalars(select(m.Batch).where(m.Batch.branch_id == branch.id)).all()
        if not b_batches:
            continue
        first_b = b_batches[0]

        # 40 Marks Paper
        blueprint = [
            {"section_name": "Section A", "section_title": "Multiple Choice Questions (MCQ)", "marks": 1, "count": 8},
            {"section_name": "Section B", "section_title": "Very Short Answer (VSA)", "marks": 2, "count": 4},
            {"section_name": "Section C", "section_title": "Short Answer (SA)", "marks": 3, "count": 3},
            {"section_name": "Section D", "section_title": "Long Answer (LA / Derivations)", "marks": 5, "count": 2},
            {"section_name": "Section E", "section_title": "Case-Based Integrated Unit", "marks": 5, "count": 1},
        ]

        secs = []
        ans_key = {}
        q_counter = 1
        for bp in blueprint:
            s_q = []
            for i in range(bp["count"]):
                is_mcq = bp["marks"] == 1
                q_text = f"Explain the core theoretical derivation and practical application of {first_b.subject} principle #{i+1}." if not is_mcq else f"Which of the following statements is physically valid regarding {first_b.subject} laws?"
                opts = ["Statement I only", "Statement II only", "Both I and II are valid", "Neither I nor II"] if is_mcq else None
                c_ans = "C" if is_mcq else f"Standard CBSE step derivation with units."
                if is_mcq:
                    ans_key[str(q_counter)] = c_ans
                s_q.append({
                    "number": q_counter,
                    "question_type": "mcq" if is_mcq else "sa",
                    "marks": bp["marks"],
                    "question_text": q_text,
                    "options": opts,
                    "correct_answer": c_ans,
                    "solution_text": f"Step-by-step solution matching CBSE marking scheme guidelines for {first_b.subject}.",
                    "step_marking_scheme": f"{bp['marks']} marks for full step-by-step correct substitution and final answer with units.",
                })
                q_counter += 1
            secs.append({
                "section_name": bp["section_name"],
                "section_title": bp["section_title"],
                "marks_per_question": bp["marks"],
                "questions": s_q,
                "total_section_marks": bp["marks"] * bp["count"],
            })

        paper = m.QuestionPaper(
            branch_id=branch.id,
            batch_id=first_b.id,
            title=f"{branch.name.replace('Study Circle ', '')} - CBSE Class {first_b.class_level} {first_b.subject} Assessment",
            subject=first_b.subject,
            class_level=first_b.class_level,
            chapters_covered="Chapters 1 to 3",
            total_marks=40,
            duration_minutes=90,
            difficulty="standard_board",
            instructions="1. All questions are compulsory.\n2. Section A contains 8 MCQs of 1 mark each.\n3. Section B contains 4 VSA of 2 marks each.\n4. Section C contains 3 SA of 3 marks each.\n5. Section D contains 2 LA of 5 marks each.\n6. Section E contains 1 Case study of 5 marks.\n7. Use of calculators is strictly prohibited.",
            sections_json=json.dumps(secs),
            answer_key_json=json.dumps(ans_key),
            status="published",
            created_by=first_b.faculty.user_id if first_b.faculty else (super_user.id if super_user else 1),
        )
        db.add(paper)
        summary["question_papers"] += 1

    # Seed Sample Prospective Inquiries
    primary_branch = db.scalar(select(m.Branch))
    super_user = db.scalar(select(m.User).where(m.User.email == SUPER_EMAIL))
    sample_inquiries_data = [
        ("Aarav Mehta", "Mukesh Mehta", "9825112233", "DPS Surat", "10", "10th Board (Maths, Science, English, SS, Hindi)", "walk_in", "new", today + timedelta(days=1), "Visited campus seeking Class 10 all 5 subjects coaching."),
        ("Diya Patel", "Bhavesh Patel", "9825223344", "Reliance Foundation School", "11", "11th Science (Maths, Biology, Physics, Chemistry)", "referral", "contacted", today, "Parent requested faculty profiles for Physics and Biology."),
        ("Rohan Desai", "Ketan Desai", "9825334455", "Tapti Valley International", "12", "12th Science (Maths, Biology, Physics, Chemistry)", "website", "demo_scheduled", today + timedelta(days=2), "Attending Saturday demo lecture in Physics & Chemistry."),
        ("Ananya Varma", "Sanjay Varma", "9825445566", "Fountainhead School", "11", "11th Commerce (Accountancy, BST, Economics, English, IP)", "hoarding", "negotiation", today - timedelta(days=1), "Attended Accountancy & BST demo. Discussing installment plan."),
        ("Kavya Jariwala", "Paresh Jariwala", "9825556677", "LP Savani International", "9", "9th Foundation (Maths, Science, English, SS, Hindi)", "walk_in", "admitted", None, "Enrolled in Class 9 Alpha batch. Admission complete."),
        ("Kabir Modi", "Nilesh Modi", "9825667788", "Ryan International", "12", "12th Commerce (Accountancy, BST, Economics, English, Ent, IP)", "seminar", "lost", None, "Joined another institute closer to home."),
    ]

    for s_name, g_name, ph, sch, cl, stream, src, st, nxt_d, notes in sample_inquiries_data:
        inq = m.StudentInquiry(
            branch_id=primary_branch.id,
            student_name=s_name,
            guardian_name=g_name,
            phone=ph,
            current_school=sch,
            class_level=cl,
            target_stream=stream,
            source=src,
            status=st,
            next_followup_date=nxt_d,
            notes=notes,
            loss_reason="Joined another institute closer to home" if st == "lost" else None,
        )
        db.add(inq)
        db.flush()
        f_init = m.InquiryFollowup(
            inquiry_id=inq.id,
            counselor_id=super_user.id if super_user else 1,
            interaction_type="walk_in_visit" if src == "walk_in" else "phone_call",
            notes=notes,
            outcome=f"Stage set to {st.replace('_', ' ').title()}",
            next_followup_date=nxt_d,
        )
        db.add(f_init)
        summary["inquiries"] += 1

    # Seed Sample Study Materials Vault for CBSE 9th-12th
    fac_user = db.scalar(
        select(m.User).where(m.User.branch_id == primary_branch.id, m.User.role == m.Role.faculty.value)
    )
    author_id = fac_user.id if fac_user else (super_user.id if super_user else 1)
    c10_batch = db.scalar(
        select(m.Batch).where(m.Batch.branch_id == primary_branch.id, m.Batch.class_level == "10")
    )
    c12_batch = db.scalar(
        select(m.Batch).where(m.Batch.branch_id == primary_branch.id, m.Batch.class_level == "12")
    )

    sample_materials = [
        (
            "10", "Science & Mathematics", 1, "Chemical Reactions and Equations",
            "NCERT Ch 1: Comprehensive Revision Notes with Balanced Reactions & Color Indicators",
            "revision_notes",
            "Detailed theory notes for CBSE Class 10 Board prep: Combination, decomposition, displacement, double displacement, precipitation, and redox reactions with real-world examples.",
            "https://cdn.studycircle.in/notes/class10-chem-ch1-revision.pdf",
            "pdf", 4850000, None, c10_batch.id if c10_batch else None, 142, 68
        ),
        (
            "10", "Science & Mathematics", 1, "Chemical Reactions and Equations",
            "Class 10 Chemistry Formula & Reactions Cheat Sheet (Color Changes & Precipitates)",
            "formula_sheet",
            "Quick reference one-pager containing all 26 balanced equations, gas evolution test tests (H2 pop sound, CO2 lime water), and oxidation states.",
            "https://cdn.studycircle.in/sheets/class10-chem-cheat-sheet.pdf",
            "pdf", 1250000, None, c10_batch.id if c10_batch else None, 215, 114
        ),
        (
            "10", "Science & Mathematics", 6, "Life Processes",
            "CBSE 10-Year Chapterwise PYQs (2015-2025) with Step Marking Scheme",
            "pyq_bank",
            "Exhaustive collection of Board Questions on Nutrition, Respiration, Transportation, and Excretion with model answers and diagram labeling tips.",
            "https://cdn.studycircle.in/pyqs/class10-biology-lifeprocesses-pyqs.pdf",
            "pdf", 6200000, None, c10_batch.id if c10_batch else None, 189, 95
        ),
        (
            "10", "Science & Mathematics", 10, "Light - Reflection and Refraction",
            "Ray Optics Masterclass: Concave & Convex Mirror/Lens Ray Diagrams & Sign Convention",
            "lecture_video",
            "High-definition faculty recorded video lecture explaining the Cartesian sign convention, lens formula, and mirror magnification shortcuts.",
            "https://www.youtube.com/watch?v=dQw4w9WgXcQ",
            "video", None, 45, c10_batch.id if c10_batch else None, 320, 14
        ),
        (
            "10", "Science & Mathematics", 8, "Introduction to Trigonometry",
            "NCERT Exemplar Problems & High-Order Thinking (HOTS) Solutions",
            "exemplar_solution",
            "Challenging trigonometric identity proofs, elevation/depression angles, and algebraic substitution techniques curated for 95+ target students.",
            "https://cdn.studycircle.in/exemplars/class10-maths-trig-exemplar.pdf",
            "pdf", 3100000, None, c10_batch.id if c10_batch else None, 178, 83
        ),
        (
            "12", "Physics & Chemistry", 1, "Electric Charges and Fields",
            "NCERT Ch 1: Gauss's Law Derivations & Electric Flux Board Notes",
            "revision_notes",
            "Complete derivations of electric field due to infinitely long wire, uniformly charged infinite plane sheet, and thin spherical shell.",
            "https://cdn.studycircle.in/notes/class12-physics-gauss-law.pdf",
            "pdf", 5400000, None, c12_batch.id if c12_batch else None, 160, 72
        ),
        (
            "12", "Physics & Chemistry", 3, "Current Electricity",
            "Kirchhoff's Rules, Wheatstone Bridge & Potentiometer Solved Problem Bank",
            "pyq_bank",
            "Numerical solving repository featuring 50+ previous year questions from CBSE Delhi & All India sets with circuit diagrams.",
            "https://cdn.studycircle.in/pyqs/class12-physics-currentelec-pyqs.pdf",
            "pdf", 4900000, None, c12_batch.id if c12_batch else None, 134, 59
        ),
        (
            "12", "Physics & Chemistry", 1, "Electrochemistry & Solutions",
            "Class 12 Chemistry: Complete Formula & Nernst Equation Cheat Sheet",
            "formula_sheet",
            "Molarity, molality, Raoult's law, colligative properties, Faraday's laws of electrolysis, and molar conductivity relations in one high-res chart.",
            "https://cdn.studycircle.in/sheets/class12-chem-solutions-formulae.pdf",
            "pdf", 2100000, None, c12_batch.id if c12_batch else None, 205, 102
        ),
        (
            "11", "Physics & Mathematics", 3, "Trigonometric Functions",
            "All Identities Handbook: Compound, Double & Triple Angle Transformations",
            "formula_sheet",
            "Essential handbook for Class 11 CBSE and JEE Foundation students covering domain, range, sum-to-product, and product-to-sum identities.",
            "https://cdn.studycircle.in/sheets/class11-trig-identities.pdf",
            "pdf", 1850000, None, None, 110, 48
        ),
        (
            "9", "Science & Mathematics", 8, "Motion",
            "Class 9 Physics: Equations of Motion Graphical Derivations & Summary",
            "revision_notes",
            "Step-by-step NCERT graphical derivations for v=u+at, s=ut+1/2at^2, and v^2=u^2+2as with velocity-time graphs.",
            "https://cdn.studycircle.in/notes/class9-physics-motion-notes.pdf",
            "pdf", 2400000, None, None, 92, 41
        ),
        (
            "10", "Social Science (SS)", 1, "The Rise of Nationalism in Europe",
            "Class 10 History: Complete Timeline, Treaties & Key Personalities Notes",
            "revision_notes",
            "High-yield notes covering French Revolution impact, Napoleon Civil Code, unification of Italy and Germany, and Balkan crisis.",
            "https://cdn.studycircle.in/notes/class10-ss-nationalism-europe.pdf",
            "pdf", 3200000, None, None, 145, 62
        ),
        (
            "10", "English", 1, "A Letter to God & Dust of Snow",
            "NCERT Class 10 English: Chapter Summaries, Literary Devices & Value Questions",
            "revision_notes",
            "First Flight unit 1 character sketches, themes of unquestioning faith, irony analysis, and model 6-mark answers.",
            "https://cdn.studycircle.in/notes/class10-english-ch1-summary.pdf",
            "pdf", 1950000, None, None, 130, 58
        ),
        (
            "10", "Hindi", 1, "नेताजी का चश्मा",
            "क्षितिज भाग 2: संपूर्ण पाठ सारांश, प्रश्नोत्तर एवं महत्वपूर्ण व्याकरण",
            "revision_notes",
            "स्वयं प्रकाश जी द्वारा रचित नेताजी का चश्मा पाठ का मूल भाव, कैप्टन चश्मेवाले का चरित्र-चित्रण एवं बोर्ड परीक्षा अभ्यास प्रश्न।",
            "https://cdn.studycircle.in/notes/class10-hindi-ch1-notes.pdf",
            "pdf", 1750000, None, None, 115, 49
        ),
        (
            "12", "Biology", 2, "Sexual Reproduction in Flowering Plants",
            "CBSE Class 12 Biology: Double Fertilization & Microsporogenesis Master Diagrams",
            "revision_notes",
            "Complete anatomical diagrams of anther wall layers, pollen grain structure, embryo sac organization, and outbreeding devices.",
            "https://cdn.studycircle.in/notes/class12-biology-reproduction-notes.pdf",
            "pdf", 4200000, None, None, 168, 77
        ),
        (
            "12", "Business Studies", 2, "Principles of Management",
            "Fayol vs Taylor Principles Comparison & 50+ Real Business Case Studies",
            "pyq_bank",
            "Exhaustive collection of CBSE past year case studies identifying Unity of Command, Scalar Chain, and Taylor's scientific techniques.",
            "https://cdn.studycircle.in/pyqs/class12-bst-principles-case-studies.pdf",
            "pdf", 3800000, None, None, 155, 84
        ),
        (
            "12", "Information Practices", 1, "Data Handling with Pandas",
            "Class 12 IP: Python Pandas DataFrame Cheat Sheet & SQL Queries Reference",
            "formula_sheet",
            "Quick revision handbook of DataFrame creation, slicing with loc/iloc, aggregation functions, and SQL GROUP BY / HAVING queries.",
            "https://cdn.studycircle.in/sheets/class12-ip-pandas-sql-cheatsheet.pdf",
            "pdf", 2600000, None, None, 185, 96
        ),
    ]

    for (cl_lvl, subj, ch_no, ch_ttl, ttl, m_typ, desc, f_url, f_typ, f_sz, vid_dur, b_id, v_cnt, d_cnt) in sample_materials:
        sm_rec = m.StudyMaterial(
            branch_id=primary_branch.id,
            batch_id=b_id,
            class_level=cl_lvl,
            subject=subj,
            chapter_number=ch_no,
            chapter_title=ch_ttl,
            title=ttl,
            material_type=m_typ,
            description=desc,
            file_url=f_url,
            file_type=f_typ,
            file_size_bytes=f_sz,
            video_duration_minutes=vid_dur,
            status="published",
            downloads_count=d_cnt,
            views_count=v_cnt,
            uploaded_by=author_id,
        )
        db.add(sm_rec)
        db.flush()

        # Seed sample bookmark & access log for primary student
        p_stud = db.scalar(select(m.StudentProfile).where(m.StudentProfile.branch_id == primary_branch.id))
        if p_stud and cl_lvl in ("10", p_stud.class_level):
            db.add(m.StudyMaterialAccessLog(
                material_id=sm_rec.id,
                student_id=p_stud.id,
                action="bookmark" if ch_no == 1 else "view",
            ))

        summary["study_materials"] += 1

    db.commit()
    return summary


if __name__ == "__main__":
    if "--reset" in sys.argv:
        reset()
    else:
        Base.metadata.create_all(bind=engine)
    with SessionLocal() as session:
        print(seed(session))
    print(f"Super admin: {SUPER_EMAIL} / {SUPER_PASSWORD}   |   Branch admins: <branch>.admin@studycircle.in (clt, adj, j9, ves, ktg) / {DEMO_PASSWORD}")
