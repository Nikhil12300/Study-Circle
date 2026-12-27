from datetime import date, timedelta
from app.seed import SUPER_EMAIL

CLT_ADMIN, ADJ_ADMIN = "clt.admin@studycircle.in", "adj.admin@studycircle.in"
CLT_F1, CLT_F2 = "clt.f1@studycircle.in", "clt.f2@studycircle.in"
CLT_S01 = "clt.s01@studycircle.in"


def test_list_assignments_role_scoping(client, auth, branches):
    # Branch admin sees their branch assignments
    clt_asgns = client.get("/api/assignments", headers=auth(CLT_ADMIN)).json()
    assert clt_asgns
    assert all(a["branch_id"] == branches["CLT"] for a in clt_asgns)

    # Super admin sees all branches
    super_asgns = client.get("/api/assignments", headers=auth(SUPER_EMAIL)).json()
    assert len(super_asgns) >= len(clt_asgns)

    # Faculty sees their batch assignments
    f1_asgns = client.get("/api/assignments", headers=auth(CLT_F1)).json()
    assert f1_asgns
    f1_batches = client.get("/api/batches", headers=auth(CLT_F1)).json()
    f1_batch_ids = {b["id"] for b in f1_batches}
    assert all(a["batch_id"] in f1_batch_ids for a in f1_asgns)

    # Student sees enrolled batch assignments
    s01_asgns = client.get("/api/assignments", headers=auth(CLT_S01)).json()
    assert s01_asgns


def test_student_my_assignments(client, auth):
    mine = client.get("/api/assignments/me", headers=auth(CLT_S01)).json()
    assert mine
    for a in mine:
        assert "title" in a
        assert "assignment_type" in a
        if a["submissions"]:
            assert len(a["submissions"]) == 1
            assert "status" in a["submissions"][0]


def test_create_assignment_auto_generates_submissions(client, auth):
    h_admin = auth(CLT_ADMIN)
    batches = client.get("/api/batches", headers=h_admin).json()
    batch = batches[0]
    enrolled_students = client.get(f"/api/batches/{batch['id']}/students", headers=h_admin).json()
    assert len(enrolled_students) > 0

    # Create new assignment
    due = (date.today() + timedelta(days=5)).isoformat()
    res = client.post("/api/assignments", headers=h_admin, json={
        "batch_id": batch["id"],
        "title": "DPP-05: Friction & Circular Motion",
        "assignment_type": "dpp",
        "subject": batch["subject"],
        "due_date": due,
        "max_marks": 20.0,
        "instructions": "Solve Q1 to Q12 with neat free body diagrams.",
    })
    assert res.status_code == 201
    created = res.json()
    asgn_id = created["id"]
    assert created["title"] == "DPP-05: Friction & Circular Motion"
    assert created["total_students"] == len(enrolled_students)
    assert created["pending_count"] == len(enrolled_students)

    # Verify detail returns all pending submissions
    detail = client.get(f"/api/assignments/{asgn_id}", headers=h_admin).json()
    assert len(detail["submissions"]) == len(enrolled_students)
    assert all(s["status"] == "pending" for s in detail["submissions"])

    # Cleanup
    del_res = client.delete(f"/api/assignments/{asgn_id}", headers=h_admin)
    assert del_res.status_code == 204


def test_bulk_check_submissions_and_validation(client, auth):
    h_admin = auth(CLT_ADMIN)
    asgns = client.get("/api/assignments", headers=h_admin).json()
    asgn_id = asgns[0]["id"]
    detail = client.get(f"/api/assignments/{asgn_id}", headers=h_admin).json()
    student_id = detail["submissions"][0]["student_id"]
    max_m = detail["max_marks"]

    # Marks validation: marks cannot exceed max marks
    bad_res = client.post(f"/api/assignments/{asgn_id}/submissions", headers=h_admin, json={
        "submissions": [
            {
                "student_id": student_id,
                "status": "checked",
                "marks_obtained": max_m + 10.0,
            }
        ]
    })
    assert bad_res.status_code == 400

    # Valid check
    good_res = client.post(f"/api/assignments/{asgn_id}/submissions", headers=h_admin, json={
        "submissions": [
            {
                "student_id": student_id,
                "status": "checked",
                "marks_obtained": max_m - 2.0,
                "faculty_remarks": "Excellent derivation steps.",
            }
        ]
    })
    assert good_res.status_code == 200
    updated_detail = good_res.json()
    updated_sub = next(s for s in updated_detail["submissions"] if s["student_id"] == student_id)
    assert updated_sub["status"] == "checked"
    assert updated_sub["marks_obtained"] == max_m - 2.0
    assert updated_sub["faculty_remarks"] == "Excellent derivation steps."


def test_missing_homework_whatsapp_alerts(client, auth):
    h_admin = auth(CLT_ADMIN)
    asgns = client.get("/api/assignments", headers=h_admin).json()
    # Find assignment with pending submissions (e.g. DPP-01)
    asgn_with_pending = next(a for a in asgns if a["pending_count"] > 0)

    alerts = client.get(f"/api/assignments/{asgn_with_pending['id']}/alerts", headers=h_admin).json()
    assert len(alerts) == asgn_with_pending["pending_count"]
    first = alerts[0]
    assert "whatsapp_url" in first
    assert "https://api.whatsapp.com/send" in first["whatsapp_url"]
    assert "formatted_message" in first
    assert "Study Circle" in first["formatted_message"]
    assert "homework" in first["formatted_message"].lower() or "dpp" in first["formatted_message"].lower()
    assert first["student_name"]
    assert first["guardian_name"]


def test_faculty_isolation_on_assignments(client, auth):
    # Get batch taught by F1
    f1_asgns = client.get("/api/assignments", headers=auth(CLT_F1)).json()
    f1_asgn_id = f1_asgns[0]["id"]

    # F2 cannot check or delete F1's assignment
    forbidden = client.delete(f"/api/assignments/{f1_asgn_id}", headers=auth(CLT_F2))
    assert forbidden.status_code == 403
