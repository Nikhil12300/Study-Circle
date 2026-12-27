from datetime import date, timedelta
from app.seed import SUPER_EMAIL

CLT_ADMIN, ADJ_ADMIN = "clt.admin@studycircle.in", "adj.admin@studycircle.in"
CLT_F1 = "clt.f1@studycircle.in"
CLT_S01, CLT_S02 = "clt.s01@studycircle.in", "clt.s02@studycircle.in"


def test_attendance_alerts_dispatch_and_broadcast(client, auth):
    h_admin = auth(CLT_ADMIN)
    h_student = auth(CLT_S01)

    # 1. Get Citylight batches
    batches = client.get("/api/batches", headers=h_admin).json()
    assert batches
    target_batch = batches[0]
    b_id = target_batch["id"]

    # 2. Get students in this batch
    students = client.get(f"/api/batches/{b_id}/students", headers=h_admin).json()
    assert len(students) >= 2
    s1, s2 = students[0], students[1]

    # 3. Mark attendance: s1 absent, s2 late for yesterday
    yesterday = (date.today() - timedelta(days=1)).isoformat()
    mark_payload = {
        "batch_id": b_id,
        "on_date": yesterday,
        "records": [
            {"student_id": s1["id"], "status": "absent", "note": "Uninformed leave"},
            {"student_id": s2["id"], "status": "late", "note": "Arrived 15m late"},
        ],
    }
    m_res = client.post("/api/attendance/mark", json=mark_payload, headers=h_admin)
    assert m_res.status_code == 200

    # 4. Get attendance alerts for batch
    alerts = client.get(f"/api/attendance/alerts?batch_id={b_id}&on_date={yesterday}", headers=h_admin).json()
    assert len(alerts) >= 2
    absent_alert = next(a for a in alerts if a["student_id"] == s1["id"])
    late_alert = next(a for a in alerts if a["student_id"] == s2["id"])

    assert absent_alert["status"] == "absent"
    assert "ABSENT" in absent_alert["formatted_message"]
    assert "Study Circle Alert" in absent_alert["sms_text"]
    assert "sms:" in absent_alert["sms_url"]
    assert "whatsapp.com/send" in absent_alert["whatsapp_url"]
    assert absent_alert["alert_sent_at"] is None

    # 5. Dispatch single alert via SMS
    rec_id = absent_alert["record_id"]
    disp_res = client.post(
        f"/api/attendance/alerts/{rec_id}/dispatch",
        json={"channel": "sms", "custom_note": "Please call back institute immediately"},
        headers=h_admin,
    )
    assert disp_res.status_code == 200
    disp_data = disp_res.json()
    assert disp_data["alert_channel"] == "sms"
    assert disp_data["alert_sent_at"] is not None

    # 6. Bulk broadcast remaining alerts via WhatsApp
    bcast_res = client.post(
        "/api/attendance/alerts/broadcast",
        json={"batch_id": b_id, "on_date": yesterday, "channel": "whatsapp", "force_all": False},
        headers=h_admin,
    )
    assert bcast_res.status_code == 200
    bcast_data = bcast_res.json()
    assert bcast_data["dispatched_count"] >= 1  # s2 late alert dispatched
    assert all(a["alert_sent_at"] is not None for a in bcast_data["alerts"])


def test_attendance_defaulters_cbse_threshold_and_risk(client, auth):
    h_admin = auth(CLT_ADMIN)
    h_student = auth(CLT_S01)

    # 1. Student unauthorized to access defaulters endpoint
    unauth_res = client.get("/api/attendance/defaulters", headers=h_student)
    assert unauth_res.status_code == 403

    # 2. Admin retrieves defaulters list
    defaulters = client.get("/api/attendance/defaulters", headers=h_admin).json()
    assert isinstance(defaulters, list)
    assert len(defaulters) > 0

    first = defaulters[0]
    assert first["student_id"]
    assert first["student_name"]
    assert "total_classes" in first
    assert "attendance_pct" in first
    assert "risk_level" in first
    assert "whatsapp_message" in first
    assert "CBSE ATTENDANCE DEFAULTER" in first["whatsapp_message"]
    assert "sms_message" in first

    # 3. Defaulter summary endpoint
    summary = client.get("/api/attendance/defaulters/summary", headers=h_admin).json()
    assert summary["total_students"] > 0
    assert summary["cbse_threshold_pct"] == 75.0
    assert "critical_risk_count" in summary
    assert "warning_risk_count" in summary

    # 4. Trigger official Defaulter Escalation Letter to parent
    target_student_id = first["student_id"]
    notify_res = client.post(
        f"/api/attendance/defaulters/{target_student_id}/notify",
        json={"channel": "whatsapp", "custom_note": "Meeting scheduled with Vice Principal on Monday"},
        headers=h_admin,
    )
    assert notify_res.status_code == 200
    notified = notify_res.json()
    assert notified["student_id"] == target_student_id
    assert notified["last_notification_sent_at"] is not None

    # 5. Check audit trail history
    history = client.get(f"/api/attendance/notifications/history?student_id={target_student_id}", headers=h_admin).json()
    assert len(history) >= 1
    recent = history[0]
    assert recent["student_id"] == target_student_id
    assert recent["notification_type"] in ("chronic_defaulter", "daily_absence", "daily_late")
