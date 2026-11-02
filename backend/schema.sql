-- Study Circle v1.0 PostgreSQL schema
-- PostgreSQL 15+
-- Apply to a NEW database using a migration tool (Alembic recommended).
-- RLS context: backend must SET LOCAL app.allowed_branch_ids = 'uuid,uuid'
-- inside every request transaction after authenticating and authorizing the user.
-- Never accept allowed branch IDs from an untrusted client.

BEGIN;

CREATE EXTENSION IF NOT EXISTS pgcrypto;

CREATE TYPE record_status AS ENUM ('active','inactive','archived');
CREATE TYPE enrollment_status AS ENUM ('active','completed','withdrawn','transferred');
CREATE TYPE attendance_status AS ENUM ('present','absent','late','leave','half_day');
CREATE TYPE payment_status AS ENUM ('created','pending','paid','failed','partially_refunded','refunded');
CREATE TYPE payment_method AS ENUM ('cash','upi','card','netbanking','cheque','bank_transfer','other');
CREATE TYPE notification_status AS ENUM ('queued','sent','delivered','read','failed');
CREATE TYPE notification_channel AS ENUM ('whatsapp','email','sms','push','in_app');
CREATE TYPE biometric_event_status AS ENUM ('received','processed','ignored','failed');

CREATE TABLE institutes (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    name VARCHAR(180) NOT NULL,
    legal_name VARCHAR(220),
    email VARCHAR(255),
    phone VARCHAR(30),
    logo_url TEXT,
    timezone VARCHAR(80) NOT NULL DEFAULT 'Asia/Kolkata',
    currency CHAR(3) NOT NULL DEFAULT 'INR',
    status record_status NOT NULL DEFAULT 'active',
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE branches (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    institute_id UUID NOT NULL REFERENCES institutes(id),
    code VARCHAR(30) NOT NULL,
    name VARCHAR(180) NOT NULL,
    email VARCHAR(255),
    phone VARCHAR(30),
    address_line1 TEXT,
    address_line2 TEXT,
    city VARCHAR(100),
    state VARCHAR(100),
    postal_code VARCHAR(15),
    timezone VARCHAR(80) NOT NULL DEFAULT 'Asia/Kolkata',
    status record_status NOT NULL DEFAULT 'active',
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    UNIQUE (institute_id, code),
    UNIQUE (id, institute_id)
);

CREATE TABLE users (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    full_name VARCHAR(180) NOT NULL,
    email VARCHAR(255),
    phone VARCHAR(30),
    password_hash TEXT,
    status record_status NOT NULL DEFAULT 'active',
    email_verified_at TIMESTAMPTZ,
    phone_verified_at TIMESTAMPTZ,
    last_login_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    CHECK (email IS NOT NULL OR phone IS NOT NULL)
);
CREATE UNIQUE INDEX uq_users_email_lower ON users (lower(email)) WHERE email IS NOT NULL;
CREATE UNIQUE INDEX uq_users_phone ON users(phone) WHERE phone IS NOT NULL;

CREATE TABLE roles (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    code VARCHAR(50) NOT NULL UNIQUE,
    name VARCHAR(100) NOT NULL,
    description TEXT
);

CREATE TABLE permissions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    code VARCHAR(100) NOT NULL UNIQUE,
    description TEXT
);

CREATE TABLE role_permissions (
    role_id UUID NOT NULL REFERENCES roles(id) ON DELETE CASCADE,
    permission_id UUID NOT NULL REFERENCES permissions(id) ON DELETE CASCADE,
    PRIMARY KEY (role_id, permission_id)
);

-- Institute-level assignments have branch_id NULL; branch roles specify a branch.
CREATE TABLE user_role_assignments (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES users(id),
    institute_id UUID NOT NULL REFERENCES institutes(id),
    branch_id UUID,
    role_id UUID NOT NULL REFERENCES roles(id),
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    FOREIGN KEY (branch_id, institute_id) REFERENCES branches(id, institute_id),
    UNIQUE NULLS NOT DISTINCT (user_id, institute_id, branch_id, role_id)
);

CREATE TABLE refresh_tokens (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    token_hash TEXT NOT NULL UNIQUE,
    expires_at TIMESTAMPTZ NOT NULL,
    revoked_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE academic_sessions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    branch_id UUID NOT NULL REFERENCES branches(id),
    name VARCHAR(80) NOT NULL,
    start_date DATE NOT NULL,
    end_date DATE NOT NULL,
    is_current BOOLEAN NOT NULL DEFAULT false,
    status record_status NOT NULL DEFAULT 'active',
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    CHECK (end_date >= start_date),
    UNIQUE (id, branch_id),
    UNIQUE (branch_id, name)
);
CREATE UNIQUE INDEX uq_one_current_session_per_branch
ON academic_sessions(branch_id) WHERE is_current AND status = 'active';

CREATE TABLE classes (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    institute_id UUID NOT NULL REFERENCES institutes(id),
    name VARCHAR(40) NOT NULL,
    sort_order SMALLINT NOT NULL,
    UNIQUE (institute_id, name),
    UNIQUE (id, institute_id)
);

CREATE TABLE streams (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    institute_id UUID NOT NULL REFERENCES institutes(id),
    name VARCHAR(80) NOT NULL,
    UNIQUE (institute_id, name),
    UNIQUE (id, institute_id)
);

CREATE TABLE subjects (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    institute_id UUID NOT NULL REFERENCES institutes(id),
    name VARCHAR(100) NOT NULL,
    subject_code VARCHAR(30),
    status record_status NOT NULL DEFAULT 'active',
    UNIQUE (institute_id, name),
    UNIQUE (id, institute_id)
);

CREATE TABLE class_subjects (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    institute_id UUID NOT NULL REFERENCES institutes(id),
    class_id UUID NOT NULL,
    stream_id UUID,
    subject_id UUID NOT NULL,
    is_compulsory BOOLEAN NOT NULL DEFAULT true,
    FOREIGN KEY (class_id, institute_id) REFERENCES classes(id, institute_id),
    FOREIGN KEY (stream_id, institute_id) REFERENCES streams(id, institute_id),
    FOREIGN KEY (subject_id, institute_id) REFERENCES subjects(id, institute_id),
    UNIQUE NULLS NOT DISTINCT (class_id, stream_id, subject_id)
);

CREATE TABLE classrooms (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    branch_id UUID NOT NULL REFERENCES branches(id),
    room_name VARCHAR(80) NOT NULL,
    capacity INTEGER CHECK (capacity IS NULL OR capacity > 0),
    status record_status NOT NULL DEFAULT 'active',
    UNIQUE (id, branch_id),
    UNIQUE (branch_id, room_name)
);

CREATE TABLE students (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    institute_id UUID NOT NULL REFERENCES institutes(id),
    user_id UUID UNIQUE REFERENCES users(id),
    student_number VARCHAR(50) NOT NULL,
    full_name VARCHAR(180) NOT NULL,
    date_of_birth DATE,
    gender VARCHAR(30),
    email VARCHAR(255),
    phone VARCHAR(30),
    address TEXT,
    emergency_contact_name VARCHAR(180),
    emergency_contact_phone VARCHAR(30),
    status record_status NOT NULL DEFAULT 'active',
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    UNIQUE (institute_id, student_number),
    UNIQUE (id, institute_id)
);

CREATE TABLE guardians (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    student_id UUID NOT NULL REFERENCES students(id) ON DELETE CASCADE,
    full_name VARCHAR(180) NOT NULL,
    relationship VARCHAR(50),
    phone VARCHAR(30) NOT NULL,
    email VARCHAR(255),
    is_primary BOOLEAN NOT NULL DEFAULT false,
    receives_notifications BOOLEAN NOT NULL DEFAULT true
);
CREATE UNIQUE INDEX uq_one_primary_guardian
ON guardians(student_id) WHERE is_primary;

CREATE TABLE student_documents (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    student_id UUID NOT NULL REFERENCES students(id) ON DELETE CASCADE,
    document_type VARCHAR(80) NOT NULL,
    storage_key TEXT NOT NULL,
    original_filename TEXT,
    uploaded_by UUID REFERENCES users(id),
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE student_enrollments (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    institute_id UUID NOT NULL REFERENCES institutes(id),
    student_id UUID NOT NULL,
    branch_id UUID NOT NULL REFERENCES branches(id),
    session_id UUID NOT NULL,
    class_id UUID NOT NULL,
    stream_id UUID,
    admission_date DATE NOT NULL DEFAULT CURRENT_DATE,
    status enrollment_status NOT NULL DEFAULT 'active',
    roll_number VARCHAR(40),
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    FOREIGN KEY (student_id, institute_id) REFERENCES students(id, institute_id),
    FOREIGN KEY (session_id, branch_id) REFERENCES academic_sessions(id, branch_id),
    FOREIGN KEY (class_id, institute_id) REFERENCES classes(id, institute_id),
    FOREIGN KEY (stream_id, institute_id) REFERENCES streams(id, institute_id),
    UNIQUE (id, branch_id),
    UNIQUE (id, institute_id, branch_id)
);
CREATE UNIQUE INDEX uq_active_student_enrollment
ON student_enrollments(student_id, session_id)
WHERE status = 'active';

CREATE TABLE student_transfers (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    student_id UUID NOT NULL REFERENCES students(id),
    from_branch_id UUID NOT NULL REFERENCES branches(id),
    to_branch_id UUID NOT NULL REFERENCES branches(id),
    transfer_date DATE NOT NULL,
    reason TEXT,
    approved_by UUID REFERENCES users(id),
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    CHECK (from_branch_id <> to_branch_id)
);

CREATE TABLE faculty_profiles (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    institute_id UUID NOT NULL REFERENCES institutes(id),
    user_id UUID NOT NULL UNIQUE REFERENCES users(id),
    employee_code VARCHAR(50) NOT NULL,
    qualification TEXT,
    date_of_joining DATE,
    employment_status record_status NOT NULL DEFAULT 'active',
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    UNIQUE (institute_id, employee_code),
    UNIQUE (id, institute_id)
);

CREATE TABLE faculty_branch_assignments (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    faculty_id UUID NOT NULL,
    institute_id UUID NOT NULL,
    branch_id UUID NOT NULL REFERENCES branches(id),
    start_date DATE NOT NULL,
    end_date DATE,
    status record_status NOT NULL DEFAULT 'active',
    FOREIGN KEY (faculty_id, institute_id) REFERENCES faculty_profiles(id, institute_id),
    CHECK (end_date IS NULL OR end_date >= start_date),
    UNIQUE (id, branch_id)
);

CREATE TABLE faculty_subjects (
    faculty_id UUID NOT NULL REFERENCES faculty_profiles(id) ON DELETE CASCADE,
    subject_id UUID NOT NULL REFERENCES subjects(id),
    PRIMARY KEY (faculty_id, subject_id)
);

CREATE TABLE batches (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    branch_id UUID NOT NULL REFERENCES branches(id),
    session_id UUID NOT NULL,
    class_id UUID NOT NULL REFERENCES classes(id),
    stream_id UUID REFERENCES streams(id),
    name VARCHAR(100) NOT NULL,
    capacity INTEGER CHECK (capacity IS NULL OR capacity > 0),
    status record_status NOT NULL DEFAULT 'active',
    FOREIGN KEY (session_id, branch_id) REFERENCES academic_sessions(id, branch_id),
    UNIQUE (id, branch_id),
    UNIQUE (branch_id, session_id, name)
);

CREATE TABLE batch_students (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    branch_id UUID NOT NULL,
    batch_id UUID NOT NULL,
    enrollment_id UUID NOT NULL,
    joined_at DATE NOT NULL DEFAULT CURRENT_DATE,
    left_at DATE,
    FOREIGN KEY (batch_id, branch_id) REFERENCES batches(id, branch_id),
    FOREIGN KEY (enrollment_id, branch_id) REFERENCES student_enrollments(id, branch_id),
    CHECK (left_at IS NULL OR left_at >= joined_at),
    UNIQUE (batch_id, enrollment_id)
);
CREATE UNIQUE INDEX uq_active_batch_membership
ON batch_students(enrollment_id) WHERE left_at IS NULL;

CREATE TABLE faculty_assignments (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    branch_id UUID NOT NULL,
    batch_id UUID NOT NULL,
    faculty_branch_assignment_id UUID NOT NULL,
    subject_id UUID NOT NULL REFERENCES subjects(id),
    start_date DATE NOT NULL,
    end_date DATE,
    FOREIGN KEY (batch_id, branch_id) REFERENCES batches(id, branch_id),
    FOREIGN KEY (faculty_branch_assignment_id, branch_id)
        REFERENCES faculty_branch_assignments(id, branch_id),
    CHECK (end_date IS NULL OR end_date >= start_date),
    UNIQUE (id, branch_id)
);

CREATE TABLE time_slots (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    branch_id UUID NOT NULL REFERENCES branches(id),
    label VARCHAR(60),
    start_time TIME NOT NULL,
    end_time TIME NOT NULL,
    CHECK (end_time > start_time),
    UNIQUE (id, branch_id)
);

CREATE TABLE timetables (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    branch_id UUID NOT NULL REFERENCES branches(id),
    batch_id UUID NOT NULL,
    session_id UUID NOT NULL,
    name VARCHAR(100) NOT NULL,
    status record_status NOT NULL DEFAULT 'active',
    FOREIGN KEY (batch_id, branch_id) REFERENCES batches(id, branch_id),
    FOREIGN KEY (session_id, branch_id) REFERENCES academic_sessions(id, branch_id),
    UNIQUE (id, branch_id)
);

CREATE TABLE timetable_entries (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    branch_id UUID NOT NULL,
    timetable_id UUID NOT NULL,
    faculty_assignment_id UUID NOT NULL,
    classroom_id UUID,
    time_slot_id UUID NOT NULL,
    day_of_week SMALLINT NOT NULL CHECK (day_of_week BETWEEN 1 AND 7),
    effective_from DATE,
    effective_until DATE,
    FOREIGN KEY (timetable_id, branch_id) REFERENCES timetables(id, branch_id),
    FOREIGN KEY (faculty_assignment_id, branch_id) REFERENCES faculty_assignments(id, branch_id),
    FOREIGN KEY (classroom_id, branch_id) REFERENCES classrooms(id, branch_id),
    FOREIGN KEY (time_slot_id, branch_id) REFERENCES time_slots(id, branch_id),
    CHECK (effective_until IS NULL OR effective_from IS NULL OR effective_until >= effective_from)
);

CREATE TABLE student_attendance (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    branch_id UUID NOT NULL,
    enrollment_id UUID NOT NULL,
    batch_id UUID NOT NULL,
    attendance_date DATE NOT NULL,
    status attendance_status NOT NULL,
    source VARCHAR(30) NOT NULL DEFAULT 'manual',
    marked_by UUID REFERENCES users(id),
    remarks TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    FOREIGN KEY (enrollment_id, branch_id) REFERENCES student_enrollments(id, branch_id),
    FOREIGN KEY (batch_id, branch_id) REFERENCES batches(id, branch_id),
    UNIQUE (enrollment_id, batch_id, attendance_date)
);

CREATE TABLE faculty_attendance (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    branch_id UUID NOT NULL,
    faculty_branch_assignment_id UUID NOT NULL,
    attendance_date DATE NOT NULL,
    check_in TIMESTAMPTZ,
    check_out TIMESTAMPTZ,
    status attendance_status NOT NULL,
    source VARCHAR(30) NOT NULL DEFAULT 'manual',
    marked_by UUID REFERENCES users(id),
    remarks TEXT,
    FOREIGN KEY (faculty_branch_assignment_id, branch_id)
        REFERENCES faculty_branch_assignments(id, branch_id),
    CHECK (check_out IS NULL OR check_in IS NULL OR check_out >= check_in),
    UNIQUE (faculty_branch_assignment_id, attendance_date)
);

CREATE TABLE attendance_devices (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    branch_id UUID NOT NULL REFERENCES branches(id),
    vendor VARCHAR(100) NOT NULL,
    device_code VARCHAR(100) NOT NULL,
    device_type VARCHAR(50),
    integration_mode VARCHAR(30) NOT NULL,
    credentials_secret_ref TEXT,
    status record_status NOT NULL DEFAULT 'active',
    last_sync_at TIMESTAMPTZ,
    UNIQUE (branch_id, device_code),
    UNIQUE (id, branch_id)
);

CREATE TABLE biometric_events (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    branch_id UUID NOT NULL,
    device_id UUID NOT NULL,
    external_event_id VARCHAR(180),
    device_user_code VARCHAR(100) NOT NULL,
    event_time TIMESTAMPTZ NOT NULL,
    event_type VARCHAR(40),
    payload JSONB,
    processing_status biometric_event_status NOT NULL DEFAULT 'received',
    processing_error TEXT,
    received_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    FOREIGN KEY (device_id, branch_id) REFERENCES attendance_devices(id, branch_id),
    UNIQUE (device_id, external_event_id)
);

CREATE TABLE fee_structures (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    branch_id UUID NOT NULL REFERENCES branches(id),
    session_id UUID NOT NULL,
    class_id UUID NOT NULL REFERENCES classes(id),
    stream_id UUID REFERENCES streams(id),
    name VARCHAR(120) NOT NULL,
    total_amount NUMERIC(12,2) NOT NULL CHECK (total_amount >= 0),
    status record_status NOT NULL DEFAULT 'active',
    FOREIGN KEY (session_id, branch_id) REFERENCES academic_sessions(id, branch_id),
    UNIQUE (id, branch_id)
);

CREATE TABLE fee_components (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    branch_id UUID NOT NULL,
    fee_structure_id UUID NOT NULL,
    component_name VARCHAR(100) NOT NULL,
    amount NUMERIC(12,2) NOT NULL CHECK (amount >= 0),
    FOREIGN KEY (fee_structure_id, branch_id) REFERENCES fee_structures(id, branch_id)
);

CREATE TABLE student_fee_accounts (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    branch_id UUID NOT NULL,
    enrollment_id UUID NOT NULL,
    fee_structure_id UUID NOT NULL,
    gross_amount NUMERIC(12,2) NOT NULL CHECK (gross_amount >= 0),
    discount_amount NUMERIC(12,2) NOT NULL DEFAULT 0 CHECK (discount_amount >= 0),
    status record_status NOT NULL DEFAULT 'active',
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    FOREIGN KEY (enrollment_id, branch_id) REFERENCES student_enrollments(id, branch_id),
    FOREIGN KEY (fee_structure_id, branch_id) REFERENCES fee_structures(id, branch_id),
    CHECK (discount_amount <= gross_amount),
    UNIQUE (enrollment_id, fee_structure_id),
    UNIQUE (id, branch_id)
);

CREATE TABLE fee_installments (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    branch_id UUID NOT NULL,
    fee_account_id UUID NOT NULL,
    installment_number SMALLINT NOT NULL,
    due_date DATE NOT NULL,
    amount NUMERIC(12,2) NOT NULL CHECK (amount >= 0),
    FOREIGN KEY (fee_account_id, branch_id) REFERENCES student_fee_accounts(id, branch_id),
    UNIQUE (fee_account_id, installment_number),
    UNIQUE (id, branch_id)
);

CREATE TABLE payments (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    branch_id UUID NOT NULL,
    fee_account_id UUID NOT NULL,
    amount NUMERIC(12,2) NOT NULL CHECK (amount > 0),
    method payment_method NOT NULL,
    status payment_status NOT NULL DEFAULT 'created',
    paid_at TIMESTAMPTZ,
    received_by UUID REFERENCES users(id),
    notes TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    FOREIGN KEY (fee_account_id, branch_id) REFERENCES student_fee_accounts(id, branch_id),
    UNIQUE (id, branch_id)
);

CREATE TABLE payment_transactions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    branch_id UUID NOT NULL,
    payment_id UUID NOT NULL,
    gateway VARCHAR(40) NOT NULL,
    gateway_order_id VARCHAR(180),
    gateway_payment_id VARCHAR(180),
    gateway_signature_verified_at TIMESTAMPTZ,
    status payment_status NOT NULL DEFAULT 'created',
    raw_event JSONB,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    FOREIGN KEY (payment_id, branch_id) REFERENCES payments(id, branch_id),
    UNIQUE (gateway, gateway_order_id),
    UNIQUE (gateway, gateway_payment_id)
);

CREATE TABLE payment_allocations (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    branch_id UUID NOT NULL,
    payment_id UUID NOT NULL,
    installment_id UUID NOT NULL,
    amount NUMERIC(12,2) NOT NULL CHECK (amount > 0),
    FOREIGN KEY (payment_id, branch_id) REFERENCES payments(id, branch_id),
    FOREIGN KEY (installment_id, branch_id) REFERENCES fee_installments(id, branch_id),
    UNIQUE (payment_id, installment_id)
);

CREATE TABLE fee_receipts (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    branch_id UUID NOT NULL,
    payment_id UUID NOT NULL,
    receipt_number VARCHAR(80) NOT NULL,
    issued_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    storage_key TEXT,
    FOREIGN KEY (payment_id, branch_id) REFERENCES payments(id, branch_id),
    UNIQUE (branch_id, receipt_number),
    UNIQUE (payment_id)
);

CREATE TABLE fee_adjustments (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    branch_id UUID NOT NULL,
    fee_account_id UUID NOT NULL,
    amount NUMERIC(12,2) NOT NULL,
    reason TEXT NOT NULL,
    approved_by UUID NOT NULL REFERENCES users(id),
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    FOREIGN KEY (fee_account_id, branch_id) REFERENCES student_fee_accounts(id, branch_id)
);

CREATE TABLE examinations (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    branch_id UUID NOT NULL REFERENCES branches(id),
    batch_id UUID NOT NULL,
    name VARCHAR(120) NOT NULL,
    exam_date DATE,
    maximum_marks NUMERIC(8,2),
    status record_status NOT NULL DEFAULT 'active',
    FOREIGN KEY (batch_id, branch_id) REFERENCES batches(id, branch_id),
    UNIQUE (id, branch_id)
);

CREATE TABLE exam_subjects (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    branch_id UUID NOT NULL,
    examination_id UUID NOT NULL,
    subject_id UUID NOT NULL REFERENCES subjects(id),
    maximum_marks NUMERIC(8,2) NOT NULL CHECK (maximum_marks > 0),
    FOREIGN KEY (examination_id, branch_id) REFERENCES examinations(id, branch_id),
    UNIQUE (id, branch_id),
    UNIQUE (examination_id, subject_id)
);

CREATE TABLE student_marks (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    branch_id UUID NOT NULL,
    exam_subject_id UUID NOT NULL,
    enrollment_id UUID NOT NULL,
    marks_obtained NUMERIC(8,2),
    remarks TEXT,
    entered_by UUID REFERENCES users(id),
    entered_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    FOREIGN KEY (exam_subject_id, branch_id) REFERENCES exam_subjects(id, branch_id),
    FOREIGN KEY (enrollment_id, branch_id) REFERENCES student_enrollments(id, branch_id),
    CHECK (marks_obtained IS NULL OR marks_obtained >= 0),
    UNIQUE (exam_subject_id, enrollment_id)
);

CREATE TABLE expenses (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    branch_id UUID NOT NULL REFERENCES branches(id),
    category VARCHAR(100) NOT NULL,
    description TEXT,
    amount NUMERIC(12,2) NOT NULL CHECK (amount > 0),
    expense_date DATE NOT NULL,
    receipt_storage_key TEXT,
    created_by UUID REFERENCES users(id),
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE faculty_salary_records (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    branch_id UUID NOT NULL REFERENCES branches(id),
    faculty_branch_assignment_id UUID NOT NULL,
    salary_month DATE NOT NULL,
    gross_amount NUMERIC(12,2) NOT NULL CHECK (gross_amount >= 0),
    deductions NUMERIC(12,2) NOT NULL DEFAULT 0 CHECK (deductions >= 0),
    net_amount NUMERIC(12,2) NOT NULL CHECK (net_amount >= 0),
    status VARCHAR(30) NOT NULL DEFAULT 'pending',
    paid_at TIMESTAMPTZ,
    FOREIGN KEY (faculty_branch_assignment_id, branch_id)
        REFERENCES faculty_branch_assignments(id, branch_id),
    UNIQUE (faculty_branch_assignment_id, salary_month)
);

CREATE TABLE notification_templates (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    institute_id UUID NOT NULL REFERENCES institutes(id),
    branch_id UUID REFERENCES branches(id),
    channel notification_channel NOT NULL,
    template_key VARCHAR(100) NOT NULL,
    provider_template_name VARCHAR(150),
    language_code VARCHAR(20) NOT NULL DEFAULT 'en',
    content TEXT NOT NULL,
    status record_status NOT NULL DEFAULT 'active'
);

CREATE TABLE notification_consents (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES users(id),
    channel notification_channel NOT NULL,
    purpose VARCHAR(100) NOT NULL,
    consent_status BOOLEAN NOT NULL,
    captured_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    source VARCHAR(80),
    UNIQUE (user_id, channel, purpose)
);

CREATE TABLE notifications (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    branch_id UUID REFERENCES branches(id),
    user_id UUID REFERENCES users(id),
    channel notification_channel NOT NULL,
    template_id UUID REFERENCES notification_templates(id),
    recipient VARCHAR(255) NOT NULL,
    payload JSONB NOT NULL DEFAULT '{}'::jsonb,
    status notification_status NOT NULL DEFAULT 'queued',
    provider_message_id VARCHAR(180),
    error_message TEXT,
    scheduled_at TIMESTAMPTZ,
    sent_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE audit_logs (
    id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    institute_id UUID REFERENCES institutes(id),
    branch_id UUID REFERENCES branches(id),
    actor_user_id UUID REFERENCES users(id),
    action VARCHAR(100) NOT NULL,
    entity_type VARCHAR(100) NOT NULL,
    entity_id TEXT,
    before_data JSONB,
    after_data JSONB,
    ip_address INET,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE webhook_events (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    provider VARCHAR(50) NOT NULL,
    provider_event_id VARCHAR(180) NOT NULL,
    event_type VARCHAR(120) NOT NULL,
    payload JSONB NOT NULL,
    signature_verified BOOLEAN NOT NULL DEFAULT false,
    processed_at TIMESTAMPTZ,
    processing_error TEXT,
    received_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    UNIQUE (provider, provider_event_id)
);

-- Helpful indexes
CREATE INDEX idx_enrollments_branch_session ON student_enrollments(branch_id, session_id, status);
CREATE INDEX idx_enrollments_student ON student_enrollments(student_id);
CREATE INDEX idx_batch_students_batch ON batch_students(batch_id);
CREATE INDEX idx_student_attendance_branch_date ON student_attendance(branch_id, attendance_date);
CREATE INDEX idx_faculty_attendance_branch_date ON faculty_attendance(branch_id, attendance_date);
CREATE INDEX idx_biometric_events_unprocessed ON biometric_events(branch_id, received_at) WHERE processing_status = 'received';
CREATE INDEX idx_fee_installments_due ON fee_installments(due_date);
CREATE INDEX idx_payments_branch_status ON payments(branch_id, status, created_at);
CREATE INDEX idx_notifications_queue ON notifications(status, scheduled_at) WHERE status = 'queued';
CREATE INDEX idx_audit_logs_branch_created ON audit_logs(branch_id, created_at DESC);

-- Branch isolation helper. Backend sets this transaction-locally after authorization.
CREATE FUNCTION app_allowed_branch_ids()
RETURNS UUID[]
LANGUAGE SQL STABLE
AS $$
    SELECT COALESCE(
        string_to_array(NULLIF(current_setting('app.allowed_branch_ids', true), ''), ',')::UUID[],
        ARRAY[]::UUID[]
    );
$$;

-- Enable RLS for branch-owned tables.
DO $$
DECLARE t TEXT;
BEGIN
    FOREACH t IN ARRAY ARRAY[
        'academic_sessions','classrooms','student_enrollments','faculty_branch_assignments',
        'batches','batch_students','faculty_assignments','time_slots','timetables',
        'timetable_entries','student_attendance','faculty_attendance','attendance_devices',
        'biometric_events','fee_structures','fee_components','student_fee_accounts',
        'fee_installments','payments','payment_transactions','payment_allocations',
        'fee_receipts','fee_adjustments','examinations','exam_subjects','student_marks',
        'expenses','faculty_salary_records'
    ]
    LOOP
        EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY', t);
        EXECUTE format(
            'CREATE POLICY branch_isolation ON %I USING (branch_id = ANY(app_allowed_branch_ids())) WITH CHECK (branch_id = ANY(app_allowed_branch_ids()))',
            t
        );
    END LOOP;
END $$;

-- RLS for branches themselves.
ALTER TABLE branches ENABLE ROW LEVEL SECURITY;
CREATE POLICY branch_visibility ON branches
USING (id = ANY(app_allowed_branch_ids()))
WITH CHECK (id = ANY(app_allowed_branch_ids()));

-- Institute context is set by the backend after authenticating the user.
-- Example: SET LOCAL app.allowed_institute_ids = 'uuid,uuid';
CREATE FUNCTION app_allowed_institute_ids()
RETURNS UUID[]
LANGUAGE SQL STABLE
AS $$
    SELECT COALESCE(
        string_to_array(NULLIF(current_setting('app.allowed_institute_ids', true), ''), ',')::UUID[],
        ARRAY[]::UUID[]
    );
$$;

-- Protect institute-owned master and identity records as an additional layer.
ALTER TABLE institutes ENABLE ROW LEVEL SECURITY;
CREATE POLICY institute_visibility ON institutes
USING (id = ANY(app_allowed_institute_ids()))
WITH CHECK (id = ANY(app_allowed_institute_ids()));

ALTER TABLE classes ENABLE ROW LEVEL SECURITY;
CREATE POLICY class_institute_isolation ON classes
USING (institute_id = ANY(app_allowed_institute_ids()))
WITH CHECK (institute_id = ANY(app_allowed_institute_ids()));

ALTER TABLE streams ENABLE ROW LEVEL SECURITY;
CREATE POLICY stream_institute_isolation ON streams
USING (institute_id = ANY(app_allowed_institute_ids()))
WITH CHECK (institute_id = ANY(app_allowed_institute_ids()));

ALTER TABLE subjects ENABLE ROW LEVEL SECURITY;
CREATE POLICY subject_institute_isolation ON subjects
USING (institute_id = ANY(app_allowed_institute_ids()))
WITH CHECK (institute_id = ANY(app_allowed_institute_ids()));

ALTER TABLE students ENABLE ROW LEVEL SECURITY;
CREATE POLICY student_institute_isolation ON students
USING (institute_id = ANY(app_allowed_institute_ids()))
WITH CHECK (institute_id = ANY(app_allowed_institute_ids()));

ALTER TABLE faculty_profiles ENABLE ROW LEVEL SECURITY;
CREATE POLICY faculty_institute_isolation ON faculty_profiles
USING (institute_id = ANY(app_allowed_institute_ids()))
WITH CHECK (institute_id = ANY(app_allowed_institute_ids()));

ALTER TABLE guardians ENABLE ROW LEVEL SECURITY;
CREATE POLICY guardian_student_institute_isolation ON guardians
USING (EXISTS (
    SELECT 1 FROM students s
    WHERE s.id = guardians.student_id
      AND s.institute_id = ANY(app_allowed_institute_ids())
))
WITH CHECK (EXISTS (
    SELECT 1 FROM students s
    WHERE s.id = guardians.student_id
      AND s.institute_id = ANY(app_allowed_institute_ids())
));

ALTER TABLE student_documents ENABLE ROW LEVEL SECURITY;
CREATE POLICY student_document_institute_isolation ON student_documents
USING (EXISTS (
    SELECT 1 FROM students s
    WHERE s.id = student_documents.student_id
      AND s.institute_id = ANY(app_allowed_institute_ids())
))
WITH CHECK (EXISTS (
    SELECT 1 FROM students s
    WHERE s.id = student_documents.student_id
      AND s.institute_id = ANY(app_allowed_institute_ids())
));

-- Users, role assignments, refresh tokens, notification records and audit logs
-- must additionally be filtered by the authenticated actor and explicit
-- permissions in the service layer. Do not expose unrestricted ORM queries.
-- Run the application with a non-owner DB role that does not have BYPASSRLS.
-- Never use migration/table-owner credentials for API traffic.
-- Backend must SET LOCAL both app.allowed_branch_ids and app.allowed_institute_ids
-- in every request transaction after resolving access from trusted server-side data.

COMMIT;
