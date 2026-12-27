from datetime import date, timedelta
from app.seed import SUPER_EMAIL

CLT_ADMIN = "clt.admin@studycircle.in"
CLT_S01 = "clt.s01@studycircle.in"
CLT_S02 = "clt.s02@studycircle.in"


def test_generate_installment_schedule_3_term(client, auth):
    h_admin = auth(CLT_ADMIN)
    h_student = auth(CLT_S01)

    # 1. Get student profile for CLT_S01
    s_profile = client.get("/api/students/me", headers=h_student).json()
    student_id = s_profile["id"]

    # 2. Admin generates 3-term installment plan of ₹60,000
    plan_payload = {
        "student_id": student_id,
        "plan_name": "Class 10 CBSE 3-Term Trimester Plan 2026-27",
        "total_amount": 60000,
        "plan_type": "3_term",
        "first_due_date": "2026-11-15",
    }
    gen_res = client.post("/api/fees/installments/generate", json=plan_payload, headers=h_admin)
    assert gen_res.status_code == 201
    plan = gen_res.json()
    assert plan["student_id"] == student_id
    assert plan["total_amount"] == 60000
    assert plan["installments_count"] == 3
    assert len(plan["invoices"]) == 3

    # Check breakdown: 40% (24,000), 30% (18,000), 30% (18,000)
    inv1, inv2, inv3 = plan["invoices"]
    assert inv1["installment_no"] == 1
    assert inv1["amount"] == 24000
    assert inv1["total_installments"] == 3
    assert "Term 1" in inv1["title"]

    assert inv2["installment_no"] == 2
    assert inv2["amount"] == 18000
    assert inv2["total_installments"] == 3
    assert "Term 2" in inv2["title"]

    assert inv3["installment_no"] == 3
    assert inv3["amount"] == 18000
    assert inv3["total_installments"] == 3
    assert "Term 3" in inv3["title"]

    # 3. Student can fetch their installment schedule
    sched_res = client.get(f"/api/fees/students/{student_id}/installment-schedule", headers=h_student)
    assert sched_res.status_code == 200
    sched = sched_res.json()
    assert sched["total_amount"] >= 60000
    assert any("Term 1" in i["title"] for i in sched["invoices"])


def test_post_dated_cheque_lifecycle_and_auto_clearance(client, auth):
    h_admin = auth(CLT_ADMIN)
    h_student = auth(CLT_S02)

    s_profile = client.get("/api/students/me", headers=h_student).json()
    student_id = s_profile["id"]

    # 1. Create a fee invoice
    inv_res = client.post(
        "/api/fees/invoices",
        json={
            "student_id": student_id,
            "title": "Term 2 Coaching Fees (Class 10 CBSE)",
            "amount": 25000,
            "due_date": "2026-12-15",
        },
        headers=h_admin,
    )
    assert inv_res.status_code == 201
    invoice = inv_res.json()
    invoice_id = invoice["id"]
    assert invoice["balance"] == 25000

    # 2. Parent submits physical PDC into branch vault
    pdc_payload = {
        "student_id": student_id,
        "invoice_id": invoice_id,
        "cheque_number": "000492",
        "bank_name": "HDFC Bank",
        "bank_branch": "Ghod Dod Road, Surat",
        "cheque_date": "2026-12-15",
        "amount": 25000,
        "account_holder": "Kishorbhai Shah",
        "notes": "Post-dated cheque received at admission desk",
    }
    pdc_res = client.post("/api/fees/pdc", json=pdc_payload, headers=h_admin)
    assert pdc_res.status_code == 201
    pdc = pdc_res.json()
    pdc_id = pdc["id"]
    assert pdc["status"] == "in_hand"
    assert pdc["cheque_number"] == "000492"
    assert pdc["amount"] == 25000

    # 3. Verify invoice is now flagged as PDC backed
    updated_inv = client.get(f"/api/fees/invoices/{invoice_id}", headers=h_admin).json()
    assert updated_inv["is_pdc_backed"] is True
    assert updated_inv["pdc_id"] == pdc_id
    assert updated_inv["pdc_status"] == "in_hand"

    # 4. Cheque matures: Admin deposits cheque in bank
    dep_res = client.post(f"/api/fees/pdc/{pdc_id}/deposit", headers=h_admin)
    assert dep_res.status_code == 200
    deposited = dep_res.json()
    assert deposited["status"] == "deposited"
    assert deposited["deposited_on"] is not None

    # 5. Bank credits funds: Admin marks cheque cleared -> Automated payment created!
    clear_res = client.post(f"/api/fees/pdc/{pdc_id}/clear", headers=h_admin)
    assert clear_res.status_code == 200
    cleared = clear_res.json()
    assert cleared["status"] == "cleared"
    assert cleared["cleared_on"] is not None
    assert cleared["payment_id"] is not None

    # 6. Verify invoice is now fully paid and has payment record
    inv_after_clear = client.get(f"/api/fees/invoices/{invoice_id}", headers=h_admin).json()
    assert inv_after_clear["status"] == "paid"
    assert inv_after_clear["balance"] == 0
    assert len(inv_after_clear["payments"]) >= 1
    payment = inv_after_clear["payments"][-1]
    assert payment["method"] == "cheque"
    assert "000492" in payment["reference"]


def test_post_dated_cheque_bounce_workflow_and_notice(client, auth):
    h_admin = auth(CLT_ADMIN)
    h_student = auth(CLT_S01)

    s_profile = client.get("/api/students/me", headers=h_student).json()
    student_id = s_profile["id"]

    # 1. Create fee invoice and record PDC
    inv_res = client.post(
        "/api/fees/invoices",
        json={
            "student_id": student_id,
            "title": "Term 3 Test Series & Notes",
            "amount": 15000,
            "due_date": "2026-11-20",
        },
        headers=h_admin,
    )
    inv_id = inv_res.json()["id"]

    pdc_res = client.post(
        "/api/fees/pdc",
        json={
            "student_id": student_id,
            "invoice_id": inv_id,
            "cheque_number": "771234",
            "bank_name": "State Bank of India",
            "bank_branch": "Athwagate, Surat",
            "cheque_date": "2026-11-20",
            "amount": 15000,
            "account_holder": "Ramesh Patel",
        },
        headers=h_admin,
    )
    pdc_id = pdc_res.json()["id"]

    # 2. Admin deposits cheque
    client.post(f"/api/fees/pdc/{pdc_id}/deposit", headers=h_admin)

    # 3. Cheque bounces: Admin records bounce
    bounce_res = client.post(
        f"/api/fees/pdc/{pdc_id}/bounce?bounce_reason=Insufficient+Funds&bounce_charge=500",
        headers=h_admin,
    )
    assert bounce_res.status_code == 200
    notice = bounce_res.json()
    assert notice["pdc_id"] == pdc_id
    assert notice["bounce_reason"] == "Insufficient Funds"
    assert notice["bounce_charge"] == 500
    assert notice["total_payable"] == 15500
    assert "CHEQUE DISHONOR (BOUNCE) NOTICE" in notice["whatsapp_message"]
    assert "771234" in notice["whatsapp_message"]
    assert "whatsapp.com/send" in notice["whatsapp_url"]

    # 4. Check PDC status is bounced
    pdc_after = client.get(f"/api/fees/pdc?status=bounced", headers=h_admin).json()
    assert any(p["id"] == pdc_id for p in pdc_after)


def test_pdc_kpis_and_search(client, auth):
    h_admin = auth(CLT_ADMIN)

    # 1. Fetch real-time KPIs
    kpi_res = client.get("/api/fees/pdc/kpis", headers=h_admin)
    assert kpi_res.status_code == 200
    kpis = kpi_res.json()
    assert "total_pdcs" in kpis
    assert "in_hand_count" in kpis
    assert "maturing_next_7_days_count" in kpis
    assert "cleared_count" in kpis
    assert "bounced_count" in kpis
    assert kpis["total_pdcs"] >= 2

    # 2. Search PDCs by cheque number
    search_res = client.get("/api/fees/pdc?search=000492", headers=h_admin)
    assert search_res.status_code == 200
    results = search_res.json()
    assert len(results) >= 1
    assert results[0]["cheque_number"] == "000492"


def test_student_me_installment_schedule(client, auth):
    h_student = auth(CLT_S01)
    res = client.get("/api/fees/me/installment-schedule", headers=h_student)
    assert res.status_code == 200
    data = res.json()
    assert "student_name" in data
    assert "total_amount" in data
    assert "invoices" in data
    assert isinstance(data["invoices"], list)
