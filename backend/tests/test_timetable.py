from datetime import date
from app.seed import SUPER_EMAIL

CLT_ADMIN, ADJ_ADMIN = "clt.admin@studycircle.in", "adj.admin@studycircle.in"
CLT_F1 = "clt.f1@studycircle.in"
CLT_S01 = "clt.s01@studycircle.in"


def test_list_timetable_role_scoping(client, auth, branches):
    # Branch admin gets slots belonging to their branch only
    clt_slots = client.get("/api/timetable", headers=auth(CLT_ADMIN)).json()
    assert clt_slots and all(s["branch_id"] == branches["CLT"] for s in clt_slots)

    adj_slots = client.get("/api/timetable", headers=auth(ADJ_ADMIN)).json()
    assert adj_slots and all(s["branch_id"] == branches["ADJ"] for s in adj_slots)

    # Super admin sees slots across all branches
    super_slots = client.get("/api/timetable", headers=auth(SUPER_EMAIL)).json()
    branch_ids = {s["branch_id"] for s in super_slots}
    assert branches["CLT"] in branch_ids
    assert branches["ADJ"] in branch_ids

    # Faculty member gets their own teaching slots
    f1_slots = client.get("/api/timetable", headers=auth(CLT_F1)).json()
    assert f1_slots
    for s in f1_slots:
        assert s["branch_id"] == branches["CLT"]

    # Student gets their enrolled batches slots
    s01_slots = client.get("/api/timetable", headers=auth(CLT_S01)).json()
    assert s01_slots
    for s in s01_slots:
        assert s["branch_id"] == branches["CLT"]


def test_get_branch_rooms(client, auth):
    res = client.get("/api/timetable/rooms", headers=auth(CLT_ADMIN))
    assert res.status_code == 200
    data = res.json()
    assert "Room 101 (Senior Science)" in data["rooms"]
    assert "Room 102 (Commerce Hall)" in data["rooms"]


def test_conflict_detection_dry_run(client, auth):
    h_admin = auth(CLT_ADMIN)
    batches = client.get("/api/batches", headers=h_admin).json()
    batch1, batch2 = batches[0], batches[1]

    # Create slot A on Sunday 09:00 - 10:30 in Room 101
    res1 = client.post("/api/timetable", headers=h_admin, json={
        "batch_id": batch1["id"],
        "day_of_week": "Sunday",
        "start_time": "09:00",
        "end_time": "10:30",
        "room_name": "Room 101 (Senior Science)",
    })
    assert res1.status_code == 201
    slot1 = res1.json()

    # Dry-run check for exact same room & time with batch 2: should flag conflict
    chk = client.post("/api/timetable/check-conflict", headers=h_admin, json={
        "day_of_week": "Sunday",
        "start_time": "09:30",
        "end_time": "11:00",
        "room_name": "Room 101 (Senior Science)",
        "batch_id": batch2["id"],
    })
    assert chk.status_code == 200
    chk_data = chk.json()
    assert chk_data["has_conflict"] is True
    assert any("Room Conflict" in c for c in chk_data["conflicts"])

    # Cleanup
    client.delete(f"/api/timetable/{slot1['id']}", headers=h_admin)


def test_room_conflict_prevention(client, auth):
    h_admin = auth(CLT_ADMIN)
    batches = client.get("/api/batches", headers=h_admin).json()
    batch1, batch2 = batches[0], batches[1]

    # Slot 1: Sunday 14:00 - 15:30 in Room 102
    created1 = client.post("/api/timetable", headers=h_admin, json={
        "batch_id": batch1["id"],
        "day_of_week": "Sunday",
        "start_time": "14:00",
        "end_time": "15:30",
        "room_name": "Room 102 (Commerce Hall)",
    })
    assert created1.status_code == 201
    s1_id = created1.json()["id"]

    try:
        # Attempt to double-book Room 102 during overlapping window (14:30 - 16:00)
        overlap_res = client.post("/api/timetable", headers=h_admin, json={
            "batch_id": batch2["id"],
            "day_of_week": "Sunday",
            "start_time": "14:30",
            "end_time": "16:00",
            "room_name": "Room 102 (Commerce Hall)",
        })
        assert overlap_res.status_code == 409
        assert "Room Conflict" in overlap_res.json()["detail"]

        # Different room at same time should succeed
        diff_room = client.post("/api/timetable", headers=h_admin, json={
            "batch_id": batch2["id"],
            "day_of_week": "Sunday",
            "start_time": "14:30",
            "end_time": "16:00",
            "room_name": "Room 103 (CBSE Foundation)",
        })
        assert diff_room.status_code == 201
        client.delete(f"/api/timetable/{diff_room.json()['id']}", headers=h_admin)
    finally:
        client.delete(f"/api/timetable/{s1_id}", headers=h_admin)


def test_faculty_conflict_prevention(client, auth):
    h_admin = auth(CLT_ADMIN)
    batches = client.get("/api/batches", headers=h_admin).json()
    batch1 = batches[0]
    faculty_id = batch1["faculty_id"]
    assert faculty_id is not None

    # Find another batch or use same faculty explicitly
    batch2 = batches[1]

    # Slot 1: Sunday 11:00 - 12:30 with faculty_id in Room 101
    created1 = client.post("/api/timetable", headers=h_admin, json={
        "batch_id": batch1["id"],
        "day_of_week": "Sunday",
        "start_time": "11:00",
        "end_time": "12:30",
        "room_name": "Room 101 (Senior Science)",
        "faculty_id": faculty_id,
    })
    assert created1.status_code == 201
    s1_id = created1.json()["id"]

    try:
        # Attempt to assign the SAME faculty to batch2 at overlapping time in a different room
        fac_overlap = client.post("/api/timetable", headers=h_admin, json={
            "batch_id": batch2["id"],
            "day_of_week": "Sunday",
            "start_time": "11:30",
            "end_time": "13:00",
            "room_name": "Room 104 (Physics Gallery)",
            "faculty_id": faculty_id,
        })
        assert fac_overlap.status_code == 409
        assert "Faculty Conflict" in fac_overlap.json()["detail"]
    finally:
        client.delete(f"/api/timetable/{s1_id}", headers=h_admin)
