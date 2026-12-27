from datetime import date, timedelta
from app.seed import SUPER_EMAIL

CLT_ADMIN, ADJ_ADMIN = "clt.admin@studycircle.in", "adj.admin@studycircle.in"
CLT_F1, CLT_F2 = "clt.f1@studycircle.in", "clt.f2@studycircle.in"
CLT_S01 = "clt.s01@studycircle.in"


def test_list_syllabus_batches_role_scoping(client, auth, branches):
    # Branch admin sees only batches from their branch
    clt_batches = client.get("/api/syllabus/batches", headers=auth(CLT_ADMIN)).json()
    assert clt_batches
    for b in clt_batches:
        assert b["total_chapters"] > 0
        assert b["completion_percentage"] >= 0.0

    # Super admin sees batches across branches
    super_batches = client.get("/api/syllabus/batches", headers=auth(SUPER_EMAIL)).json()
    assert len(super_batches) >= len(clt_batches)

    # Faculty sees only their batches
    f1_batches = client.get("/api/syllabus/batches", headers=auth(CLT_F1)).json()
    assert f1_batches
    for b in f1_batches:
        assert b["faculty_name"]

    # Student sees their enrolled batches
    s01_batches = client.get("/api/syllabus/batches", headers=auth(CLT_S01)).json()
    assert s01_batches
    assert all(b["total_chapters"] > 0 for b in s01_batches)


def test_get_batch_syllabus_detail(client, auth):
    h_admin = auth(CLT_ADMIN)
    batches = client.get("/api/syllabus/batches", headers=h_admin).json()
    batch_id = batches[0]["batch_id"]

    detail = client.get(f"/api/syllabus/batches/{batch_id}", headers=h_admin).json()
    assert detail["batch_id"] == batch_id
    assert len(detail["chapters"]) > 0
    first_ch = detail["chapters"][0]
    assert "chapter_title" in first_ch
    assert "status" in first_ch
    assert "total_lectures_planned" in first_ch


def test_create_and_update_syllabus_chapter(client, auth):
    h_admin = auth(CLT_ADMIN)
    batches = client.get("/api/syllabus/batches", headers=h_admin).json()
    batch_id = batches[0]["batch_id"]

    # Create new chapter
    new_ch = client.post("/api/syllabus/chapters", headers=h_admin, json={
        "batch_id": batch_id,
        "subject": "Physics",
        "chapter_number": 99,
        "chapter_title": "Quantum Mechanics Prep",
        "total_lectures_planned": 6,
        "lectures_completed": 0,
        "status": "not_started",
        "target_completion_date": (date.today() + timedelta(days=20)).isoformat(),
        "notes": "Introductory concepts for Olympiad",
    })
    assert new_ch.status_code == 201
    ch_data = new_ch.json()
    ch_id = ch_data["id"]
    assert ch_data["chapter_title"] == "Quantum Mechanics Prep"
    assert ch_data["status"] == "not_started"

    # Update chapter progress to in_progress
    patched = client.patch(f"/api/syllabus/chapters/{ch_id}", headers=h_admin, json={
        "lectures_completed": 3,
        "status": "in_progress",
        "notes": "Wave packets and de Broglie relation discussed",
    })
    assert patched.status_code == 200
    assert patched.json()["lectures_completed"] == 3
    assert patched.json()["status"] == "in_progress"

    # Update chapter to completed
    completed = client.patch(f"/api/syllabus/chapters/{ch_id}", headers=h_admin, json={
        "lectures_completed": 6,
        "status": "completed",
    })
    assert completed.status_code == 200
    assert completed.json()["status"] == "completed"
    assert completed.json()["actual_completion_date"] is not None

    # Cleanup
    del_res = client.delete(f"/api/syllabus/chapters/{ch_id}", headers=h_admin)
    assert del_res.status_code == 204


def test_faculty_isolation_on_syllabus_modification(client, auth):
    # Get batch taught by F1
    f1_batches = client.get("/api/syllabus/batches", headers=auth(CLT_F1)).json()
    f1_batch = f1_batches[0]
    chapter_id = f1_batch["chapters"][0]["id"]

    # Faculty 2 (different teacher) attempts to modify F1's chapter
    forbidden_patch = client.patch(f"/api/syllabus/chapters/{chapter_id}", headers=auth(CLT_F2), json={
        "status": "completed",
    })
    assert forbidden_patch.status_code == 403


def test_academic_milestones_crud(client, auth, branches):
    h_admin = auth(CLT_ADMIN)
    milestones = client.get("/api/syllabus/milestones", headers=h_admin).json()
    assert len(milestones) > 0
    first = milestones[0]
    assert "title" in first
    assert "milestone_type" in first
    assert "days_remaining" in first

    # Create new milestone
    target = (date.today() + timedelta(days=45)).isoformat()
    created = client.post("/api/syllabus/milestones", headers=h_admin, json={
        "branch_id": branches["CLT"],
        "title": "Surat District CBSE Science Exhibition",
        "milestone_type": "practical_submission",
        "target_date": target,
        "status": "pending",
        "description": "Selected model entries for district level",
    })
    assert created.status_code == 201
    ms_id = created.json()["id"]

    # Patch milestone status to achieved
    patched = client.patch(f"/api/syllabus/milestones/{ms_id}", headers=h_admin, json={
        "status": "achieved",
    })
    assert patched.status_code == 200
    assert patched.json()["status"] == "achieved"

    # Cleanup
    del_res = client.delete(f"/api/syllabus/milestones/{ms_id}", headers=h_admin)
    assert del_res.status_code == 204


def test_whatsapp_milestone_reminders(client, auth):
    h_admin = auth(CLT_ADMIN)
    reminders = client.get("/api/syllabus/reminders?days_ahead=60", headers=h_admin).json()
    assert len(reminders) > 0
    first = reminders[0]
    assert "whatsapp_url" in first
    assert "https://api.whatsapp.com/send" in first["whatsapp_url"]
    assert "formatted_message" in first
    assert "Milestone" in first["formatted_message"]
    assert "Study Circle" in first["formatted_message"]
    assert first["student_name"]
    assert first["guardian_name"]

    # Test single milestone reminders
    ms_id = first["milestone_id"]
    ms_reminders = client.get(f"/api/syllabus/milestones/{ms_id}/reminders", headers=h_admin).json()
    assert len(ms_reminders) > 0
    assert all(r["milestone_id"] == ms_id for r in ms_reminders)

    # Student can check their own upcoming milestone reminder
    s_reminders = client.get("/api/syllabus/reminders", headers=auth(CLT_S01)).json()
    assert len(s_reminders) > 0
    assert all(r["student_id"] == s_reminders[0]["student_id"] for r in s_reminders)

