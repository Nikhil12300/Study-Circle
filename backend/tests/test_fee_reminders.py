from datetime import date, timedelta
from app.seed import SUPER_EMAIL

CLT_ADMIN, ADJ_ADMIN = "clt.admin@studycircle.in", "adj.admin@studycircle.in"
CLT_S01, CLT_S02 = "clt.s01@studycircle.in", "clt.s02@studycircle.in"


def test_fee_reminders_list_and_summary(client, auth):
    h_admin = auth(CLT_ADMIN)
    h_student = auth(CLT_S01)

    # 1. Student cannot access reminders list
    unauth = client.get("/api/fees/reminders", headers=h_student)
    assert unauth.status_code == 403

    # 2. Admin retrieves reminders list
    reminders = client.get("/api/fees/reminders", headers=h_admin).json()
    assert isinstance(reminders, list)
    assert len(reminders) > 0

    first = reminders[0]
    assert first["invoice_id"]
    assert first["student_name"]
    assert first["balance_amount"] > 0
    assert "whatsapp_message" in first
    assert "Study Circle" in first["whatsapp_message"]
    assert "whatsapp.com/send" in first["whatsapp_url"]
    assert "sms:" in first["sms_url"]

    # 3. Summary endpoint
    summary = client.get("/api/fees/reminders/summary", headers=h_admin).json()
    assert summary["total_unpaid_invoices"] >= len(reminders)
    assert summary["total_outstanding_amount"] > 0
    assert "total_overdue_invoices" in summary
    assert "total_upcoming_invoices" in summary


def test_fee_reminder_single_and_broadcast_dispatch(client, auth):
    h_admin = auth(CLT_ADMIN)

    reminders = client.get("/api/fees/reminders", headers=h_admin).json()
    assert reminders
    target = reminders[0]
    inv_id = target["invoice_id"]

    # 1. Dispatch single reminder
    disp_res = client.post(f"/api/fees/invoices/{inv_id}/send-reminder?channel=whatsapp", headers=h_admin)
    assert disp_res.status_code == 200
    disp_data = disp_res.json()
    assert disp_data["invoice_id"] == inv_id
    assert disp_data["reminder_sent_at"] is not None

    # 2. Broadcast reminders (with force_all=True)
    bcast_payload = {
        "filter_type": "all_unpaid",
        "channel": "whatsapp",
        "force_all": True,
    }
    bcast_res = client.post("/api/fees/reminders/broadcast", json=bcast_payload, headers=h_admin)
    assert bcast_res.status_code == 200
    bcast_data = bcast_res.json()
    assert bcast_data["total_target_invoices"] >= 1
    assert bcast_data["reminders_dispatched"] >= 1
    assert all(r["reminder_sent_at"] is not None for r in bcast_data["reminders"])


def test_student_balance_summary_and_whatsapp_receipt(client, auth):
    h_admin = auth(CLT_ADMIN)
    h_student = auth(CLT_S01)

    # 1. Get an invoice for student
    invoices = client.get("/api/fees/invoices", headers=h_admin).json()
    assert invoices
    inv = invoices[0]
    sid = inv["student_id"]

    # 2. Get student consolidated balance statement
    bal_res = client.get(f"/api/fees/students/{sid}/balance-summary", headers=h_admin)
    assert bal_res.status_code == 200
    bal_data = bal_res.json()
    assert bal_data["student_id"] == sid
    assert bal_data["total_billed"] > 0
    assert "FEE ACCOUNT STATEMENT" in bal_data["whatsapp_message"]
    assert "whatsapp.com/send" in bal_data["whatsapp_url"]

    # 3. If there is a payment, test digital WhatsApp fee receipt
    payments_res = client.get(f"/api/fees/invoices/{inv['id']}", headers=h_admin).json()
    if payments_res.get("payments"):
        pay_id = payments_res["payments"][0]["id"]
        rcpt_res = client.get(f"/api/fees/payments/{pay_id}/whatsapp-receipt", headers=h_admin)
        assert rcpt_res.status_code == 200
        rcpt_data = rcpt_res.json()
        assert rcpt_data["payment_id"] == pay_id
        assert "PAYMENT RECEIPT" in rcpt_data["whatsapp_message"]
        assert "whatsapp.com/send" in rcpt_data["whatsapp_url"]
