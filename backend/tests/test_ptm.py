from app.seed import SUPER_EMAIL

CLT_ADMIN, ADJ_ADMIN = "clt.admin@studycircle.in", "adj.admin@studycircle.in"
CLT_F1 = "clt.f1@studycircle.in"
CLT_S01, CLT_S02 = "clt.s01@studycircle.in", "clt.s02@studycircle.in"


def test_list_ptm_events_role_scoping(client, auth, branches):
    # 1. Super admin sees all PTM events across Surat
    all_events = client.get("/api/ptm/events", headers=auth(SUPER_EMAIL)).json()
    assert all_events
    assert len(all_events) >= 5

    # 2. Branch admin sees only their branch event
    adj_events = client.get("/api/ptm/events", headers=auth(ADJ_ADMIN)).json()
    assert adj_events
    assert all(e["branch_id"] == branches["ADJ"] for e in adj_events)

    # 3. Student sees their campus PTM event
    s_events = client.get("/api/ptm/events", headers=auth(CLT_S01)).json()
    assert s_events
    assert all(e["branch_id"] == branches["CLT"] for e in s_events)


def test_create_and_generate_ptm_slots(client, auth, branches):
    h_admin = auth(CLT_ADMIN)

    # 1. Admin creates a new upcoming Saturday PTM Event
    payload = {
        "title": "Citylight Mid-Term 1-on-1 Parent Meet",
        "description": "Parent consultation with subject teachers",
        "event_date": "2026-11-28",
        "start_time": "10:00",
        "end_time": "12:00",
        "slot_duration_minutes": 15,
        "status": "upcoming",
    }
    c_res = client.post("/api/ptm/events", json=payload, headers=h_admin)
    assert c_res.status_code == 201
    event = c_res.json()
    assert event["total_slots"] == 0

    # 2. Auto-generate slots for faculty
    gen_res = client.post(
        f"/api/ptm/events/{event['id']}/generate-slots",
        json={"room_prefix": "Cabin"},
        headers=h_admin,
    )
    assert gen_res.status_code == 200
    gen_data = gen_res.json()
    # 10:00 to 12:00 = 2 hours = 8 slots per faculty member
    assert gen_data["created_slots"] >= 8
    assert gen_data["slot_duration_minutes"] == 15

    # 3. Idempotent check: Generating again creates 0 duplicates
    regen_res = client.post(
        f"/api/ptm/events/{event['id']}/generate-slots",
        json={"room_prefix": "Cabin"},
        headers=h_admin,
    )
    assert regen_res.status_code == 200
    assert regen_res.json()["created_slots"] == 0


def test_book_cancel_and_duplicate_prevention(client, auth):
    h_s1 = auth(CLT_S01)
    h_s2 = auth(CLT_S02)

    # Get Citylight PTM events
    events = client.get("/api/ptm/events", headers=h_s1).json()
    assert events
    event_id = events[0]["id"]

    # Get available slots
    slots = client.get(f"/api/ptm/events/{event_id}/slots?status=available", headers=h_s1).json()
    assert len(slots) >= 2
    target_slot = slots[0]
    other_slot_same_fac = next(s for s in slots[1:] if s["faculty_id"] == target_slot["faculty_id"])

    # 1. Student 1 books the slot
    book_res = client.post(
        f"/api/ptm/slots/{target_slot['id']}/book",
        json={
            "parent_name": "Ramesh Patel",
            "parent_phone": "9825099881",
            "parent_notes": "Want to review physics homework and mock test mistakes",
        },
        headers=h_s1,
    )
    assert book_res.status_code == 200
    booked = book_res.json()
    assert booked["status"] == "booked"
    assert booked["parent_name"] == "Ramesh Patel"
    assert "physics homework" in booked["parent_notes"]

    # 2. Student 2 tries to book the same slot -> 400 Bad Request
    conflict_res = client.post(
        f"/api/ptm/slots/{target_slot['id']}/book",
        json={"parent_name": "Suresh Shah"},
        headers=h_s2,
    )
    assert conflict_res.status_code == 400
    assert "already booked" in conflict_res.json()["detail"].lower()

    # 3. Student 1 tries to book ANOTHER slot with the SAME faculty -> 400 (duplicate booking prevention)
    dup_fac_res = client.post(
        f"/api/ptm/slots/{other_slot_same_fac['id']}/book",
        json={"parent_name": "Ramesh Patel"},
        headers=h_s1,
    )
    assert dup_fac_res.status_code == 400
    assert "already have a booked meeting" in dup_fac_res.json()["detail"].lower()

    # 4. Student 1 cancels the booking
    cancel_res = client.post(f"/api/ptm/slots/{target_slot['id']}/cancel", headers=h_s1)
    assert cancel_res.status_code == 200
    assert cancel_res.json()["status"] == "available"

    # 5. Student 2 can now book the freed slot
    s2_res = client.post(
        f"/api/ptm/slots/{target_slot['id']}/book",
        json={"parent_name": "Suresh Shah"},
        headers=h_s2,
    )
    assert s2_res.status_code == 200
    assert s2_res.json()["status"] == "booked"


def test_faculty_schedule_and_discussion_remarks(client, auth):
    h_fac = auth(CLT_F1)

    # 1. Faculty checks my-appointments
    appts = client.get("/api/ptm/my-appointments", headers=h_fac).json()
    assert appts
    target_appt = appts[0]
    assert target_appt["faculty_id"]

    # 2. Faculty logs post-discussion guidance remarks
    remarks_res = client.patch(
        f"/api/ptm/slots/{target_appt['id']}/remarks",
        json={
            "faculty_remarks": "Met with parents. Advised daily 45-minute NCERT numerical practice and doubt session attendance.",
            "status": "completed",
        },
        headers=h_fac,
    )
    assert remarks_res.status_code == 200
    completed = remarks_res.json()
    assert completed["status"] == "completed"
    assert "daily 45-minute NCERT" in completed["faculty_remarks"]


def test_ptm_whatsapp_reminders(client, auth):
    h_admin = auth(CLT_ADMIN)
    h_student = auth(CLT_S01)

    # 1. Get Citylight PTM events
    events = client.get("/api/ptm/events", headers=h_admin).json()
    assert events
    event_id = events[0]["id"]

    # 2. Student cannot access broadcast reminders endpoint
    unauth_broadcast = client.post(f"/api/ptm/events/{event_id}/broadcast-reminders", headers=h_student)
    assert unauth_broadcast.status_code == 403

    # 3. Admin lists reminders for booked slots in this event
    reminders = client.get(f"/api/ptm/events/{event_id}/reminders", headers=h_admin).json()
    assert isinstance(reminders, list)
    assert len(reminders) > 0

    first_rem = reminders[0]
    assert first_rem["slot_id"]
    assert first_rem["event_id"] == event_id
    assert first_rem["student_name"]
    assert first_rem["parent_name"]
    assert "Study Circle" in first_rem["message_text"]
    assert "Parent-Teacher Meeting" in first_rem["message_text"]
    assert "whatsapp.com/send" in first_rem["whatsapp_url"]

    # 4. Send single reminder for a slot
    slot_id = first_rem["slot_id"]
    single_res = client.post(f"/api/ptm/slots/{slot_id}/send-reminder", headers=h_admin)
    assert single_res.status_code == 200
    single_data = single_res.json()
    assert single_data["slot_id"] == slot_id
    assert single_data["reminder_sent_at"] is not None

    # 5. Broadcast reminders (with force_all=True so it marks any remaining slots)
    bcast_res = client.post(f"/api/ptm/events/{event_id}/broadcast-reminders?force_all=true", headers=h_admin)
    assert bcast_res.status_code == 200
    bcast_data = bcast_res.json()
    assert bcast_data["event_id"] == event_id
    assert bcast_data["total_booked"] >= len(reminders)
    assert bcast_data["reminders_dispatched"] >= 1
    assert all(r["reminder_sent_at"] is not None for r in bcast_data["reminders"])


def test_consultation_minutes_and_action_item_workflow(client, auth):
    h_fac = auth(CLT_F1)
    h_admin = auth(CLT_ADMIN)
    h_student = auth(CLT_S01)

    # 1. Faculty checks appointments to find a booked slot
    appts = client.get("/api/ptm/my-appointments", headers=h_fac).json()
    assert appts
    slot = appts[0]
    slot_id = slot["id"]

    # 2. Faculty saves structured consultation minutes with strengths, areas, commitments, and initial action items
    consult_payload = {
        "faculty_remarks": "Discussed student's performance in Optics & Calculus tests. Good foundation.",
        "strengths": "Strong grasping in conceptual derivations and theorem proofs.",
        "areas_of_improvement": "Speed in 3-mark numericals; needs systematic rough work habits.",
        "parent_commitments": "Parent agreed to monitor distraction-free 2-hour evening study block.",
        "follow_up_date": "2026-12-15",
        "alignment_rating": 4,
        "status": "completed",
        "action_items": [
            {
                "title": "Solve 20 NCERT Ray Optics Numericals",
                "description": "Complete back exercise questions 1-20 in notebook",
                "category": "homework",
                "assigned_to": "student",
                "priority": "high",
                "due_date": "2026-12-05",
            },
            {
                "title": "Establish 10 PM Phone Curfew at Home",
                "description": "Ensure no digital devices in bedroom after 10 PM on study nights",
                "category": "wellness",
                "assigned_to": "parent",
                "priority": "medium",
                "due_date": "2026-12-01",
            },
        ],
    }
    save_res = client.put(f"/api/ptm/slots/{slot_id}/consultation", json=consult_payload, headers=h_fac)
    assert save_res.status_code == 200
    record = save_res.json()
    assert record["slot_id"] == slot_id
    assert record["alignment_rating"] == 4
    assert "Optics & Calculus" in record["faculty_remarks"]
    assert "strong grasping" in record["strengths"].lower()
    assert len(record["action_items"]) == 2

    # 3. Faculty adds an additional action item individually
    item_payload = {
        "title": "Attend Saturday Kinematics Doubt Clinic",
        "description": "Faculty cabin consultation from 4 PM to 5 PM",
        "category": "academic",
        "assigned_to": "student",
        "priority": "high",
        "due_date": "2026-12-06",
    }
    add_res = client.post(f"/api/ptm/slots/{slot_id}/action-items", json=item_payload, headers=h_fac)
    assert add_res.status_code == 201
    new_item = add_res.json()
    assert new_item["title"] == "Attend Saturday Kinematics Doubt Clinic"
    assert new_item["status"] == "pending"

    # 4. Student can view their consultation record
    s_record_res = client.get(f"/api/ptm/slots/{slot_id}/consultation", headers=h_student)
    assert s_record_res.status_code == 200
    assert len(s_record_res.json()["action_items"]) == 3


def test_action_items_filtering_and_student_status_update(client, auth):
    h_student = auth(CLT_S01)
    h_fac = auth(CLT_F1)

    # 1. Student lists my-action-items
    my_items = client.get("/api/ptm/my-action-items", headers=h_student).json()
    assert my_items
    target_item = my_items[0]
    item_id = target_item["id"]

    # 2. Student updates action item to completed with completion remarks
    update_res = client.patch(
        f"/api/ptm/action-items/{item_id}",
        json={
            "status": "completed",
            "completion_remarks": "Solved all 20 questions in physics notebook and showed to faculty.",
        },
        headers=h_student,
    )
    assert update_res.status_code == 200
    updated = update_res.json()
    assert updated["status"] == "completed"
    assert updated["completed_at"] is not None
    assert "Solved all 20 questions" in updated["completion_remarks"]

    # 3. Filter action items by status
    pending_items = client.get("/api/ptm/action-items?status=pending", headers=h_fac).json()
    completed_items = client.get("/api/ptm/action-items?status=completed", headers=h_fac).json()
    assert any(it["id"] == item_id for it in completed_items)
    assert not any(it["id"] == item_id for it in pending_items)


def test_ptm_consultation_summary_whatsapp_dispatch(client, auth):
    h_fac = auth(CLT_F1)
    h_admin = auth(CLT_ADMIN)

    # 1. Get an appointment
    appts = client.get("/api/ptm/my-appointments", headers=h_fac).json()
    assert appts
    slot_id = appts[0]["id"]

    # 2. Get WhatsApp summary dispatch text
    dispatch_res = client.get(f"/api/ptm/slots/{slot_id}/summary-dispatch", headers=h_fac)
    assert dispatch_res.status_code == 200
    dispatch_data = dispatch_res.json()
    assert dispatch_data["slot_id"] == slot_id
    assert "Study Circle" in dispatch_data["message_text"]
    assert "Key Strengths" in dispatch_data["message_text"]
    assert "Agreed Action Items" in dispatch_data["message_text"]
    assert "whatsapp.com/send" in dispatch_data["whatsapp_url"]

    # 3. Mark summary sent
    send_res = client.post(f"/api/ptm/slots/{slot_id}/send-summary", headers=h_admin)
    assert send_res.status_code == 200
    assert send_res.json()["summary_sent_at"] is not None


