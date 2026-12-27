from datetime import date, timedelta
from app.seed import SUPER_EMAIL

CLT_ADMIN = "clt.admin@studycircle.in"
CLT_F1 = "clt.f1@studycircle.in"
CLT_S01 = "clt.s01@studycircle.in"


def test_inquiry_lifecycle_and_conversion(client, auth):
    h_admin = auth(CLT_ADMIN)

    # 1. Capture a new prospective walk-in lead
    today_d = date.today()
    tomorrow_d = today_d + timedelta(days=1)

    create_res = client.post(
        "/api/inquiries",
        headers=h_admin,
        json={
            "student_name": "Aarav Shah",
            "guardian_name": "Suresh Shah",
            "phone": "9825123456",
            "email": "aarav.shah@gmail.com",
            "current_school": "Delhi Public School Surat",
            "class_level": "10",
            "target_stream": "CBSE Board Top 1% & NTSE",
            "source": "walk_in",
            "notes": "Parent visited Ghod Dod Road campus. Inquiring for Class 10 Science & Maths.",
            "next_followup_date": tomorrow_d.isoformat(),
        },
    )
    assert create_res.status_code == 201
    inq = create_res.json()
    inq_id = inq["id"]
    assert inq["student_name"] == "Aarav Shah"
    assert inq["status"] == "new"
    assert inq["followups_count"] == 1

    # 2. Check KPIs
    kpi_res = client.get("/api/inquiries/kpis", headers=h_admin)
    assert kpi_res.status_code == 200
    kpis = kpi_res.json()
    assert kpis["total_inquiries"] >= 1
    assert kpis["new_leads_count"] >= 1

    # 3. Counselor logs follow-up call
    followup_res = client.post(
        f"/api/inquiries/{inq_id}/followups",
        headers=h_admin,
        json={
            "interaction_type": "phone_call",
            "notes": "Spoke with father. Student is keen on trial lecture for Physics & Chemistry.",
            "outcome": "Interested in Demo Class",
            "next_followup_date": (today_d + timedelta(days=2)).isoformat(),
            "update_status": "contacted",
        },
    )
    assert followup_res.status_code == 201
    updated_inq = followup_res.json()
    assert updated_inq["status"] == "contacted"
    assert updated_inq["followups_count"] == 2

    # 4. Schedule Demo Lecture
    batches = client.get("/api/batches", headers=h_admin).json()
    assert len(batches) > 0
    demo_batch = batches[0]
    demo_batch_id = demo_batch["id"]

    demo_date = today_d + timedelta(days=3)
    demo_res = client.post(
        f"/api/inquiries/{inq_id}/schedule-demo",
        headers=h_admin,
        json={
            "demo_batch_id": demo_batch_id,
            "demo_date": demo_date.isoformat(),
            "notes": "Assigned to attend Saturday Morning Physics session.",
        },
    )
    assert demo_res.status_code == 200
    demo_invite = demo_res.json()
    assert demo_invite["inquiry_id"] == inq_id
    assert "DEMO CLASS INVITATION" in demo_invite["whatsapp_message"]
    assert "https://api.whatsapp.com/send" in demo_invite["whatsapp_url"]

    # Verify status changed to demo_scheduled
    inq_after_demo = client.get(f"/api/inquiries/{inq_id}", headers=h_admin).json()
    assert inq_after_demo["status"] == "demo_scheduled"
    assert inq_after_demo["demo_batch_id"] == demo_batch_id

    # 5. Convert to Full Admission (1-Click Conversion)
    conv_res = client.post(
        f"/api/inquiries/{inq_id}/convert-admission",
        headers=h_admin,
        json={
            "batch_id": demo_batch_id,
            "admission_fee": 25000,
            "initial_payment": 10000,
            "payment_method": "upi",
        },
    )
    assert conv_res.status_code == 201
    conv = conv_res.json()
    assert conv["inquiry_id"] == inq_id
    assert conv["student_id"] is not None
    assert conv["admission_no"].startswith("SC-")
    assert "OFFICIAL ADMISSION CONFIRMATION" in conv["whatsapp_welcome_message"]

    # Verify inquiry is marked admitted
    inq_admitted = client.get(f"/api/inquiries/{inq_id}", headers=h_admin).json()
    assert inq_admitted["status"] == "admitted"
    assert inq_admitted["converted_student_id"] == conv["student_id"]

    # 6. Verify enrolled student exists and can be queried
    student_res = client.get(f"/api/students/{conv['student_id']}", headers=h_admin)
    assert student_res.status_code == 200
    stu = student_res.json()
    assert stu["full_name"] == "Aarav Shah"
    assert stu["admission_no"] == conv["admission_no"]
