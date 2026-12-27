from datetime import date, timedelta
from app.seed import SUPER_EMAIL

CLT_ADMIN = "clt.admin@studycircle.in"
CLT_F1 = "clt.f1@studycircle.in"
CLT_S01 = "clt.s01@studycircle.in"


def test_batch_admit_card_generation_lifecycle(client, auth):
    h_admin = auth(CLT_ADMIN)
    h_student = auth(CLT_S01)

    # 1. Get an existing exam in CLT branch
    exams = client.get("/api/exams", headers=h_admin).json()
    assert len(exams) > 0
    exam = exams[0]
    exam_id = exam["id"]

    # 2. Bulk generate admit cards for this exam
    gen_res = client.post(
        f"/api/exams/{exam_id}/admit-cards/generate",
        headers=h_admin,
        json={
            "room_prefix": "Room 201 (Hall A)",
            "desks_per_room": 15,
            "additional_rooms": ["Room 202 (Hall B)"],
            "reporting_time": "09:00 AM",
            "exam_start_time": "09:30 AM",
            "exam_end_time": "12:30 PM",
            "center_name": "Study Circle Ghod Dod Road Academic Campus, Surat",
            "center_code": "SC-SUR-01",
            "roll_prefix": "SUR-10-PRE",
        },
    )
    assert gen_res.status_code == 201
    summary = gen_res.json()
    assert summary["exam_id"] == exam_id
    assert summary["total_generated"] > 0
    cards = summary["admit_cards"]
    assert len(cards) == summary["total_generated"]

    first_card = cards[0]
    assert first_card["roll_number"].startswith("SUR-10-PRE-")
    assert first_card["room_no"] == "Room 201 (Hall A)"
    assert first_card["desk_no"] == "D-01"
    assert first_card["reporting_time"] == "09:00 AM"
    assert first_card["exam_start_time"] == "09:30 AM"
    assert first_card["exam_end_time"] == "12:30 PM"
    assert "SC-SURAT-HT:" in first_card["qr_payload"]
    assert first_card["attendance_status"] in ("eligible", "conditionally_permitted", "shortage_warning")
    assert first_card["fee_clearance_status"] in ("cleared", "pending_clearance")

    # 3. List exam admit cards with search filter
    list_res = client.get(f"/api/exams/{exam_id}/admit-cards", headers=h_admin)
    assert list_res.status_code == 200
    listed_cards = list_res.json()
    assert len(listed_cards) == len(cards)

    # Search by desk or roll number
    search_res = client.get(f"/api/exams/{exam_id}/admit-cards?search=D-01", headers=h_admin)
    assert search_res.status_code == 200
    search_results = search_res.json()
    assert len(search_results) >= 1
    assert search_results[0]["desk_no"] == "D-01"

    # 4. Update individual admit card (re-assign seat)
    card_id = first_card["id"]
    patch_res = client.patch(
        f"/api/exams/admit-cards/{card_id}",
        headers=h_admin,
        json={
            "room_no": "Special Needs Room 105",
            "desk_no": "D-SP-01",
            "instructions": "Extra 30 minutes granted as per CBSE guidelines.",
        },
    )
    assert patch_res.status_code == 200
    patched = patch_res.json()
    assert patched["room_no"] == "Special Needs Room 105"
    assert patched["desk_no"] == "D-SP-01"
    assert "Extra 30 minutes" in patched["instructions"]

    # 5. Gate verification via QR payload
    qr_payload = first_card["qr_payload"]
    verify_res = client.get(f"/api/exams/admit-cards/verify/{qr_payload}", headers=h_admin)
    assert verify_res.status_code == 200
    ver_data = verify_res.json()
    assert ver_data["is_valid"] is True
    assert ver_data["card"]["id"] == card_id
    assert "Verified Candidate" in ver_data["message"]

    # Invalid QR check
    bad_verify = client.get("/api/exams/admit-cards/verify/INVALID-QR-STRING", headers=h_admin)
    assert bad_verify.status_code == 200
    assert bad_verify.json()["is_valid"] is False

    # 6. Student retrieval of own admit cards
    s_profile = client.get("/api/students/me", headers=h_student).json()
    my_sid = s_profile["id"]

    my_cards_res = client.get("/api/exams/me/admit-cards", headers=h_student)
    assert my_cards_res.status_code == 200
    my_cards = my_cards_res.json()
    assert isinstance(my_cards, list)

    batch_sids = [c["student_id"] for c in cards]
    if my_sid in batch_sids:
        matched = [c for c in my_cards if c["exam_id"] == exam_id]
        assert len(matched) == 1
        assert matched[0]["student_id"] == my_sid
