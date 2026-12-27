from datetime import date
from app.seed import SUPER_EMAIL

CLT_ADMIN = "clt.admin@studycircle.in"
CLT_F1 = "clt.f1@studycircle.in"
CLT_S01, CLT_S02 = "clt.s01@studycircle.in", "clt.s02@studycircle.in"


def test_student_performance_trends(client, auth):
    h_admin = auth(CLT_ADMIN)
    h_student = auth(CLT_S01)

    # 1. Get student profile ID
    me = client.get("/api/students/me", headers=h_student).json()
    sid = me["id"]

    # 2. Fetch trends
    res = client.get(f"/api/reports/students/{sid}/trends", headers=h_admin)
    assert res.status_code == 200
    data = res.json()

    assert data["student_id"] == sid
    assert data["student_name"] == me["full_name"]
    assert "trajectory_points" in data
    assert "subject_mastery" in data
    assert "predictive_board" in data
    assert "quartile_standing" in data

    # 3. Verify predictive board model fields
    pb = data["predictive_board"]
    assert 0 <= pb["projected_percentage"] <= 100
    assert pb["range_min"] <= pb["projected_percentage"] <= pb["range_max"]
    assert pb["projected_grade"] in ["A1", "A2", "B1", "B2", "C1", "C2", "D", "E"]
    assert pb["confidence_level"] in ["High Confidence", "Moderate Confidence", "Developing Data"]
    assert 0 <= pb["consistency_score"] <= 100

    # 4. Verify quartile standing
    qs = data["quartile_standing"]
    assert qs["cohort_rank"] >= 1
    assert qs["cohort_total"] >= 1
    assert 0 <= qs["percentile_rank"] <= 100
    assert "Quartile" in qs["quartile"]


def test_student_me_trends(client, auth):
    h_student = auth(CLT_S01)

    res = client.get("/api/reports/students/me/trends", headers=h_student)
    assert res.status_code == 200
    data = res.json()
    assert data["student_name"]
    assert "predictive_board" in data
    assert "trajectory_points" in data


def test_students_compare(client, auth):
    h_admin = auth(CLT_ADMIN)

    # Fetch two students from Citylight
    st_res = client.get("/api/students", headers=h_admin).json()
    assert len(st_res) >= 2
    s1, s2 = st_res[0], st_res[1]

    res = client.get(
        f"/api/reports/students/compare?student_id_1={s1['id']}&student_id_2={s2['id']}",
        headers=h_admin,
    )
    assert res.status_code == 200
    data = res.json()

    assert data["student_a"]["student_id"] == s1["id"]
    assert data["student_b"]["student_id"] == s2["id"]
    assert "common_subjects" in data
    assert "cohort_averages" in data
    assert "projected_board_pct" in data["student_a"]
    assert "projected_board_pct" in data["student_b"]
