from app.seed import SUPER_EMAIL

CLT_ADMIN, ADJ_ADMIN = "clt.admin@studycircle.in", "adj.admin@studycircle.in"
CLT_F1, CLT_F2 = "clt.f1@studycircle.in", "clt.f2@studycircle.in"
CLT_S01, CLT_S02 = "clt.s01@studycircle.in", "clt.s02@studycircle.in"


def test_list_doubts_role_scoping(client, auth, branches):
    # 1. Super Admin sees all doubts across branches
    super_doubts = client.get("/api/doubts", headers=auth(SUPER_EMAIL)).json()
    assert super_doubts
    assert len(super_doubts) > 0

    # 2. Branch Admin sees only their branch doubts
    adj_doubts = client.get("/api/doubts", headers=auth(ADJ_ADMIN)).json()
    assert adj_doubts
    assert all(d["branch_id"] == branches["ADJ"] for d in adj_doubts)
    assert len(super_doubts) > len(adj_doubts)

    # 3. Faculty sees only their assigned batch doubts
    f1_doubts = client.get("/api/doubts", headers=auth(CLT_F1)).json()
    assert f1_doubts
    f1_batches = client.get("/api/batches", headers=auth(CLT_F1)).json()
    f1_batch_ids = {b["id"] for b in f1_batches}
    assert all(d["batch_id"] in f1_batch_ids for d in f1_doubts)

    # 4. Student sees doubts in their enrolled batches
    s01_doubts = client.get("/api/doubts", headers=auth(CLT_S01)).json()
    assert s01_doubts

    # 5. Student only_mine filter
    my_doubts = client.get("/api/doubts?only_mine=true", headers=auth(CLT_S01)).json()
    assert len(my_doubts) <= len(s01_doubts)
    for d in my_doubts:
        assert d["student_name"]


def test_student_doubt_lifecycle_and_replies(client, auth):
    h_student = auth(CLT_S01)
    # Get student batches
    b_res = client.get("/api/batches", headers=h_student)
    assert b_res.status_code == 200
    batches = b_res.json()
    assert len(batches) > 0
    my_batch = batches[0]

    # Student posts a new urgent doubt
    new_doubt = {
        "batch_id": my_batch["id"],
        "subject": my_batch["subject"],
        "title": "Need help with Snell's law critical angle calculation",
        "question": "When refractive index is 1.5, what is the exact formula for critical angle derivation in CBSE?",
        "urgency": "urgent",
    }
    c_res = client.post("/api/doubts", json=new_doubt, headers=h_student)
    assert c_res.status_code == 201
    created = c_res.json()
    assert created["title"] == new_doubt["title"]
    assert created["status"] == "open"
    assert created["urgency"] == "urgent"
    doubt_id = created["id"]

    # Student cannot create doubt in an unauthorized batch
    bad_res = client.post(
        "/api/doubts",
        json={
            "batch_id": 99999,
            "subject": "Physics",
            "title": "Invalid Batch Doubt",
            "question": "Should fail",
        },
        headers=h_student,
    )
    assert bad_res.status_code in (403, 404)

    # Faculty answers the doubt
    h_fac = auth(CLT_F1)
    reply_payload = {
        "reply_text": "Use sin(C) = 1/mu = 1/1.5 = 2/3. C = arcsin(0.6667) ~ 41.8 degrees. State total internal reflection condition in step 1."
    }
    r_res = client.post(f"/api/doubts/{doubt_id}/replies", json=reply_payload, headers=h_fac)
    assert r_res.status_code == 201
    rep = r_res.json()
    assert rep["is_faculty_answer"] is True

    # Check that doubt status changed to answered
    detail = client.get(f"/api/doubts/{doubt_id}", headers=h_student).json()
    assert detail["status"] == "answered"
    assert detail["reply_count"] >= 1

    # WhatsApp solution notification link
    wa = client.get(f"/api/doubts/{doubt_id}/whatsapp-solution", headers=h_fac).json()
    assert "whatsapp_url" in wa
    assert "Snell" in wa["formatted_message"]

    # Student marks doubt as resolved
    p_res = client.patch(
        f"/api/doubts/{doubt_id}",
        json={"status": "resolved"},
        headers=h_student,
    )
    assert p_res.status_code == 200
    assert p_res.json()["status"] == "resolved"

    # Student cannot delete doubt once faculty has answered
    del_res = client.delete(f"/api/doubts/{doubt_id}", headers=h_student)
    assert del_res.status_code == 400

    # Admin CAN delete doubt
    adm_del = client.delete(f"/api/doubts/{doubt_id}", headers=auth(SUPER_EMAIL))
    assert adm_del.status_code == 204
