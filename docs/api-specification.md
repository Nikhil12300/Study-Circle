# Study Circle API Specification — v1

Base URL: `/api/v1`
Format: JSON over HTTPS. Authentication: short-lived access JWT + rotating refresh token.
All authenticated branch endpoints require an authorized `X-Branch-ID` header. The backend must verify the user's membership before setting transaction-local PostgreSQL RLS context. Never trust client-supplied branch IDs.

## Conventions

- UUID identifiers.
- Dates: `YYYY-MM-DD`; timestamps: ISO-8601 UTC.
- Pagination: `?page=1&page_size=25`; maximum page size 100.
- Errors: `{"error":{"code":"...","message":"...","details":{}}}`.
- Mutations should accept an `Idempotency-Key` where duplicate submission could cause harm.
- Use soft deactivation for operational records; financial records are corrected through adjustments/reversals, not deletion.

## Authentication and identity

| Method | Endpoint | Purpose |
|---|---|---|
| POST | `/auth/login` | Email/phone + password login |
| POST | `/auth/refresh` | Rotate refresh token |
| POST | `/auth/logout` | Revoke refresh token |
| POST | `/auth/forgot-password` | Start password reset |
| POST | `/auth/reset-password` | Complete password reset |
| GET | `/auth/me` | Current user, roles and branch access |
| GET | `/auth/branches` | Branches accessible to current user |

## Institute and branches

| Method | Endpoint | Purpose |
|---|---|---|
| GET/POST | `/institutes` | List/create institute (platform-authorized) |
| GET/PATCH | `/institutes/{institute_id}` | Read/update institute |
| GET/POST | `/branches` | List/create branches |
| GET/PATCH | `/branches/{branch_id}` | Read/update branch |
| GET/POST | `/branches/{branch_id}/sessions` | Academic sessions |
| PATCH | `/sessions/{session_id}` | Update session/current status |
| GET/POST | `/branches/{branch_id}/classrooms` | Classroom management |

## Users, roles and access

| Method | Endpoint | Purpose |
|---|---|---|
| GET/POST | `/users` | List/create user accounts |
| GET/PATCH | `/users/{user_id}` | Read/update user |
| GET/POST | `/roles` | Role management |
| PUT | `/users/{user_id}/role-assignments` | Assign institute/branch roles |
| GET | `/permissions` | List permission catalogue |

## Students and admissions

| Method | Endpoint | Purpose |
|---|---|---|
| GET/POST | `/students` | Search/create student identity |
| GET | `/students/{student_id}` | Student profile |
| PATCH | `/students/{student_id}` | Update profile |
| GET/POST | `/students/{student_id}/guardians` | Guardian management |
| GET/POST | `/students/{student_id}/documents` | Document metadata/upload flow |
| GET/POST | `/enrollments` | Admit student into branch/session/class |
| GET | `/enrollments/{enrollment_id}` | Enrollment details |
| PATCH | `/enrollments/{enrollment_id}` | Update enrollment status/details |
| POST | `/enrollments/{enrollment_id}/transfer` | Controlled branch transfer |

## Faculty

| Method | Endpoint | Purpose |
|---|---|---|
| GET/POST | `/faculty` | List/create faculty profile |
| GET/PATCH | `/faculty/{faculty_id}` | Faculty profile |
| POST | `/faculty/{faculty_id}/branch-assignments` | Assign faculty to branch |
| GET | `/faculty/{faculty_id}/assignments` | Branch/batch/subject assignments |
| POST | `/faculty-assignments` | Create teaching assignment |
| GET | `/faculty/me/timetable` | Faculty's own timetable |

## Academics and batches

| Method | Endpoint | Purpose |
|---|---|---|
| GET/POST | `/classes` | Classes |
| GET/POST | `/streams` | Streams |
| GET/POST | `/subjects` | Subjects |
| GET/POST | `/class-subjects` | Configure subjects by class/stream |
| GET/POST | `/batches` | Create/list batches |
| GET/PATCH | `/batches/{batch_id}` | Batch details |
| POST | `/batches/{batch_id}/students` | Add student enrollment |
| DELETE | `/batches/{batch_id}/students/{membership_id}` | End membership (not delete history) |
| GET | `/batches/{batch_id}/students` | Batch roster |

## Timetable

| Method | Endpoint | Purpose |
|---|---|---|
| GET/POST | `/timetables` | Create/list timetables |
| GET/PATCH | `/timetables/{timetable_id}` | Read/update timetable |
| POST | `/timetables/{timetable_id}/entries` | Add timetable entry |
| PATCH | `/timetable-entries/{entry_id}` | Update entry |
| DELETE | `/timetable-entries/{entry_id}` | Remove scheduled entry |
| GET | `/batches/{batch_id}/timetable` | Batch timetable |

## Attendance

| Method | Endpoint | Purpose |
|---|---|---|
| POST | `/attendance/students/bulk` | Mark batch attendance |
| GET | `/attendance/students` | Filter by batch/date/student |
| PATCH | `/attendance/students/{record_id}` | Correct attendance with reason |
| POST | `/attendance/faculty/check-in` | Faculty check-in |
| POST | `/attendance/faculty/check-out` | Faculty check-out |
| GET | `/attendance/faculty` | Faculty attendance report |
| POST | `/attendance/corrections/{record_id}/approve` | Approve correction |

## Biometric integration

| Method | Endpoint | Purpose |
|---|---|---|
| GET/POST | `/biometric/devices` | Register/list devices |
| PATCH | `/biometric/devices/{device_id}` | Update device configuration |
| POST | `/integrations/biometric/{vendor}/events` | Receive authenticated vendor event |
| GET | `/biometric/events` | Review event processing |
| POST | `/biometric/events/{event_id}/retry` | Retry failed processing |

Device credentials belong in a secrets manager, not in this database as plaintext. Vendor adapters normalize incoming events to a common internal event format.

## Fees and payments

| Method | Endpoint | Purpose |
|---|---|---|
| GET/POST | `/fee-structures` | Configure branch fee structures |
| POST | `/fee-accounts` | Generate student fee account |
| GET | `/fee-accounts/{account_id}` | Account, dues and installments |
| POST | `/fee-accounts/{account_id}/installments` | Create installments |
| GET | `/fees/due` | Outstanding fee report |
| POST | `/payments/cash` | Record verified offline payment |
| POST | `/payments/razorpay/order` | Create gateway order server-side |
| POST | `/payments/razorpay/verify` | Verify checkout result |
| POST | `/webhooks/razorpay` | Verify and process gateway webhook |
| GET | `/payments/{payment_id}` | Payment status/details |
| GET | `/payments/{payment_id}/receipt` | Generate/download receipt |
| POST | `/payments/{payment_id}/refund` | Authorized refund workflow |
| POST | `/fee-adjustments` | Record approved fee adjustment |

Payment webhook handling must be signature-verified, idempotent, and transaction-safe. The webhook is the authoritative asynchronous confirmation path; the browser success callback alone must never mark a fee as paid.

## Examinations and results

| Method | Endpoint | Purpose |
|---|---|---|
| GET/POST | `/examinations` | Create/list exams |
| GET/PATCH | `/examinations/{exam_id}` | Exam details |
| POST | `/examinations/{exam_id}/subjects` | Add exam subjects |
| POST | `/examinations/{exam_id}/marks/bulk` | Enter marks |
| GET | `/examinations/{exam_id}/results` | Branch/batch results |
| GET | `/students/me/results` | Student's own results |

## Notifications and reports

| Method | Endpoint | Purpose |
|---|---|---|
| GET/POST | `/notification-templates` | Manage templates |
| POST | `/notifications/test` | Admin test message |
| GET | `/notifications` | Delivery history |
| POST | `/webhooks/whatsapp` | WhatsApp delivery callbacks |
| GET | `/reports/dashboard` | Branch dashboard metrics |
| GET | `/reports/fees` | Fee collection and dues |
| GET | `/reports/attendance` | Attendance summaries |
| GET | `/reports/enrollment` | Admissions and enrollment |
| GET | `/reports/consolidated` | Owner-level multi-branch report |

## PWA support

| Method | Endpoint | Purpose |
|---|---|---|
| GET | `/health` | Liveness |
| GET | `/ready` | Database/dependency readiness |
| GET | `/me/notifications` | Current user's notifications |
| POST | `/me/push-subscriptions` | Register browser push subscription |
| DELETE | `/me/push-subscriptions/{id}` | Remove push subscription |

## Authorization policy

- Institute owner: all branches in their institute, subject to assigned permissions.
- Branch admin: assigned branch only.
- Faculty: assigned branch and assigned teaching batches; own profile elsewhere.
- Student: own profile, enrollment, attendance, fees and results only.
- Cross-branch transfers: explicit privileged workflow with audit trail.
- Consolidated reports: owner-level permission only.

## Initial implementation order

1. Auth, institutes, branches, sessions and RBAC.
2. Students, admissions, faculty, subjects and batches.
3. Attendance and timetable.
4. Fees and receipts.
5. Exams and results.
6. WhatsApp, payment gateway and biometric adapters.
7. Reports, PWA installation and push notifications.
