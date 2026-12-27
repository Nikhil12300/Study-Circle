from app.seed import SUPER_EMAIL

CLT_ADMIN, ADJ_ADMIN = "clt.admin@studycircle.in", "adj.admin@studycircle.in"
CLT_F1 = "clt.f1@studycircle.in"
CLT_S01 = "clt.s01@studycircle.in"


def test_list_question_papers_role_scoping(client, auth, branches):
    # 1. Super admin sees all seeded question papers
    all_papers = client.get("/api/papers", headers=auth(SUPER_EMAIL)).json()
    assert all_papers
    assert len(all_papers) >= 5

    # 2. Branch admin sees only their campus papers
    adj_papers = client.get("/api/papers", headers=auth(ADJ_ADMIN)).json()
    assert adj_papers
    assert all(p["branch_id"] == branches["ADJ"] for p in adj_papers)

    # 3. Faculty sees branch papers
    fac_papers = client.get("/api/papers", headers=auth(CLT_F1)).json()
    assert fac_papers
    assert all(p["branch_id"] == branches["CLT"] for p in fac_papers)


def test_generate_cbse_question_paper(client, auth):
    h_fac = auth(CLT_F1)

    # 1. Generate 70-mark CBSE Physics Question Paper
    payload = {
        "title": "CBSE Class 12 Physics Pre-Board Examination",
        "subject": "Physics",
        "class_level": "12",
        "chapter_numbers": [1, 2],
        "total_marks": 70,
        "duration_minutes": 180,
        "difficulty": "standard_board",
    }
    res = client.post("/api/papers/generate", json=payload, headers=h_fac)
    assert res.status_code == 201
    paper = res.json()

    assert paper["title"] == "CBSE Class 12 Physics Pre-Board Examination"
    assert paper["total_marks"] == 70
    assert paper["duration_minutes"] == 180
    assert len(paper["sections"]) == 5  # Section A, B, C, D, E

    # Check sum of marks
    sum_marks = sum(sec["total_section_marks"] for sec in paper["sections"])
    assert sum_marks == 70

    # Check Section A MCQs and Answer Key
    assert len(paper["answer_key"]) >= 10
    sec_a = paper["sections"][0]
    assert sec_a["section_name"] == "Section A"
    assert sec_a["marks_per_question"] == 1
    assert len(sec_a["questions"]) == 16


def test_convert_paper_to_omr(client, auth):
    h_fac = auth(CLT_F1)

    # Get a paper and a batch
    papers = client.get("/api/papers?subject=Physics", headers=h_fac).json()
    assert papers
    paper_id = papers[0]["id"]

    batches = client.get("/api/batches", headers=h_fac).json()
    assert batches
    batch = batches[0]

    exams = client.get(f"/api/exams?batch_id={batch['id']}", headers=h_fac).json()
    assert exams
    exam = exams[0]

    # Convert Section A to OMR Sheet
    res = client.post(
        f"/api/papers/{paper_id}/convert-to-omr?batch_id={batch['id']}&exam_id={exam['id']}",
        headers=h_fac,
    )
    assert res.status_code == 200
    data = res.json()
    assert "omr_sheet_id" in data
    assert data["num_questions"] >= 5
    assert len(data["answer_key"]) >= 5


def test_query_sample_question_bank(client, auth):
    res = client.get("/api/papers/bank/sample?class_level=12&subject=Physics", headers=auth(CLT_F1))
    assert res.status_code == 200
    questions = res.json()
    assert len(questions) >= 4
    for q in questions:
        assert q["question_text"]
        assert q["solution_text"]
        assert q["marks"] >= 1


def test_delete_question_paper(client, auth):
    h_admin = auth(CLT_ADMIN)

    # Generate a draft paper
    payload = {
        "title": "Temporary Quiz Paper To Delete",
        "subject": "Mathematics",
        "class_level": "10",
        "total_marks": 25,
        "duration_minutes": 45,
    }
    c_res = client.post("/api/papers/generate", json=payload, headers=h_admin)
    paper_id = c_res.json()["id"]

    # Delete paper
    del_res = client.delete(f"/api/papers/{paper_id}", headers=h_admin)
    assert del_res.status_code == 204

    # Verify not found
    get_res = client.get(f"/api/papers/{paper_id}", headers=h_admin)
    assert get_res.status_code == 404


def test_custom_blueprint_and_duplicate_and_edit_question(client, auth):
    h_fac = auth(CLT_F1)

    # 1. Test defaults endpoint
    def_res = client.get("/api/papers/blueprints/defaults", headers=h_fac)
    assert def_res.status_code == 200
    defaults = def_res.json()
    assert "25_unit_test" in defaults
    assert "70_board_science" in defaults

    # 2. Generate paper with custom blueprint (3 sections: 10 marks total)
    custom_bp = [
        {
            "section_name": "Section A",
            "section_title": "Objective MCQs",
            "question_type": "mcq",
            "marks_per_question": 1,
            "question_count": 3,
        },
        {
            "section_name": "Section B",
            "section_title": "Short Answer Problems",
            "question_type": "sa",
            "marks_per_question": 3,
            "question_count": 2,
        },
        {
            "section_name": "Section C",
            "section_title": "Case Study Integration",
            "question_type": "case_study",
            "marks_per_question": 4,
            "question_count": 1,
        },
    ]
    # Total marks = (3*1) + (2*3) + (1*4) = 13
    payload = {
        "title": "Custom 13-Mark Physics Weekly Booster",
        "subject": "Physics",
        "class_level": "12",
        "chapter_numbers": [1],
        "total_marks": 13,
        "duration_minutes": 30,
        "custom_blueprint": custom_bp,
    }
    gen_res = client.post("/api/papers/generate", json=payload, headers=h_fac)
    assert gen_res.status_code == 201
    paper = gen_res.json()
    assert paper["total_marks"] == 13
    assert len(paper["sections"]) == 3
    assert paper["sections"][0]["section_name"] == "Section A"
    assert len(paper["sections"][0]["questions"]) == 3
    assert paper["sections"][1]["section_name"] == "Section B"
    assert len(paper["sections"][1]["questions"]) == 2
    assert paper["sections"][2]["section_name"] == "Section C"
    assert len(paper["sections"][2]["questions"]) == 1

    paper_id = paper["id"]

    # 3. Duplicate paper
    dup_res = client.post(
        f"/api/papers/{paper_id}/duplicate?new_title=Custom+13-Mark+Physics+Set+B",
        headers=h_fac,
    )
    assert dup_res.status_code == 201
    dup_paper = dup_res.json()
    assert dup_paper["id"] != paper_id
    assert dup_paper["title"] == "Custom 13-Mark Physics Set B"
    assert dup_paper["total_marks"] == 13

    # 4. Edit a specific question in the paper
    edit_payload = {
        "question_text": "Updated custom question: State Coulomb's law in vector form.",
        "correct_answer": "F = (1/4πε₀) · (q1·q2/r²) r̂",
        "solution_text": "Complete vector formulation with unit vector r̂.",
    }
    edit_res = client.put(
        f"/api/papers/{paper_id}/questions/1",
        json=edit_payload,
        headers=h_fac,
    )
    assert edit_res.status_code == 200
    updated_paper = edit_res.json()
    q1 = updated_paper["sections"][0]["questions"][0]
    assert "State Coulomb's law in vector form" in q1["question_text"]
    assert "F = (1/4πε₀)" in q1["correct_answer"]

