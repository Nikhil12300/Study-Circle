from datetime import date, timedelta
from app.seed import SUPER_EMAIL, SUPER_PASSWORD

CLT_ADMIN, ADJ_ADMIN = "clt.admin@studycircle.in", "adj.admin@studycircle.in"
CLT_F1, CLT_F2 = "clt.f1@studycircle.in", "clt.f2@studycircle.in"
CLT_S01 = "clt.s01@studycircle.in"


def test_list_exams_role_scoping(client, auth, branches):
    # Branch admin sees only their branch
    clt_exams = client.get("/api/exams", headers=auth(CLT_ADMIN)).json()
    assert clt_exams and all(e["branch_id"] == branches["CLT"] for e in clt_exams)

    adj_exams = client.get("/api/exams", headers=auth(ADJ_ADMIN)).json()
    assert adj_exams and all(e["branch_id"] == branches["ADJ"] for e in adj_exams)

    # Super admin sees all branches
    super_exams = client.get("/api/exams", headers=auth(SUPER_EMAIL)).json()
    assert {e["branch_id"] for e in super_exams} >= {branches["CLT"], branches["ADJ"], branches["J9"], branches["VES"], branches["KTG"]}

    # Faculty sees only their batch exams
    f1_batches = client.get("/api/batches", headers=auth(CLT_F1)).json()
    f1_batch_ids = {b["id"] for b in f1_batches}
    f1_exams = client.get("/api/exams", headers=auth(CLT_F1)).json()
    assert f1_exams and all(e["batch_id"] in f1_batch_ids for e in f1_exams)

    # Student sees only their enrolled batch exams
    s01_exams = client.get("/api/exams", headers=auth(CLT_S01)).json()
    assert s01_exams


def test_create_exam_and_validation(client, auth):
    h_admin = auth(CLT_ADMIN)
    batch = client.get("/api/batches", headers=h_admin).json()[0]

    # Invalid: passing marks > total marks
    bad_res = client.post("/api/exams", headers=h_admin, json={
        "batch_id": batch["id"],
        "title": "Invalid Test",
        "subject": batch["subject"],
        "total_marks": 50,
        "passing_marks": 60,
    })
    assert bad_res.status_code == 400

    # Valid exam creation by branch admin
    created = client.post("/api/exams", headers=h_admin, json={
        "batch_id": batch["id"],
        "title": "Mid-Term Physics Prep",
        "exam_type": "unit_test",
        "subject": batch["subject"],
        "total_marks": 50,
        "passing_marks": 17.5,
        "exam_date": date.today().isoformat(),
    })
    assert created.status_code == 201
    exam = created.json()
    assert exam["title"] == "Mid-Term Physics Prep"
    assert exam["total_marks"] == 50.0
    assert exam["passing_marks"] == 17.5

    # Faculty creates exam for their own batch
    f1_batch = client.get("/api/batches", headers=auth(CLT_F1)).json()[0]
    f1_exam = client.post("/api/exams", headers=auth(CLT_F1), json={
        "batch_id": f1_batch["id"],
        "title": "Surprise Quiz 1",
        "exam_type": "weekly_quiz",
        "subject": f1_batch["subject"],
        "total_marks": 25,
        "passing_marks": 10,
    })
    assert f1_exam.status_code == 201

    # Faculty cannot create exam for another batch
    f2_batch = client.get("/api/batches", headers=auth(CLT_F2)).json()[0]
    bad_faculty = client.post("/api/exams", headers=auth(CLT_F1), json={
        "batch_id": f2_batch["id"],
        "title": "Unauthorized Exam",
        "subject": f2_batch["subject"],
        "total_marks": 50,
        "passing_marks": 18,
    })
    assert bad_faculty.status_code == 404


def test_record_marks_and_cbse_grades(client, auth):
    h_admin = auth(CLT_ADMIN)
    batch = client.get("/api/batches", headers=h_admin).json()[0]
    students = client.get(f"/api/batches/{batch['id']}/students", headers=h_admin).json()
    assert len(students) >= 2
    s1, s2 = students[0], students[1]

    exam = client.post("/api/exams", headers=h_admin, json={
        "batch_id": batch["id"],
        "title": "Grading Calculation Test",
        "subject": batch["subject"],
        "total_marks": 100,
        "passing_marks": 33,
    }).json()

    # Out of range marks rejected
    r_bad = client.post(f"/api/exams/{exam['id']}/marks", headers=h_admin, json={
        "results": [{"student_id": s1["id"], "marks_obtained": 105.0, "is_absent": False}]
    })
    assert r_bad.status_code == 400

    # Unenrolled student rejected
    r_unknown = client.post(f"/api/exams/{exam['id']}/marks", headers=h_admin, json={
        "results": [{"student_id": 99999, "marks_obtained": 50.0, "is_absent": False}]
    })
    assert r_unknown.status_code == 400

    # Record valid marks: s1 = 92/100 (A1), s2 = absent (AB)
    graded = client.post(f"/api/exams/{exam['id']}/marks", headers=h_admin, json={
        "results": [
            {"student_id": s1["id"], "marks_obtained": 92.0, "is_absent": False, "remarks": "Top Rank"},
            {"student_id": s2["id"], "marks_obtained": None, "is_absent": True, "remarks": "Sick"},
        ]
    })
    assert graded.status_code == 200
    res_list = graded.json()["results"]
    r1 = next(r for r in res_list if r["student_id"] == s1["id"])
    assert r1["marks_obtained"] == 92.0
    assert r1["percentage"] == 92.0
    assert r1["grade"] == "A1"
    assert r1["passed"] is True

    r2 = next(r for r in res_list if r["student_id"] == s2["id"])
    assert r2["is_absent"] is True
    assert r2["grade"] == "AB"
    assert r2["passed"] is False


def test_student_portal_exam_records(client, auth):
    h_student = auth(CLT_S01)
    my_records = client.get("/api/exams/student/me", headers=h_student).json()
    assert isinstance(my_records, list)
    if my_records:
        rec = my_records[0]
        assert "exam_title" in rec
        assert "subject" in rec
        assert "total_marks" in rec
        assert "passing_marks" in rec


def test_cross_branch_exam_isolation(client, auth):
    adj_exam = client.get("/api/exams", headers=auth(ADJ_ADMIN)).json()[0]
    h_clt = auth(CLT_ADMIN)

    # CLT admin cannot view or edit ADJ exam
    assert client.get(f"/api/exams/{adj_exam['id']}", headers=h_clt).status_code == 404
    assert client.post(f"/api/exams/{adj_exam['id']}/marks", headers=h_clt, json={"results": []}).status_code == 404
    assert client.patch(f"/api/exams/{adj_exam['id']}", headers=h_clt, json={"title": "Hacked"}).status_code == 404
    assert client.delete(f"/api/exams/{adj_exam['id']}", headers=h_clt).status_code == 404


def test_student_progress_report_card(client, auth):
    h_student = auth(CLT_S01)
    rep = client.get("/api/students/me/report-card", headers=h_student).json()
    assert rep["academic_session"] == "2026–2027"
    assert "student" in rep
    assert "attendance" in rep
    assert "scholastic" in rep
    assert "overall" in rep

    assert rep["student"]["branch_name"] == "Study Circle City Light (Head Branch)"
    assert rep["student"]["admission_no"].startswith("CLT-")
    assert "board_eligible" in rep["attendance"]
    assert "aggregate_percentage" in rep["overall"]
    assert "overall_grade" in rep["overall"]

    # Branch admin can view student report card
    sid = rep["student"]["id"]
    admin_rep = client.get(f"/api/students/{sid}/report-card", headers=auth(CLT_ADMIN)).json()
    assert admin_rep["student"]["id"] == sid

    # Cross branch admin cannot access other branch student report card
    assert client.get(f"/api/students/{sid}/report-card", headers=auth(ADJ_ADMIN)).status_code in (403, 404)

