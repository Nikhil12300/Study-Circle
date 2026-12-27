from app.seed import SUPER_EMAIL

CLT_ADMIN, ADJ_ADMIN = "clt.admin@studycircle.in", "adj.admin@studycircle.in"
CLT_F1 = "clt.f1@studycircle.in"
CLT_S01 = "clt.s01@studycircle.in"


def test_list_omr_sheets_role_scoping(client, auth, branches):
    # 1. Super admin sees all OMR sheets
    super_sheets = client.get("/api/omr", headers=auth(SUPER_EMAIL)).json()
    assert super_sheets
    assert len(super_sheets) >= 18

    # 2. Branch admin sees only their branch
    adj_sheets = client.get("/api/omr", headers=auth(ADJ_ADMIN)).json()
    assert adj_sheets
    assert all(sh["branch_id"] == branches["ADJ"] for sh in adj_sheets)

    # 3. Faculty sees only their batches
    f1_sheets = client.get("/api/omr", headers=auth(CLT_F1)).json()
    assert f1_sheets
    f1_batches = client.get("/api/batches", headers=auth(CLT_F1)).json()
    f1_batch_ids = {b["id"] for b in f1_batches}
    assert all(sh["batch_id"] in f1_batch_ids for sh in f1_sheets)

    # 4. Student sees enrolled batches
    s01_sheets = client.get("/api/omr", headers=auth(CLT_S01)).json()
    assert s01_sheets


def test_omr_creation_evaluation_and_sync(client, auth):
    h_fac = auth(CLT_F1)
    # Get a batch and exam
    batches = client.get("/api/batches", headers=h_fac).json()
    assert batches
    my_batch = batches[0]

    exams = client.get(f"/api/exams?batch_id={my_batch['id']}", headers=h_fac).json()
    assert exams
    my_exam = exams[0]

    enrolled = client.get(f"/api/batches/{my_batch['id']}/students", headers=h_fac).json()
    assert enrolled
    student_id = enrolled[0]["id"]

    # 1. Create a 20-question OMR sheet with Answer Key
    answer_key = {str(i): ("A" if i % 2 == 1 else "C") for i in range(1, 21)}
    payload = {
        "batch_id": my_batch["id"],
        "exam_id": my_exam["id"],
        "title": "CBSE Physics MCQ Speed Test",
        "subject": my_batch["subject"],
        "num_questions": 20,
        "options_per_question": 4,
        "correct_marks": 2.0,
        "negative_marks": 0.5,
        "answer_key": answer_key,
    }
    c_res = client.post("/api/omr", json=payload, headers=h_fac)
    assert c_res.status_code == 201
    sheet = c_res.json()
    assert sheet["title"] == payload["title"]
    assert sheet["max_possible_marks"] == 40.0
    omr_id = sheet["id"]

    # 2. Fast Scan & Evaluate student responses
    # Student answers 15 correctly, 3 wrong, 2 unattempted
    student_responses = {}
    for i in range(1, 16):
        student_responses[str(i)] = answer_key[str(i)]  # 15 correct: 15 * 2.0 = 30.0
    for i in range(16, 19):
        student_responses[str(i)] = "B"  # 3 wrong: 3 * 0.5 = 1.5 deduction
    # questions 19 and 20 are unattempted

    # Expected Score: 30.0 - 1.5 = 28.5 (Out of 40) -> 71.25%
    scan_payload = {
        "submissions": [
            {
                "student_id": student_id,
                "responses": student_responses,
                "is_absent": False,
            }
        ],
        "sync_to_exam_results": True,
    }
    scan_res = client.post(f"/api/omr/{omr_id}/scan", json=scan_payload, headers=h_fac)
    assert scan_res.status_code == 200
    graded_sheet = scan_res.json()
    assert graded_sheet["evaluated_count"] >= 1
    sub = graded_sheet["submissions"][0]
    assert sub["correct_count"] == 15
    assert sub["incorrect_count"] == 3
    assert sub["unattempted_count"] == 2
    assert sub["total_score"] == 28.5
    assert sub["percentage"] == 71.2

    # 3. Verify that the score was automatically synced to ExamResult!
    ex_res = client.get(f"/api/exams/{my_exam['id']}", headers=h_fac).json()
    matched_result = next((r for r in ex_res["results"] if r["student_id"] == student_id), None)
    assert matched_result is not None
    assert matched_result["marks_obtained"] == 28.5
    assert "OMR Evaluated: 15/20 Correct" in matched_result["remarks"]

    # 4. Item analysis check
    detail = client.get(f"/api/omr/{omr_id}", headers=h_fac).json()
    assert detail["item_analysis"]
    assert len(detail["item_analysis"]) == 20
    q1 = detail["item_analysis"][0]
    assert q1["question_num"] == 1
    assert q1["correct_option"] == "A"
    assert q1["correct_attempts"] == 1

    # 5. Export CSV
    csv_res = client.get(f"/api/omr/{omr_id}/export-csv", headers=h_fac)
    assert csv_res.status_code == 200
    assert "Score (Out of 40.0)" in csv_res.text
    assert "28.5" in csv_res.text

    # 6. Delete OMR Sheet
    del_res = client.delete(f"/api/omr/{omr_id}", headers=h_fac)
    assert del_res.status_code == 204
