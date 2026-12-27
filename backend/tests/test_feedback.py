from app.seed import SUPER_EMAIL

CLT_ADMIN, ADJ_ADMIN = "clt.admin@studycircle.in", "adj.admin@studycircle.in"
CLT_F1 = "clt.f1@studycircle.in"
CLT_S01 = "clt.s01@studycircle.in"


def test_list_feedback_surveys(client, auth):
    # 1. Super admin sees all surveys
    res = client.get("/api/feedback/surveys", headers=auth(SUPER_EMAIL))
    assert res.status_code == 200
    surveys = res.json()
    assert len(surveys) >= 1
    term1 = surveys[0]
    assert "Term 1" in term1["title"]
    assert term1["total_responses"] >= 1
    assert term1["average_rating"] > 0

    # 2. Student sees active surveys
    s_res = client.get("/api/feedback/surveys?status=active", headers=auth(CLT_S01))
    assert s_res.status_code == 200
    assert len(s_res.json()) >= 1


def test_create_and_patch_survey(client, auth):
    # Student cannot create survey
    denied = client.post(
        "/api/feedback/surveys",
        json={
            "title": "Unauthorized Survey",
            "start_date": "2026-11-01",
            "end_date": "2026-11-30",
        },
        headers=auth(CLT_S01),
    )
    assert denied.status_code == 403

    # Admin creates survey
    res = client.post(
        "/api/feedback/surveys",
        json={
            "title": "Surat Mid-Term Quality Check",
            "description": "Student evaluation of syllabus completion & faculty clarity",
            "academic_year": "2026-2027",
            "term": "Mid-Term",
            "start_date": "2026-11-01",
            "end_date": "2026-11-20",
            "status": "active",
        },
        headers=auth(CLT_ADMIN),
    )
    assert res.status_code == 201
    survey_id = res.json()["id"]

    # Patch survey to closed
    patch_res = client.patch(
        f"/api/feedback/surveys/{survey_id}",
        json={"status": "closed"},
        headers=auth(CLT_ADMIN),
    )
    assert patch_res.status_code == 200
    assert patch_res.json()["status"] == "closed"


def test_student_pending_and_submission(client, auth):
    h_student = auth(CLT_S01)

    # 1. Get active survey
    surveys = client.get("/api/feedback/surveys?status=active", headers=h_student).json()
    assert surveys
    survey_id = surveys[0]["id"]

    # 2. Check pending batches for student
    pending = client.get(f"/api/feedback/surveys/{survey_id}/pending", headers=h_student).json()
    assert pending
    unsubmitted = [b for b in pending if not b["is_submitted"]]

    if not unsubmitted:
        # If student already submitted for their batches, create an open survey to test fresh submission
        new_survey = client.post(
            "/api/feedback/surveys",
            json={
                "title": "Fresh Survey For Test",
                "start_date": "2026-11-01",
                "end_date": "2026-11-30",
                "status": "active",
            },
            headers=auth(SUPER_EMAIL),
        ).json()
        survey_id = new_survey["id"]
        pending = client.get(f"/api/feedback/surveys/{survey_id}/pending", headers=h_student).json()
        target_batch = pending[0]
    else:
        target_batch = unsubmitted[0]

    # 3. Submit feedback
    payload = {
        "survey_id": survey_id,
        "batch_id": target_batch["batch_id"],
        "concept_clarity": 5,
        "teaching_pace": 4,
        "doubt_solving": 5,
        "material_quality": 4,
        "discipline_engagement": 5,
        "pace_feedback": "just_right",
        "strengths": "Outstanding derivations and numerical clarity.",
        "suggestions": "Would love 5 more minutes for doubt clearing.",
        "is_anonymous": True,
    }
    sub_res = client.post("/api/feedback", json=payload, headers=h_student)
    assert sub_res.status_code == 201
    fb_data = sub_res.json()
    # (5 + 4 + 5 + 4 + 5) / 5 = 4.6
    assert fb_data["overall_rating"] == 4.6
    assert fb_data["pace_feedback"] == "just_right"
    assert fb_data["student_name"] is None  # Anonymized

    # 4. Duplicate submission is prevented
    dup_res = client.post("/api/feedback", json=payload, headers=h_student)
    assert dup_res.status_code == 400
    assert "already submitted" in dup_res.json()["detail"].lower()


def test_scorecards_and_faculty_leaderboard(client, auth):
    surveys = client.get("/api/feedback/surveys", headers=auth(SUPER_EMAIL)).json()
    survey = next((s for s in surveys if s["total_responses"] > 0), surveys[-1])
    survey_id = survey["id"]

    # Admin queries leaderboard / scorecards
    res = client.get(f"/api/feedback/surveys/{survey_id}/scorecards", headers=auth(SUPER_EMAIL))
    assert res.status_code == 200
    cards = res.json()
    assert len(cards) >= 1

    top = cards[0]
    assert "faculty_name" in top
    assert top["overall_score"] >= 1.0
    assert top["total_reviews"] >= 1
    assert "just_right" in top["pace_sentiment"]
    assert isinstance(top["anonymous_comments"], list)


def test_faculty_personal_scorecard_and_anonymity(client, auth):
    # Faculty views their own scorecard
    res = client.get("/api/feedback/faculty/me", headers=auth(CLT_F1))
    assert res.status_code == 200
    sc = res.json()
    assert sc["faculty_name"]
    assert sc["overall_score"] > 0
    assert "concept_clarity_avg" in sc
    assert "teaching_pace_avg" in sc
    assert "doubt_solving_avg" in sc

    # Verify no student identities in comments
    for c in sc["anonymous_comments"]:
        assert not hasattr(c, "student_name")
        assert not hasattr(c, "admission_no")
