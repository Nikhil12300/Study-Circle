from datetime import date
from app.seed import SUPER_EMAIL

CLT_ADMIN = "clt.admin@studycircle.in"
CLT_F1 = "clt.f1@studycircle.in"
CLT_S01 = "clt.s01@studycircle.in"
ADJ_ADMIN = "adj.admin@studycircle.in"


def test_study_materials_vault_lifecycle(client, auth):
    h_admin = auth(CLT_ADMIN)
    h_faculty = auth(CLT_F1)
    h_student = auth(CLT_S01)

    # 1. Faculty uploads chapter revision notes
    batches = client.get("/api/batches", headers=h_faculty).json()
    assert len(batches) > 0
    batch = batches[0]
    batch_id = batch["id"]

    create_res = client.post(
        "/api/study-materials",
        headers=h_faculty,
        json={
            "class_level": batch["class_level"],
            "subject": batch["subject"],
            "chapter_number": 1,
            "chapter_title": "Chemical Reactions and Equations",
            "title": "Complete NCERT Revision Notes with Balanced Chemical Equations & Visual Mind Map",
            "material_type": "revision_notes",
            "description": "Comprehensive notes covering combination, decomposition, displacement, and redox reactions.",
            "file_url": "https://studycircle.in/materials/class10-chem-reactions-notes.pdf",
            "file_type": "pdf",
            "file_size_bytes": 4820000,
            "batch_id": batch_id,
            "status": "published",
        },
    )
    assert create_res.status_code == 201
    mat = create_res.json()
    mat_id = mat["id"]
    assert mat["chapter_title"] == "Chemical Reactions and Equations"
    assert mat["material_type"] == "revision_notes"
    assert mat["views_count"] == 0
    assert mat["downloads_count"] == 0

    # 2. Upload formula cheat sheet
    formula_res = client.post(
        "/api/study-materials",
        headers=h_admin,
        json={
            "class_level": batch["class_level"],
            "subject": batch["subject"],
            "chapter_number": 1,
            "chapter_title": "Chemical Reactions and Equations",
            "title": "Formula & Reaction Sheet (Quick Color Changes & Gas Evolution Table)",
            "material_type": "formula_sheet",
            "file_url": "https://studycircle.in/materials/class10-reactions-cheat-sheet.pdf",
            "file_type": "pdf",
            "batch_id": batch_id,
            "status": "published",
        },
    )
    assert formula_res.status_code == 201

    # 3. Check KPIs
    kpis_res = client.get("/api/study-materials/kpis", headers=h_admin)
    assert kpis_res.status_code == 200
    kpis = kpis_res.json()
    assert kpis["total_materials"] >= 2
    assert kpis["revision_notes_count"] >= 1
    assert kpis["formula_sheets_count"] >= 1

    # 4. List materials with filters
    list_res = client.get(
        "/api/study-materials",
        params={"subject": batch["subject"], "class_level": batch["class_level"]},
        headers=h_admin,
    )
    assert list_res.status_code == 200
    items = list_res.json()
    assert len(items) >= 2
    assert any(i["id"] == mat_id for i in items)

    # 5. Student views material -> views_count increments
    view_res = client.get(f"/api/study-materials/{mat_id}", headers=h_student)
    assert view_res.status_code == 200
    viewed = view_res.json()
    assert viewed["views_count"] == 1

    # Student downloads material -> downloads_count increments
    dl_res = client.post(
        f"/api/study-materials/{mat_id}/access",
        headers=h_student,
        json={"action": "download"},
    )
    assert dl_res.status_code == 200
    downloaded = dl_res.json()
    assert downloaded["downloads_count"] == 1

    # 6. Student bookmarks material
    bm_res = client.post(f"/api/study-materials/{mat_id}/bookmark", headers=h_student)
    assert bm_res.status_code == 200
    bookmarked = bm_res.json()
    assert bookmarked["is_bookmarked"] is True

    # Filter bookmarked only
    bm_list_res = client.get("/api/study-materials?bookmarked_only=true", headers=h_student)
    assert bm_list_res.status_code == 200
    bm_items = bm_list_res.json()
    assert any(i["id"] == mat_id for i in bm_items)

    # Toggle bookmark off
    bm_off_res = client.post(f"/api/study-materials/{mat_id}/bookmark", headers=h_student)
    assert bm_off_res.status_code == 200
    assert bm_off_res.json()["is_bookmarked"] is False

    # 7. Update material
    patch_res = client.patch(
        f"/api/study-materials/{mat_id}",
        headers=h_faculty,
        json={
            "title": "Updated Complete NCERT Revision Notes - 2026-27 Board Edition",
            "video_duration_minutes": 45,
        },
    )
    assert patch_res.status_code == 200
    assert "2026-27 Board Edition" in patch_res.json()["title"]

    # 8. Cross-branch isolation: ADJ admin cannot access CLT material
    h_adj_admin = auth(ADJ_ADMIN)
    forbidden_res = client.get(f"/api/study-materials/{mat_id}", headers=h_adj_admin)
    assert forbidden_res.status_code in (403, 404)
