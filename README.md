# Study Circle

A multi-branch coaching institute management system. One central system; every branch has its own students, faculty, batches, attendance, fees and reports. Four roles share one API: central admin, branch admin, faculty and student. The web app is an installable PWA, so students and faculty get it on their phones without an app store.

## What is in this first release

| Area | What works |
|---|---|
| Central admin | Create and deactivate branches, create branch admins, switch between "All branches" and one branch, compare branches side by side |
| Branch admin | Students, faculty, batches, enrollment, invoices, payments, dashboard, reports, all locked to their own branch |
| Faculty | Sees only their own batches and students, takes roll call (present, absent, late, leave) from a phone |
| Student | Own attendance percentage and history, own fee invoices and payments |
| Fees | Single invoices, bulk billing for a batch (safe to re-run), partial payments, overdue detection, defaulters list |
| Reports | Dashboard, branch comparison, monthly collections chart, attendance by batch, overdue fees |
| PWA | Installable, app shell works offline, API data is never cached by the service worker |

## Run it locally

```bash
# 1. API (http://localhost:8000, docs at /docs)
cd backend
pip install -r requirements.txt
python -m app.seed --reset        # demo data: 3 branches, 36 students, attendance, fees
uvicorn app.main:app --reload

# 2. Web (http://localhost:5173)
cd frontend
npm install
npm run dev
```

Demo accounts (development only, shown as buttons on the login screen):

| Role | Email | Password |
|---|---|---|
| Central admin | admin@studycircle.in | Admin@123 |
| Branch admin | srt.admin@studycircle.in | Welcome@123 |
| Faculty | srt.f1@studycircle.in | Welcome@123 |
| Student | srt.s01@studycircle.in | Welcome@123 |

Other branches use `pry.` and `lko.` in place of `srt.`.

Tests: `cd backend && python -m pytest` (20 tests, including cross-branch access attempts).

## How branches are kept apart

- Every tenant table (`student_profiles`, `faculty_profiles`, `batches`, `enrollments`, `attendance_records`, `fee_invoices`, `fee_payments`) has a non-null `branch_id`.
- Only central admins have no branch. Everyone else's branch comes from their account, never from the request.
- Three helpers in `app/deps.py` decide everything: `read_branch` (what a list may show), `write_branch` (where a new record goes), `ensure_branch` (object check). Asking for another branch's record returns 404, so its existence is not revealed.
- Faculty are narrowed further to batches assigned to them. Students see only their own records.
- A student cannot be enrolled in a batch of another branch, even by a central admin.

## Deploy

```bash
cp .env.example .env              # set DB_PASSWORD and SECRET_KEY
docker compose up --build         # web on :8080, API and PostgreSQL behind it
docker compose run --rm api python -m app.create_superadmin you@example.com "Your Name"
```

Do not run `app.seed` in production; it creates demo accounts with known passwords. Put the web container behind HTTPS (the PWA will not install over plain HTTP, except on localhost).

## Known limits and next steps

- **Verified:** the API on SQLite (20 tests) and the web app in a real browser against it (faculty roll call, central admin, student view). **Not yet run:** PostgreSQL and the Docker setup. Run the tests against a Postgres `DATABASE_URL` before going live.
- Tables are created at startup. Before real data goes in, add Alembic migrations.
- Money is whole rupees (integers). No GST, discounts, receipts as PDF or online payment gateway yet.
- Not built yet: password reset by email or SMS, login rate limiting, audit log, timetable, exams and marks, parent accounts, SMS or WhatsApp reminders for absentees and overdue fees.
- Native Android and iOS apps: not built. The PWA covers the same student and faculty screens. If you later want store apps, React Native can reuse the same API unchanged.
- Fee status filters run in the application, which is fine for a few thousand invoices per branch; move them into SQL if a branch grows far beyond that.
