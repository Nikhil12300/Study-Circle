from datetime import date, timedelta
from app.seed import SUPER_EMAIL

CLT_ADMIN = "clt.admin@studycircle.in"
CLT_F1 = "clt.f1@studycircle.in"
CLT_S01, CLT_S02 = "clt.s01@studycircle.in", "clt.s02@studycircle.in"


def test_weekly_digest_preview(client, auth):
    h_admin = auth(CLT_ADMIN)
    h_student = auth(CLT_S01)

    # 1. Fetch batches
    batches = client.get("/api/batches", headers=h_admin).json()
    assert batches
    b_id = batches[0]["id"]

    # 2. Preview weekly digest for batch
    today = date.today()
    week_start = (today - timedelta(days=6)).isoformat()
    week_end = today.isoformat()

    res = client.get(
        f"/api/digests/preview?batch_id={b_id}&week_start={week_start}&week_end={week_end}",
        headers=h_admin,
    )
    assert res.status_code == 200
    data = res.json()
    assert data["batch_id"] == b_id
    assert "students" in data
    assert len(data["students"]) > 0

    st = data["students"][0]
    assert "attendance" in st
    assert "weekly_exams" in st
    assert "upcoming_exams" in st
    assert "whatsapp_message" in st
    assert "whatsapp.com/send" in st["whatsapp_url"]
    assert "sms_message" in st
    assert "Study Circle" in st["whatsapp_message"]


def test_single_student_weekly_digest(client, auth):
    h_admin = auth(CLT_ADMIN)
    h_student = auth(CLT_S01)

    # Get student profile
    me = client.get("/api/students/me", headers=h_student).json()
    sid = me["id"]

    # View digest with custom note
    res = client.get(
        f"/api/digests/students/{sid}?custom_note=Revise+Derivations+Chapter+4",
        headers=h_admin,
    )
    assert res.status_code == 200
    digest = res.json()
    assert digest["student_id"] == sid
    assert "Revise Derivations Chapter 4" in digest["faculty_note"]
    assert "Revise Derivations Chapter 4" in digest["whatsapp_message"]


def test_weekly_digest_dispatch_and_history(client, auth):
    h_admin = auth(CLT_ADMIN)

    batches = client.get("/api/batches", headers=h_admin).json()
    b_id = batches[0]["id"]

    # Dispatch weekly digest to batch
    payload = {
        "batch_id": b_id,
        "channel": "whatsapp",
        "custom_note": "Please ensure attendance in upcoming CBSE prelims.",
    }
    dispatch_res = client.post("/api/digests/dispatch", json=payload, headers=h_admin)
    assert dispatch_res.status_code == 200
    result = dispatch_res.json()
    assert result["dispatched_count"] > 0
    assert len(result["records"]) > 0

    # Verify audit log history
    hist_res = client.get(f"/api/digests/history?batch_id={b_id}", headers=h_admin)
    assert hist_res.status_code == 200
    history = hist_res.json()
    assert len(history) > 0
    first = history[0]
    assert first["channel"] == "whatsapp"
    assert "Study Circle" in first["message_text"]
    assert first["status"] == "sent"
