from datetime import date, timedelta

from app.seed import SUPER_EMAIL, SUPER_PASSWORD

CLT_ADMIN, ADJ_ADMIN = "clt.admin@studycircle.in", "adj.admin@studycircle.in"
CLT_F1, CLT_F2 = "clt.f1@studycircle.in", "clt.f2@studycircle.in"
CLT_S01 = "clt.s01@studycircle.in"


# ---- auth -------------------------------------------------------------
def test_login_and_me(client, auth):
    r = client.get("/api/auth/me", headers=auth(CLT_ADMIN))
    assert r.status_code == 200
    body = r.json()
    assert body["role"] == "branch_admin" and body["branch_name"] == "Study Circle City Light (Head Branch)"


def test_bad_login_and_unauthenticated(client):
    assert client.post("/api/auth/login", json={"email": CLT_ADMIN, "password": "wrong"}).status_code == 401
    assert client.post("/api/auth/login", json={"email": "nobody@x.in", "password": "whatever1"}).status_code == 401
    assert client.get("/api/students").status_code == 401
    assert client.get("/api/students", headers={"Authorization": "Bearer garbage"}).status_code == 401


# ---- branch isolation -------------------------------------------------
def test_branch_admin_only_sees_own_branch(client, auth, branches):
    rows = client.get("/api/students?limit=500", headers=auth(CLT_ADMIN)).json()
    assert rows and {r["branch_id"] for r in rows} == {branches["CLT"]}
    assert [b["code"] for b in client.get("/api/branches", headers=auth(CLT_ADMIN)).json()] == ["CLT"]


def test_cross_branch_access_is_blocked(client, auth, branches):
    adj_student = client.get("/api/students", headers=auth(ADJ_ADMIN)).json()[0]
    adj_batch = client.get("/api/batches", headers=auth(ADJ_ADMIN)).json()[0]
    h = auth(CLT_ADMIN)
    assert client.get(f"/api/students/{adj_student['id']}", headers=h).status_code == 404
    assert client.patch(f"/api/students/{adj_student['id']}", headers=h, json={"full_name": "Hacked"}).status_code == 404
    assert client.get(f"/api/batches/{adj_batch['id']}", headers=h).status_code == 404
    assert client.get(f"/api/students?branch_id={branches['ADJ']}", headers=h).status_code == 403
    assert client.get(f"/api/reports/dashboard?branch_id={branches['ADJ']}", headers=h).status_code == 403
    r = client.post("/api/students", headers=h, json={
        "email": "x1@example.com", "password": "Password1!", "full_name": "Cross Branch", "branch_id": branches["ADJ"]})
    assert r.status_code == 403


def test_cannot_enroll_student_into_other_branch_batch(client, auth):
    clt_student = client.get("/api/students", headers=auth(CLT_ADMIN)).json()[0]
    adj_batch = client.get("/api/batches", headers=auth(ADJ_ADMIN)).json()[0]
    assert client.post(f"/api/batches/{adj_batch['id']}/students", headers=auth(CLT_ADMIN), json={"student_id": clt_student["id"]}).status_code == 404
    # Even super admin cannot mix branches.
    r = client.post(f"/api/batches/{adj_batch['id']}/students", headers=auth(SUPER_EMAIL), json={"student_id": clt_student["id"]})
    assert r.status_code == 400


def test_only_super_admin_manages_branches(client, auth):
    body = {"code": "TST", "name": "Test Branch", "city": "Testville"}
    assert client.post("/api/branches", headers=auth(CLT_ADMIN), json=body).status_code == 403
    assert client.get("/api/reports/branches", headers=auth(CLT_ADMIN)).status_code == 403
    r = client.post("/api/branches", headers=auth(SUPER_EMAIL), json=body)
    assert r.status_code == 201
    assert client.post("/api/branches", headers=auth(SUPER_EMAIL), json=body).status_code == 409
    new_id = r.json()["id"]
    r = client.post(f"/api/branches/{new_id}/admins", headers=auth(SUPER_EMAIL),
                    json={"email": "tst.admin@studycircle.in", "password": "Password1!", "full_name": "Test Admin"})
    assert r.status_code == 201
    # The new admin is locked to the new branch and sees none of the demo data.
    h = auth("tst.admin@studycircle.in", "Password1!")
    assert client.get("/api/students", headers=h).json() == []


def test_super_admin_sees_everything(client, auth, branches):
    h = auth(SUPER_EMAIL)
    rows = client.get("/api/students?limit=500", headers=h).json()
    assert {r["branch_id"] for r in rows} >= {branches["CLT"], branches["ADJ"], branches["J9"], branches["VES"], branches["KTG"]}
    comparison = client.get("/api/reports/branches", headers=h).json()
    assert {r["code"] for r in comparison} >= {"CLT", "ADJ", "J9", "VES", "KTG"}
    # Creating without a branch is ambiguous for super admin.
    r = client.post("/api/students", headers=h, json={"email": "nb@example.com", "password": "Password1!", "full_name": "No Branch"})
    assert r.status_code == 422


# ---- students & faculty ----------------------------------------------
def test_create_student_assigns_admission_no_and_can_login(client, auth, branches):
    r = client.post("/api/students", headers=auth(CLT_ADMIN), json={
        "email": "new.student@example.com", "password": "Password1!", "full_name": "New Student", "class_level": "10"})
    assert r.status_code == 201, r.text
    s = r.json()
    assert s["branch_id"] == branches["CLT"] and s["admission_no"].startswith("CLT-")
    assert client.post("/api/students", headers=auth(CLT_ADMIN), json={
        "email": "NEW.student@example.com", "password": "Password1!", "full_name": "Dup"}).status_code == 409
    h = auth("new.student@example.com", "Password1!")
    assert client.get("/api/students/me", headers=h).json()["id"] == s["id"]


def test_student_role_restrictions(client, auth):
    h = auth(CLT_S01)
    assert client.get("/api/students", headers=h).status_code == 403
    assert client.post("/api/students", headers=h, json={"email": "e@e.com", "password": "Password1!", "full_name": "Eve"}).status_code == 403
    me = client.get("/api/students/me", headers=h).json()
    assert client.get(f"/api/students/{me['id']}", headers=h).status_code == 200
    other = client.get("/api/students", headers=auth(CLT_ADMIN)).json()
    other_id = next(x["id"] for x in other if x["id"] != me["id"])
    assert client.get(f"/api/students/{other_id}", headers=h).status_code == 404


def test_deactivated_user_cannot_login(client, auth):
    r = client.post("/api/students", headers=auth(CLT_ADMIN), json={
        "email": "leaver@example.com", "password": "Password1!", "full_name": "Leaver"})
    sid = r.json()["id"]
    assert client.post("/api/auth/login", json={"email": "leaver@example.com", "password": "Password1!"}).status_code == 200
    assert client.patch(f"/api/students/{sid}", headers=auth(CLT_ADMIN), json={"is_active": False}).status_code == 200
    assert client.post("/api/auth/login", json={"email": "leaver@example.com", "password": "Password1!"}).status_code == 401


# ---- faculty scoping --------------------------------------------------
def test_faculty_sees_only_own_batches_and_students(client, auth):
    h = auth(CLT_F1)
    batches = client.get("/api/batches", headers=h).json()
    assert len(batches) == 1 and batches[0]["subject"] == "Science & Mathematics"
    all_branch = client.get("/api/batches", headers=auth(CLT_ADMIN)).json()
    other = next(b for b in all_branch if b["id"] != batches[0]["id"])
    assert client.get(f"/api/batches/{other['id']}", headers=h).status_code == 404
    mine = {s["id"] for s in client.get(f"/api/batches/{batches[0]['id']}/students", headers=h).json()}
    listed = {s["id"] for s in client.get("/api/students", headers=h).json()}
    assert listed == mine and mine
    assert client.get("/api/faculty", headers=h).status_code == 403
    assert client.get("/api/fees/invoices", headers=h).status_code == 403


def test_attendance_mark_rules(client, auth):
    h = auth(CLT_F1)
    batch = client.get("/api/batches", headers=h).json()[0]
    students = client.get(f"/api/batches/{batch['id']}/students", headers=h).json()
    ids = [s["id"] for s in students]
    today = date.today().isoformat()

    r = client.post("/api/attendance/mark", headers=h, json={"batch_id": batch["id"], "on_date": today,
                    "records": [{"student_id": i, "status": "present"} for i in ids]})
    assert r.status_code == 200 and len(r.json()) == len(ids)

    # Re-marking overwrites rather than duplicating.
    r = client.post("/api/attendance/mark", headers=h, json={"batch_id": batch["id"], "on_date": today,
                    "records": [{"student_id": ids[0], "status": "absent", "note": "sick"}]})
    assert r.status_code == 200
    day = client.get(f"/api/attendance?batch_id={batch['id']}&on_date={today}", headers=h).json()
    assert len(day) == len(ids)
    assert next(x for x in day if x["student_id"] == ids[0])["status"] == "absent"

    # Attendance WhatsApp alert endpoint
    alerts = client.get(f"/api/attendance/alerts?batch_id={batch['id']}&on_date={today}", headers=h).json()
    assert len(alerts) >= 1
    absent_alert = next(a for a in alerts if a["student_id"] == ids[0])
    assert absent_alert["status"] == "absent"
    assert "ABSENT" in absent_alert["formatted_message"]
    assert "whatsapp.com" in absent_alert["whatsapp_url"]

    future = (date.today() + timedelta(days=1)).isoformat()
    assert client.post("/api/attendance/mark", headers=h, json={"batch_id": batch["id"], "on_date": future,
                       "records": [{"student_id": ids[0], "status": "present"}]}).status_code == 400
    assert client.post("/api/attendance/mark", headers=h, json={"batch_id": batch["id"], "on_date": today,
                       "records": [{"student_id": 999999, "status": "present"}]}).status_code == 400
    assert client.post("/api/attendance/mark", headers=h, json={"batch_id": batch["id"], "on_date": today,
                       "records": [{"student_id": ids[0], "status": "present"}, {"student_id": ids[0], "status": "late"}]}).status_code == 400


def test_faculty_cannot_mark_another_teachers_batch(client, auth):
    other_batch = client.get("/api/batches", headers=auth(CLT_F2)).json()[0]
    students = client.get(f"/api/batches/{other_batch['id']}/students", headers=auth(CLT_F2)).json()
    r = client.post("/api/attendance/mark", headers=auth(CLT_F1), json={
        "batch_id": other_batch["id"], "on_date": date.today().isoformat(),
        "records": [{"student_id": students[0]["id"], "status": "present"}]})
    assert r.status_code == 404


def test_attendance_summary_percentage(client, auth):
    admin = auth(CLT_ADMIN)
    batch = client.get("/api/batches", headers=admin).json()[0]
    s = client.post("/api/students", headers=admin, json={"email": "att@example.com", "password": "Password1!", "full_name": "Att Test"}).json()
    assert client.post(f"/api/batches/{batch['id']}/students", headers=admin, json={"student_id": s["id"]}).status_code == 201
    assert client.post(f"/api/batches/{batch['id']}/students", headers=admin, json={"student_id": s["id"]}).status_code == 409
    for offset, status in enumerate(["present", "present", "late", "absent"], start=1):
        d = (date.today() - timedelta(days=offset)).isoformat()
        assert client.post("/api/attendance/mark", headers=admin, json={
            "batch_id": batch["id"], "on_date": d, "records": [{"student_id": s["id"], "status": status}]}).status_code == 200
    summ = client.get(f"/api/attendance/student/{s['id']}", headers=admin).json()
    assert (summ["total"], summ["present"], summ["late"], summ["absent"]) == (4, 2, 1, 1)
    assert summ["percentage"] == 75.0  # late counts as attended
    mine = client.get("/api/attendance/me", headers=auth("att@example.com", "Password1!")).json()
    assert mine["percentage"] == 75.0
    rep = client.get(f"/api/reports/attendance?batch_id={batch['id']}", headers=admin).json()
    assert next(x for x in rep["students"] if x["student_id"] == s["id"])["percentage"] == 75.0


# ---- fees -------------------------------------------------------------
def test_invoice_payment_lifecycle(client, auth):
    admin = auth(CLT_ADMIN)
    s = client.post("/api/students", headers=admin, json={"email": "fee@example.com", "password": "Password1!", "full_name": "Fee Test"}).json()
    future = (date.today() + timedelta(days=10)).isoformat()
    past = (date.today() - timedelta(days=10)).isoformat()

    inv = client.post("/api/fees/invoices", headers=admin, json={"student_id": s["id"], "title": "Term 1", "amount": 1000, "due_date": future}).json()
    assert (inv["status"], inv["balance"]) == ("pending", 1000)
    inv = client.post("/api/fees/payments", headers=admin, json={"invoice_id": inv["id"], "amount": 400, "method": "upi", "reference": "UPI123"}).json()
    assert (inv["status"], inv["paid"], inv["balance"]) == ("partial", 400, 600)
    assert client.post("/api/fees/payments", headers=admin, json={"invoice_id": inv["id"], "amount": 601, "method": "cash"}).status_code == 400
    inv = client.post("/api/fees/payments", headers=admin, json={"invoice_id": inv["id"], "amount": 600, "method": "cash"}).json()
    assert (inv["status"], inv["balance"]) == ("paid", 0)

    # Fee receipt test
    pay_id = inv["payments"][0]["id"]
    rec = client.get(f"/api/fees/payments/{pay_id}/receipt", headers=admin).json()
    assert rec["receipt_no"].startswith("SC-CLT-")
    assert rec["amount"] in (400, 600)
    assert rec["student_name"] == "Fee Test"
    assert rec["branch_name"] == "Study Circle City Light (Head Branch)"

    # Student can access own receipt
    s_token = auth("fee@example.com", "Password1!")
    s_rec = client.get(f"/api/fees/payments/{pay_id}/receipt", headers=s_token).json()
    assert s_rec["receipt_no"] == rec["receipt_no"]

    # Other branch admin cannot access CLT receipt
    assert client.get(f"/api/fees/payments/{pay_id}/receipt", headers=auth(ADJ_ADMIN)).status_code == 404

    late = client.post("/api/fees/invoices", headers=admin, json={"student_id": s["id"], "title": "Term 0", "amount": 500, "due_date": past}).json()
    assert late["status"] == "overdue"
    assert any(d["student_id"] == s["id"] and d["overdue_balance"] == 500 for d in client.get("/api/reports/fees/defaulters", headers=admin).json())

    mine = client.get("/api/fees/me", headers=auth("fee@example.com", "Password1!")).json()
    assert {i["title"] for i in mine} == {"Term 1", "Term 0"}
    assert client.post("/api/fees/payments", headers=auth("fee@example.com", "Password1!"), json={"invoice_id": late["id"], "amount": 1, "method": "cash"}).status_code == 403


def test_bulk_invoicing_is_idempotent(client, auth):
    admin = auth(CLT_ADMIN)
    batch = client.get("/api/batches", headers=admin).json()[0]
    due = (date.today() + timedelta(days=30)).isoformat()
    body = {"batch_id": batch["id"], "title": "Bulk Test Fee", "due_date": due}
    first = client.post("/api/fees/invoices/bulk", headers=admin, json=body).json()
    again = client.post("/api/fees/invoices/bulk", headers=admin, json=body).json()
    assert first["created"] > 0 and again["created"] == 0 and again["skipped"] == first["created"]
    assert first["amount"] == batch["fee_amount"]


def test_fee_isolation_between_branches(client, auth):
    adj_inv = client.get("/api/fees/invoices", headers=auth(ADJ_ADMIN)).json()[0]
    h = auth(CLT_ADMIN)
    assert client.get(f"/api/fees/invoices/{adj_inv['id']}", headers=h).status_code == 404
    assert client.post("/api/fees/payments", headers=h, json={"invoice_id": adj_inv["id"], "amount": 1, "method": "cash"}).status_code == 404
    clt_rows = client.get("/api/fees/invoices?limit=500", headers=h).json()
    assert adj_inv["id"] not in {i["id"] for i in clt_rows}


# ---- reports ----------------------------------------------------------
def test_dashboard_matches_underlying_records(client, auth, branches):
    h = auth(CLT_ADMIN)
    dash = client.get("/api/reports/dashboard", headers=h).json()
    invoices = client.get("/api/fees/invoices?limit=500", headers=h).json()
    assert dash["scope"] == branches["CLT"]
    assert dash["fees"]["billed"] == sum(i["amount"] for i in invoices)
    assert dash["fees"]["collected"] == sum(i["paid"] for i in invoices)
    assert dash["fees"]["outstanding"] == dash["fees"]["billed"] - dash["fees"]["collected"]
    assert dash["fees"]["overdue"] == sum(i["balance"] for i in invoices if i["status"] == "overdue")
    assert dash["students"] == len(client.get("/api/students?limit=500", headers=h).json())


def test_super_admin_totals_equal_sum_of_branches(client, auth):
    h = auth(SUPER_EMAIL)
    total = client.get("/api/reports/dashboard", headers=h).json()
    rows = client.get("/api/reports/branches", headers=h).json()
    assert total["scope"] == "all"
    assert total["students"] == sum(r["students"] for r in rows)
    assert total["fees"]["collected"] == sum(r["fees"]["collected"] for r in rows)
    assert total["fees"]["overdue"] == sum(r["fees"]["overdue"] for r in rows)


def test_monthly_collection_totals(client, auth):
    h = auth(CLT_ADMIN)
    inv = client.get("/api/fees/invoices?limit=500", headers=h).json()
    year = date.today().year
    expected = sum(p["amount"] for i in inv for p in i["payments"] if p["paid_on"].startswith(str(year)))
    rep = client.get(f"/api/reports/fees/monthly?year={year}", headers=h).json()
    assert rep["total"] == expected and len(rep["months"]) == 12


# ---- production hardening tests ---------------------------------------
def test_security_headers_present(client):
    r = client.get("/api/health")
    assert r.status_code == 200
    assert r.headers.get("X-Content-Type-Options") == "nosniff"
    assert r.headers.get("X-Frame-Options") == "DENY"
    assert r.headers.get("X-XSS-Protection") == "1; mode=block"
    assert r.headers.get("Referrer-Policy") == "strict-origin-when-cross-origin"


def test_login_rate_limiting(client):
    from app.security import login_rate_limiter
    test_email = "brute_target@example.com"
    # Ensure fresh state
    for k in list(login_rate_limiter._history.keys()):
        if test_email in k:
            login_rate_limiter.reset(k)

    # Fire 5 failed attempts
    for _ in range(5):
        r = client.post("/api/auth/login", json={"email": test_email, "password": "bad"})
        assert r.status_code == 401

    # 6th attempt should be blocked by rate limiter
    blocked = client.post("/api/auth/login", json={"email": test_email, "password": "bad"})
    assert blocked.status_code == 429
    assert "Retry-After" in blocked.headers


def test_password_reset_flow(client):
    email = "reset_test@example.com"
    # Create student to test reset
    admin = {"Authorization": client.post("/api/auth/login", json={"email": SUPER_EMAIL, "password": SUPER_PASSWORD}).json()["access_token"]}
    branches_map = {b["code"]: b["id"] for b in client.get("/api/branches", headers={"Authorization": f"Bearer {admin['Authorization']}"}).json()}
    
    st_res = client.post(
        "/api/students",
        headers={"Authorization": f"Bearer {admin['Authorization']}"},
        json={"email": email, "password": "OriginalPassword1!", "full_name": "Reset Tester", "branch_id": branches_map["CLT"]},
    )
    assert st_res.status_code == 201

    # Request reset token
    forgot = client.post("/api/auth/forgot-password", json={"email": email})
    assert forgot.status_code == 200
    token = forgot.json()["reset_token"]
    assert token is not None

    # Reset password
    reset = client.post("/api/auth/reset-password", json={"token": token, "new_password": "NewStrongPassword123!"})
    assert reset.status_code == 200

    # Old password fails
    assert client.post("/api/auth/login", json={"email": email, "password": "OriginalPassword1!"}).status_code == 401

    # New password succeeds
    login_res = client.post("/api/auth/login", json={"email": email, "password": "NewStrongPassword123!"})
    assert login_res.status_code == 200
    assert "access_token" in login_res.json()


def test_collision_safe_admission_generation(client, auth, branches):
    h = auth(CLT_ADMIN)
    # Create two students and ensure their admission numbers are sequentially incremented
    s1 = client.post("/api/students", headers=h, json={"email": "seq1@test.com", "password": "Password1!", "full_name": "Seq One"}).json()
    s2 = client.post("/api/students", headers=h, json={"email": "seq2@test.com", "password": "Password1!", "full_name": "Seq Two"}).json()
    assert s1["admission_no"] != s2["admission_no"]
    num1 = int(s1["admission_no"].split("-")[-1])
    num2 = int(s2["admission_no"].split("-")[-1])
    assert num2 == num1 + 1
