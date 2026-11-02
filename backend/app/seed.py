"""Demo data: 3 branches with admins, faculty, batches, students, attendance and fees.

Usage:  python -m app.seed          (adds demo data if the database is empty)
        python -m app.seed --reset  (drops everything first)

All demo accounts are for local development ONLY. Change or delete them before going live.
"""
import random
import sys
from datetime import date, timedelta

from sqlalchemy import select
from sqlalchemy.orm import Session

from . import models as m
from .database import Base, SessionLocal, engine
from .security import hash_password

SUPER_EMAIL, SUPER_PASSWORD = "admin@studycircle.in", "Admin@123"
DEMO_PASSWORD = "Welcome@123"

BRANCHES = [
    ("SRT", "Study Circle Surat", "Surat", "Adajan, Surat"),
    ("PRY", "Study Circle Prayagraj", "Prayagraj", "Civil Lines, Prayagraj"),
    ("LKO", "Study Circle Lucknow", "Lucknow", "Gomti Nagar, Lucknow"),
]
BATCH_TEMPLATES = [
    ("Class 9 Mathematics", "9", "Mathematics", 1500, "Mon-Wed-Fri 5:00-6:30 PM"),
    ("Class 10 Science", "10", "Science", 1800, "Tue-Thu-Sat 4:30-6:00 PM"),
    ("Class 12 Physics", "12", "Physics", 2500, "Mon-Wed-Fri 7:00-8:30 AM"),
]
FIRST = ["Aarav", "Diya", "Vihaan", "Anaya", "Reyansh", "Isha", "Kabir", "Meera", "Arjun", "Saanvi", "Rohan", "Kavya",
         "Dev", "Riya", "Yash", "Tara", "Ishaan", "Navya", "Aditya", "Pooja"]
LAST = ["Sharma", "Patel", "Verma", "Gupta", "Mishra", "Shah", "Singh", "Desai", "Yadav", "Joshi", "Tiwari", "Mehta"]
FACULTY_NAMES = ["Rajesh Kulkarni", "Sunita Rao", "Amit Trivedi", "Neha Kapoor", "Vikram Chauhan", "Priya Nair",
                 "Manoj Dubey", "Anjali Saxena", "Farhan Ali"]


def reset() -> None:
    Base.metadata.drop_all(bind=engine)
    Base.metadata.create_all(bind=engine)


def seed(db: Session) -> dict:
    if db.scalar(select(m.Branch.id)):
        return {"skipped": True}
    rng = random.Random(42)
    today = date.today()
    super_hash, demo_hash = hash_password(SUPER_PASSWORD), hash_password(DEMO_PASSWORD)

    db.add(m.User(email=SUPER_EMAIL, password_hash=super_hash, full_name="Study Circle HQ", role=m.Role.super_admin.value))

    summary = {"branches": 0, "students": 0, "faculty": 0, "batches": 0}
    school_days = [d for d in (today - timedelta(days=i) for i in range(0, 21)) if d.weekday() != 6][:14]

    for bi, (code, name, city, address) in enumerate(BRANCHES):
        branch = m.Branch(code=code, name=name, city=city, address=address, phone=f"+91 98{bi}00 1{bi}234")
        db.add(branch)
        db.flush()
        summary["branches"] += 1
        low = code.lower()
        db.add(m.User(email=f"{low}.admin@studycircle.in", password_hash=demo_hash, full_name=f"{city} Branch Admin",
                      role=m.Role.branch_admin.value, branch_id=branch.id))

        faculty = []
        for fi in range(3):
            u = m.User(email=f"{low}.f{fi + 1}@studycircle.in", password_hash=demo_hash, full_name=FACULTY_NAMES[bi * 3 + fi],
                       role=m.Role.faculty.value, branch_id=branch.id, phone=f"98765{bi}{fi}000")
            fp = m.FacultyProfile(user=u, branch_id=branch.id, employee_code=f"{code}-F{fi + 1:03d}",
                                  subjects=BATCH_TEMPLATES[fi][2], qualification="M.Sc., B.Ed.")
            db.add_all([u, fp])
            faculty.append(fp)
            summary["faculty"] += 1
        db.flush()

        batches = []
        for (bname, level, subject, fee, schedule), fp in zip(BATCH_TEMPLATES, faculty):
            b = m.Batch(branch_id=branch.id, name=bname, class_level=level, subject=subject, faculty_id=fp.id,
                        schedule=schedule, start_date=today - timedelta(days=120), fee_amount=fee)
            db.add(b)
            batches.append(b)
            summary["batches"] += 1
        db.flush()

        for si in range(12):
            level = BATCH_TEMPLATES[si % 3][1]
            u = m.User(email=f"{low}.s{si + 1:02d}@studycircle.in", password_hash=demo_hash,
                       full_name=f"{rng.choice(FIRST)} {rng.choice(LAST)}", role=m.Role.student.value, branch_id=branch.id,
                       phone=f"97000{bi}{si:04d}")
            sp = m.StudentProfile(user=u, branch_id=branch.id, admission_no=f"{code}-{today.year}-{si + 1:04d}", class_level=level,
                                  guardian_name=f"{rng.choice(FIRST)} {u.full_name.split()[-1]}", guardian_phone=f"96000{bi}{si:04d}",
                                  joined_on=today - timedelta(days=rng.randint(30, 110)))
            db.add_all([u, sp])
            db.flush()
            summary["students"] += 1

            for b in (x for x in batches if x.class_level == level):
                db.add(m.Enrollment(branch_id=branch.id, batch_id=b.id, student_id=sp.id, enrolled_on=sp.joined_on))
                attend_p = rng.choice([0.95, 0.85, 0.7, 0.55])
                for d in school_days:
                    if d.weekday() % 2 == b.id % 2:  # roughly alternating class days
                        continue
                    r = rng.random()
                    st = "present" if r < attend_p else ("late" if r < attend_p + 0.04 else ("leave" if r < attend_p + 0.07 else "absent"))
                    db.add(m.AttendanceRecord(branch_id=branch.id, batch_id=b.id, student_id=sp.id, on_date=d, status=st,
                                              marked_by=b.faculty.user_id))
                # Last month's fee (overdue unless paid) and this month's (not yet due).
                first_of_month = today.replace(day=1)
                last_month_label = (first_of_month - timedelta(days=1)).strftime("%B %Y")
                for title, due in ((f"{last_month_label} fee", first_of_month - timedelta(days=20)),
                                   (f"{today.strftime('%B %Y')} fee", first_of_month + timedelta(days=9 if today.day <= 9 else 40))):
                    inv = m.FeeInvoice(branch_id=branch.id, student_id=sp.id, batch_id=b.id, title=title, amount=b.fee_amount, due_date=due)
                    db.add(inv)
                    db.flush()
                    roll = rng.random()
                    if roll < 0.6:
                        db.add(m.FeePayment(branch_id=branch.id, invoice_id=inv.id, amount=inv.amount, method=rng.choice(["upi", "cash", "card"]),
                                            paid_on=min(due, today) - timedelta(days=rng.randint(0, 5)), received_by=1))
                    elif roll < 0.8:
                        db.add(m.FeePayment(branch_id=branch.id, invoice_id=inv.id, amount=inv.amount // 2, method="cash",
                                            paid_on=min(due, today) - timedelta(days=1), received_by=1))
    db.commit()
    return summary


if __name__ == "__main__":
    if "--reset" in sys.argv:
        reset()
    else:
        Base.metadata.create_all(bind=engine)
    with SessionLocal() as session:
        print(seed(session))
    print(f"Super admin: {SUPER_EMAIL} / {SUPER_PASSWORD}   |   Others: <branch>.admin|f1|s01@studycircle.in / {DEMO_PASSWORD}")
