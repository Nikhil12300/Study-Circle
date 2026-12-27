from app.seed import SUPER_EMAIL

CLT_ADMIN, ADJ_ADMIN = "clt.admin@studycircle.in", "adj.admin@studycircle.in"
CLT_F1 = "clt.f1@studycircle.in"
CLT_S01, CLT_S02 = "clt.s01@studycircle.in", "clt.s02@studycircle.in"


def test_student_ai_exam_analytics_and_readiness(client, auth):
    h_admin = auth(CLT_ADMIN)
    h_student = auth(CLT_S01)

    # 1. Get student profile for Citylight student 1
    me = client.get("/api/students/me", headers=h_student).json()
    sid = me["id"]

    # 2. Student retrieves their own AI exam analytics
    res = client.get(f"/api/exams/students/{sid}/analytics", headers=h_student)
    assert res.status_code == 200
    data = res.json()
    assert data["student_id"] == sid
    assert data["student_name"]
    assert "percentile_rank" in data
    assert "readiness_score" in data
    assert 0 <= data["readiness_score"] <= 100
    assert "readiness_tier" in data
    assert "subject_breakdown" in data
    assert isinstance(data["strengths"], list)
    assert isinstance(data["growth_areas"], list)
    assert isinstance(data["faculty_recommendations"], list)
    assert "STUDY CIRCLE CBSE STUDENT PROGRESS CARD" in data["whatsapp_progress_message"]
    assert "whatsapp.com/send" in data["whatsapp_url"]

    # 3. Student cannot access another student's analytics
    other_students = client.get("/api/students", headers=h_admin).json()
    other = next(s for s in other_students if s["id"] != sid)
    unauth = client.get(f"/api/exams/students/{other['id']}/analytics", headers=h_student)
    assert unauth.status_code == 403


def test_batch_exam_analytics_and_topper(client, auth):
    h_admin = auth(CLT_ADMIN)

    # 1. Get batches
    batches = client.get("/api/batches", headers=h_admin).json()
    assert batches
    target_batch = batches[0]
    bid = target_batch["id"]

    # 2. Retrieve batch-wide analytics
    res = client.get(f"/api/exams/batches/{bid}/analytics", headers=h_admin)
    assert res.status_code == 200
    data = res.json()
    assert data["batch_id"] == bid
    assert data["batch_name"]
    assert "batch_average_pct" in data
    assert "pass_rate_pct" in data
    assert "topper_name" in data


def test_full_report_card_includes_ai_analytics(client, auth):
    h_admin = auth(CLT_ADMIN)
    h_student = auth(CLT_S01)

    me = client.get("/api/students/me", headers=h_student).json()
    sid = me["id"]

    rep_res = client.get(f"/api/students/{sid}/report-card", headers=h_admin)
    assert rep_res.status_code == 200
    rep = rep_res.json()
    assert rep["student"]["id"] == sid
    assert rep["attendance"]
    assert rep["overall"]
    assert "ai_analytics" in rep
    assert rep["ai_analytics"] is not None
    assert rep["ai_analytics"]["readiness_score"] >= 0
    assert len(rep["ai_analytics"]["strengths"]) >= 1
