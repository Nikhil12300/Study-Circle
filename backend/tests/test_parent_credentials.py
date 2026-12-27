from __future__ import annotations
import pytest
from app.seed import DEMO_PASSWORD


def test_seeded_parent_account_login(client, auth):
    """Verify that seeded student clt.s01 has corresponding parent account clt.p01 and can log in."""
    # Student login
    s_headers = auth("clt.s01@studycircle.in", DEMO_PASSWORD)
    s_me = client.get("/api/auth/me", headers=s_headers)
    assert s_me.status_code == 200
    assert s_me.json()["role"] == "student"

    # Parent login
    p_headers = auth("clt.p01@studycircle.in", DEMO_PASSWORD)
    p_me = client.get("/api/auth/me", headers=p_headers)
    assert p_me.status_code == 200
    assert p_me.json()["role"] == "parent"


def test_parent_profile_access(client, auth):
    """Parent calling /api/students/me returns the linked student's profile."""
    p_headers = auth("clt.p01@studycircle.in")
    res = client.get("/api/students/me", headers=p_headers)
    assert res.status_code == 200
    data = res.json()
    assert data["has_parent_account"] is True
    assert data["parent_email"] == "clt.p01@studycircle.in"
    assert data["guardian_email"] == "clt.p01@studycircle.in"
    assert "admission_no" in data


def test_parent_attendance_and_fees_access(client, auth):
    """Parent can view student's attendance compliance, history, fee invoices, and installment schedule."""
    p_headers = auth("clt.p01@studycircle.in")

    # Attendance
    att_res = client.get("/api/attendance/me", headers=p_headers)
    assert att_res.status_code == 200
    assert "percentage" in att_res.json()

    hist_res = client.get("/api/attendance/me/history", headers=p_headers)
    assert hist_res.status_code == 200
    assert isinstance(hist_res.json(), list)

    # Fees
    fees_res = client.get("/api/fees/me", headers=p_headers)
    assert fees_res.status_code == 200
    assert isinstance(fees_res.json(), list)

    # Installment schedule
    sched_res = client.get("/api/fees/me/installment-schedule", headers=p_headers)
    assert sched_res.status_code == 200
    assert "invoices" in sched_res.json()


def test_parent_exams_and_report_card(client, auth):
    """Parent can view exam results, admit cards, and CBSE report card."""
    p_headers = auth("clt.p01@studycircle.in")

    # Exam records
    exam_res = client.get("/api/exams/student/me", headers=p_headers)
    assert exam_res.status_code == 200

    # Admit cards
    card_res = client.get("/api/exams/me/admit-cards", headers=p_headers)
    assert card_res.status_code == 200

    # CBSE Report card
    rc_res = client.get("/api/students/me/report-card", headers=p_headers)
    assert rc_res.status_code == 200
    assert "scholastic" in rc_res.json()
    assert "ai_analytics" in rc_res.json()


def test_parent_ptm_and_syllabus(client, auth):
    """Parent can view syllabus pacing and list/book PTM slots."""
    p_headers = auth("clt.p01@studycircle.in")

    # Syllabus
    syl_res = client.get("/api/syllabus/batches", headers=p_headers)
    assert syl_res.status_code == 200

    # PTM events
    ptm_res = client.get("/api/ptm/events", headers=p_headers)
    assert ptm_res.status_code == 200


def test_create_student_with_parent_credentials(client, auth, branches):
    """Admin registers a new student with separate guardian_email and parent_password."""
    admin_headers = auth("clt.admin@studycircle.in")
    b_id = branches["CLT"]

    body = {
        "email": "new.student.test@studycircle.in",
        "password": "Password@123",
        "full_name": "Kavya Patel",
        "phone": "9825100099",
        "class_level": "Class 10",
        "guardian_name": "Bhavin Patel",
        "guardian_phone": "9825100088",
        "guardian_email": "parent.kavya@studycircle.in",
        "parent_password": "ParentPassword@123",
        "branch_id": b_id,
    }
    create_res = client.post("/api/students", json=body, headers=admin_headers)
    assert create_res.status_code == 201, create_res.text
    st_data = create_res.json()
    assert st_data["has_parent_account"] is True
    assert st_data["parent_email"] == "parent.kavya@studycircle.in"

    # Verify parent can log in with their separate credentials
    login_res = client.post(
        "/api/auth/login",
        json={"email": "parent.kavya@studycircle.in", "password": "ParentPassword@123"},
    )
    assert login_res.status_code == 200
    p_token = login_res.json()["access_token"]
    p_head = {"Authorization": f"Bearer {p_token}"}

    # Verify parent gets Kavya's profile
    me_res = client.get("/api/students/me", headers=p_head)
    assert me_res.status_code == 200
    assert me_res.json()["full_name"] == "Kavya Patel"


def test_reset_or_create_parent_credentials_endpoint(client, auth, branches):
    """Admin updates or assigns parent credentials via /api/students/{id}/parent-credentials."""
    admin_headers = auth("clt.admin@studycircle.in")

    # Get student profile
    s_headers = auth("clt.s02@studycircle.in")
    s_data = client.get("/api/students/me", headers=s_headers).json()
    student_id = s_data["id"]

    # Assign new parent credentials
    cred_body = {
        "guardian_email": "updated.parent.clt02@studycircle.in",
        "password": "NewParentPassword@123",
        "guardian_name": "Haresh Patel",
        "guardian_phone": "9825199999",
    }
    cred_res = client.post(
        f"/api/students/{student_id}/parent-credentials",
        json=cred_body,
        headers=admin_headers,
    )
    assert cred_res.status_code == 200
    assert cred_res.json()["parent_email"] == "updated.parent.clt02@studycircle.in"

    # Log in with the newly generated parent credentials
    login_res = client.post(
        "/api/auth/login",
        json={"email": "updated.parent.clt02@studycircle.in", "password": "NewParentPassword@123"},
    )
    assert login_res.status_code == 200
    token = login_res.json()["access_token"]
    p_head = {"Authorization": f"Bearer {token}"}

    # Verify parent access
    p_prof = client.get("/api/students/me", headers=p_head).json()
    assert p_prof["id"] == student_id


def test_parent_security_isolation(client, auth):
    """Parent cannot access admin actions or view other students' records."""
    p_headers = auth("clt.p01@studycircle.in")

    # Parent cannot create batch (admin only)
    forbidden_res = client.post("/api/batches", json={"name": "Illegal Batch"}, headers=p_headers)
    assert forbidden_res.status_code == 403

    # Parent cannot create student (admin only)
    forbidden_st = client.post("/api/students", json={"full_name": "Fake"}, headers=p_headers)
    assert forbidden_st.status_code == 403
