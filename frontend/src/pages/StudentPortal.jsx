import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { api } from '../api.js'
import { useAuth } from '../auth.jsx'
import {
  Avatar,
  Badge,
  Empty,
  ErrorNote,
  Icon,
  Loading,
  PageHead,
  ProgressBar,
  StatCard,
  Strip,
  fmtDate,
  inr,
  pct,
  useAsync,
} from '../ui.jsx'
import { FeeReceiptModal } from '../components/FeeReceipt.jsx'
import { StudentReportCardModal } from '../components/StudentReportCardModal.jsx'
import { InstallPwaBanner } from '../components/InstallPwaBanner.jsx'
import { StudentPerformanceDashboard } from '../components/StudentPerformanceDashboard.jsx'
import PTMActionItemsTracker from '../components/PTMActionItemsTracker.jsx'
import { InstallmentRoadmapCard } from '../components/InstallmentRoadmapCard.jsx'
import { CBSEHallTicketPrintModal } from '../components/CBSEHallTicketPrintModal.jsx'

const ASGN_TYPE_LABELS = {
  dpp: 'DPP',
  ncert_exercise: 'NCERT Exercise',
  pyq_worksheet: 'PYQ Sheet',
  other: 'Homework',
}

function format12h(time24) {
  if (!time24) return ''
  const [hStr, mStr] = time24.split(':')
  let h = parseInt(hStr, 10)
  const ampm = h >= 12 ? 'PM' : 'AM'
  h = h % 12 || 12
  return `${h}:${mStr} ${ampm}`
}

function isSlotLiveNow(startTime, endTime) {
  if (!startTime || !endTime) return false
  const now = new Date()
  const curHours = String(now.getHours()).padStart(2, '0')
  const curMinutes = String(now.getMinutes()).padStart(2, '0')
  const curTime = `${curHours}:${curMinutes}`
  return curTime >= startTime && curTime <= endTime
}

function StudentAdmitCardsCard({ cards, onPrint }) {
  if (!cards || cards.length === 0) return null

  return (
    <div
      className="panel"
      style={{
        border: '2px solid #0f172a',
        background: 'linear-gradient(135deg, #ffffff 0%, #f8fafc 100%)',
        boxShadow: '0 2px 8px rgba(0, 0, 0, 0.06)',
      }}
    >
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          flexWrap: 'wrap',
          gap: '10px',
          marginBottom: '12px',
          borderBottom: '1px dashed #cbd5e1',
          paddingBottom: '10px',
        }}
      >
        <div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <span style={{ fontSize: '1.2rem' }}>🎫</span>
            <h3 style={{ margin: 0, fontSize: '1.05rem', fontWeight: 800 }}>
              CBSE Exam Hall Ticket & Seating Desk
            </h3>
          </div>
          <p className="muted" style={{ margin: '2px 0 0', fontSize: '0.8rem' }}>
            Official admit card with center reporting time, assigned room, and desk number.
          </p>
        </div>
        <span
          style={{
            background: '#0f172a',
            color: '#f8fafc',
            padding: '4px 10px',
            borderRadius: '6px',
            fontSize: '0.76rem',
            fontWeight: 700,
            letterSpacing: '0.04em',
            textTransform: 'uppercase',
          }}
        >
          {cards.length} Exam Hall Ticket{cards.length > 1 ? 's' : ''} Issued
        </span>
      </div>

      <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
        {cards.map((card) => (
          <div
            key={card.id}
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              flexWrap: 'wrap',
              gap: '12px',
              background: '#ffffff',
              border: '1px solid #e2e8f0',
              borderRadius: '8px',
              padding: '12px 14px',
            }}
          >
            <div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                <span style={{ fontWeight: 750, fontSize: '0.94rem' }}>{card.exam_title}</span>
                <span
                  style={{
                    background: '#eff6ff',
                    color: '#1d4ed8',
                    border: '1px solid #bfdbfe',
                    borderRadius: '4px',
                    padding: '1px 6px',
                    fontSize: '0.72rem',
                    fontWeight: 700,
                  }}
                >
                  Roll: {card.roll_number}
                </span>
              </div>
              <div className="muted" style={{ fontSize: '0.8rem', marginTop: '4px' }}>
                Subject: <strong>{card.subject}</strong> • Date: <strong>{fmtDate(card.exam_date)}</strong>
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '12px', marginTop: '6px', fontSize: '0.78rem' }}>
                <span style={{ color: '#0f172a', fontWeight: 650 }}>
                  🏛️ {card.room_no} • Desk: <strong style={{ color: '#d97706' }}>{card.desk_no}</strong>
                </span>
                <span>⏰ Report by: <strong>{card.reporting_time || '09:00 AM'}</strong></span>
              </div>
            </div>

            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              <button
                type="button"
                className="chip"
                onClick={() => onPrint(card)}
                style={{
                  padding: '6px 12px',
                  fontSize: '0.8rem',
                  fontWeight: 700,
                  color: '#ffffff',
                  background: '#0f172a',
                  borderColor: '#0f172a',
                  cursor: 'pointer',
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '6px',
                  borderRadius: '6px',
                }}
              >
                <Icon name="printer" size={14} />
                <span>View & Print Admit Card</span>
              </button>
            </div>
          </div>
        ))}
      </div>
    </div>
  )
}

function StudentStudyMaterialsCard({ materials, onDownload }) {
  if (!materials || materials.length === 0) return null

  return (
    <div
      className="panel"
      style={{
        border: '1px solid #bfdbfe',
        background: 'linear-gradient(135deg, #ffffff 0%, #eff6ff 100%)',
        boxShadow: '0 2px 8px rgba(37, 99, 235, 0.05)',
      }}
    >
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          flexWrap: 'wrap',
          gap: '10px',
          marginBottom: '12px',
          borderBottom: '1px dashed #bfdbfe',
          paddingBottom: '10px',
        }}
      >
        <div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <span style={{ fontSize: '1.2rem' }}>📚</span>
            <h3 style={{ margin: 0, fontSize: '1.05rem', fontWeight: 800, color: '#1e3a8a' }}>
              Faculty Revision Notes & NCERT Study Vault
            </h3>
          </div>
          <p className="muted" style={{ margin: '2px 0 0', fontSize: '0.8rem' }}>
            Instant access to verified chapter notes, formula cheat sheets & 10-year CBSE board PYQs.
          </p>
        </div>
        <Link
          to="/materials"
          className="chip chip-primary"
          style={{
            fontSize: '0.8rem',
            padding: '5px 12px',
            background: '#2563eb',
            borderColor: '#1d4ed8',
            color: '#ffffff',
            textDecoration: 'none',
            display: 'inline-flex',
            alignItems: 'center',
            gap: '6px',
            fontWeight: 700,
          }}
        >
          <span>Open Full Vault →</span>
        </Link>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', gap: '10px' }}>
        {materials.slice(0, 4).map((mat) => (
          <div
            key={mat.id}
            style={{
              background: '#ffffff',
              borderRadius: '8px',
              border: '1px solid #dbeafe',
              padding: '12px',
              display: 'flex',
              flexDirection: 'column',
              justifyContent: 'space-between',
            }}
          >
            <div>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '6px' }}>
                <span
                  style={{
                    background: '#eff6ff',
                    color: '#2563eb',
                    fontSize: '0.72rem',
                    fontWeight: 700,
                    padding: '2px 6px',
                    borderRadius: '4px',
                    border: '1px solid #bfdbfe',
                  }}
                >
                  {mat.material_type.replace('_', ' ').toUpperCase()}
                </span>
                <span style={{ fontSize: '0.74rem', color: '#64748b' }}>
                  {mat.views_count} views
                </span>
              </div>
              <div style={{ fontSize: '0.78rem', color: '#64748b', fontWeight: 600 }}>
                Ch {mat.chapter_number}: {mat.chapter_title}
              </div>
              <h4
                style={{
                  margin: '4px 0 8px',
                  fontSize: '0.88rem',
                  fontWeight: 700,
                  color: '#0f172a',
                  lineHeight: 1.3,
                  display: '-webkit-box',
                  WebkitLineClamp: 2,
                  WebkitBoxOrient: 'vertical',
                  overflow: 'hidden',
                }}
              >
                {mat.title}
              </h4>
            </div>

            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', borderTop: '1px solid #f1f5f9', paddingTop: '8px' }}>
              <span style={{ fontSize: '0.75rem', color: '#64748b' }}>
                {mat.file_type?.toUpperCase() || 'PDF'}
              </span>
              <button
                type="button"
                className="chip"
                onClick={() => onDownload(mat)}
                style={{
                  fontSize: '0.78rem',
                  padding: '4px 10px',
                  cursor: 'pointer',
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '4px',
                  background: '#f8fafc',
                  color: '#0f172a',
                  borderColor: '#cbd5e1',
                  fontWeight: 650,
                }}
              >
                <Icon name={mat.material_type === 'lecture_video' ? 'video' : 'download'} size={12} />
                <span>{mat.material_type === 'lecture_video' ? 'Watch' : 'Download'}</span>
              </button>
            </div>
          </div>
        ))}
      </div>
    </div>
  )
}

export function StudentHome() {
  const { user } = useAuth()
  const isParent = user?.role === 'parent'
  const [showReportCard, setShowReportCard] = useState(false)
  const [viewingReceiptId, setViewingReceiptId] = useState(null)
  const [printingAdmitCard, setPrintingAdmitCard] = useState(null)

  // API Requests
  const profileReq = useAsync(() => api.get('/students/me'), [])
  const attSummaryReq = useAsync(() => api.get('/attendance/me'), [])
  const attHistoryReq = useAsync(() => api.get('/attendance/me/history', { limit: 14 }), [])
  const feesReq = useAsync(() => api.get('/fees/me'), [])
  const installmentScheduleReq = useAsync(() => api.get('/fees/me/installment-schedule'), [])
  const admitCardsReq = useAsync(() => api.get('/exams/me/admit-cards'), [])
  const batchesReq = useAsync(() => api.get('/batches'), [])
  const timetableReq = useAsync(() => api.get('/timetable'), [])
  const examsReq = useAsync(() => api.get('/exams'), [])
  const branchesReq = useAsync(() => api.get('/branches'), [])
  const syllabusReq = useAsync(() => api.get('/syllabus/batches'), [])
  const milestonesReq = useAsync(() => api.get('/syllabus/milestones'), [])
  const assignmentsReq = useAsync(() => api.get('/assignments/me'), [])
  const doubtsReq = useAsync(() => api.get('/doubts?only_mine=true'), [])
  const materialsReq = useAsync(() => api.get('/study-materials', { limit: 4 }), [])

  const student = profileReq.data
  const att = attSummaryReq.data
  const history = attHistoryReq.data || []
  const fees = feesReq.data || []
  const batches = batchesReq.data || []
  const timetable = timetableReq.data || []
  const exams = examsReq.data || []
  const branch = branchesReq.data?.[0]
  const syllabusList = syllabusReq.data || []
  const milestones = milestonesReq.data || []
  const assignments = assignmentsReq.data || []
  const myDoubts = doubtsReq.data || []

  // Assignment metrics
  const totalAsgns = assignments.length
  const checkedAsgns = assignments.filter((a) => a.submissions?.[0]?.status === 'checked')
  const pendingAsgns = assignments.filter((a) => !a.submissions?.[0] || a.submissions[0].status === 'pending')
  const completionRate = totalAsgns > 0 ? Math.round((checkedAsgns.length / totalAsgns) * 100) : 100

  // Doubt metrics
  const openMyDoubts = myDoubts.filter((d) => d.status === 'open')
  const resolvedMyDoubts = myDoubts.filter((d) => d.status === 'resolved' || d.status === 'answered')

  // Fee metrics
  const owing = fees.reduce((n, i) => n + i.balance, 0)
  const overdue = fees.filter((i) => i.status === 'overdue').reduce((n, i) => n + i.balance, 0)
  const totalPaid = fees.reduce((n, i) => n + i.paid, 0)

  const handleMaterialDownload = async (mat) => {
    try {
      await api.post(`/study-materials/${mat.id}/access`, { action: 'download' })
      materialsReq.reload()
    } catch {
      // ignore
    }
    window.open(mat.file_url, '_blank', 'noopener,noreferrer')
  }

  // Today's date calculations
  const todayObj = new Date()
  const todayISO = todayObj.toISOString().slice(0, 10)
  const todayDayName = todayObj.toLocaleDateString('en-US', { weekday: 'long' })
  const todayDateDisplay = todayObj.toLocaleDateString('en-IN', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  })

  // Today's attendance record
  const todayAttRecord = history.find((r) => r.on_date === todayISO)

  // Today's lecture slots sorted chronologically
  const todaySlots = useMemo(() => {
    return timetable
      .filter((s) => s.day_of_week === todayDayName)
      .sort((a, b) => a.start_time.localeCompare(b.start_time))
  }, [timetable, todayDayName])

  // CBSE 75% attendance threshold check
  const attPct = att?.total ? Math.round(att.percentage) : 100
  const isCbseEligible = attPct >= 75

  // Branch contact phone & WhatsApp link
  const cleanBranchPhone = (branch?.phone || '+91 98250 11001').replace(/[^0-9]/g, '')
  const parentName = student?.guardian_name || 'Parent'
  const studentName = user?.full_name || 'Student'
  const admNo = student?.admission_no || ''

  const whatsappInquiryMsg = encodeURIComponent(
    `Hello Study Circle (${user?.branch_name || 'Surat'}), I am ${parentName}, parent of ${studentName} (Adm No: ${admNo}). I would like to inquire regarding academic updates and attendance.`
  )
  const whatsappDeskUrl = `https://api.whatsapp.com/send?phone=${cleanBranchPhone}&text=${whatsappInquiryMsg}`

  const isLoading =
    profileReq.loading || attSummaryReq.loading || feesReq.loading || batchesReq.loading

  return (
    <>
      <InstallPwaBanner />

      {/* Student & Parent Mobile App Profile Header */}
      <div className="panel mobile-profile-card">
        <div className="mobile-profile-top">
          <div className="mobile-avatar-wrap">
            <Avatar name={user?.role === 'parent' ? (student?.full_name || user?.full_name) : user?.full_name} size={54} />
            <div className="mobile-pwa-badge" title="PWA Connected App">
              <span className="pwa-dot" />
            </div>
          </div>

          <div className="mobile-profile-info">
            <div className="mobile-student-name">
              {user?.role === 'parent' ? (student?.full_name || 'Enrolled Ward') : user?.full_name}
              {user?.role === 'parent' && (
                <span className="badge badge-accent" style={{ marginLeft: 8, fontSize: '0.72rem', verticalAlign: 'middle' }}>
                  Student Ward
                </span>
              )}
            </div>
            <div className="mobile-student-meta">
              <span className="badge badge-neutral">Class {student?.class_level || 'CBSE'}</span>
              <span className="badge badge-neutral">Adm: {student?.admission_no || '—'}</span>
            </div>
            <div className="mobile-branch-tag">
              <Icon name="building" size={13} />
              <span>{user?.branch_name || 'Study Circle Surat'}</span>
            </div>
          </div>
        </div>

        {/* Guardian and Perspective Selector */}
        <div className="mobile-perspective-bar">
          <div className="mobile-guardian-label">
            {isParent ? (
              <>
                <span className="muted">Logged in as Parent:</span>{' '}
                <strong>{user?.full_name}</strong> <span className="muted">({user?.email})</span>
              </>
            ) : (
              <>
                <span className="muted">Parent/Guardian:</span>{' '}
                <strong>{student?.guardian_name || 'Registered Guardian'}</strong>
                {student?.guardian_phone && <span className="muted"> ({student.guardian_phone})</span>}
              </>
            )}
          </div>

          <div
            className={`badge ${isParent ? 'badge-primary' : 'badge-accent'}`}
            style={{ padding: '6px 12px', fontWeight: 700, fontSize: '0.8rem' }}
          >
            {isParent ? '👨‍👩‍👧 Parent Dashboard' : '🎓 Student Dashboard'}
          </div>
        </div>
      </div>

      <ErrorNote error={profileReq.error || attSummaryReq.error || feesReq.error} />
      {isLoading && !student && <Loading label="Loading student and parent portal" />}

      {/* =========================================================================
          ROLE-BASED VIEW: Parent Portal vs. Student Dashboard
          ========================================================================= */}
      {isParent ? (
        <div className="parent-view-container grid-gap">
          {/* CBSE Examination Hall Tickets & Admit Cards */}
          <StudentAdmitCardsCard cards={admitCardsReq.data} onPrint={setPrintingAdmitCard} />

          {/* NCERT Revision Notes & Formula Sheets Study Vault */}
          <StudentStudyMaterialsCard materials={materialsReq.data} onDownload={handleMaterialDownload} />

          {/* Today's Daily Attendance Alert Card */}
          <div className="panel attendance-alert-card">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <div
                  className={`status-indicator-dot ${
                    todayAttRecord?.status === 'present'
                      ? 'dot-green'
                      : todayAttRecord?.status === 'absent'
                      ? 'dot-red'
                      : todayAttRecord?.status === 'late'
                      ? 'dot-amber'
                      : 'dot-blue'
                  }`}
                />
                <h3 style={{ margin: 0, fontSize: '1rem' }}>Today’s Attendance Notice</h3>
              </div>
              <span className="muted" style={{ fontSize: '0.8rem' }}>
                {todayDateDisplay}
              </span>
            </div>

            <div style={{ marginTop: '10px' }}>
              {todayAttRecord?.status === 'present' ? (
                <div className="note note-ok" style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                  <Icon name="checkCircle" size={20} />
                  <div>
                    <strong>Present Today:</strong> {user?.full_name.split(' ')[0]} attended coaching lectures as scheduled.
                  </div>
                </div>
              ) : todayAttRecord?.status === 'absent' ? (
                <div className="note note-bad" style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                  <Icon name="alert" size={20} />
                  <div>
                    <strong>Absent Today:</strong> Marked absent on {todayDateDisplay}. Please notify the branch desk if on leave.
                  </div>
                </div>
              ) : todayAttRecord?.status === 'late' ? (
                <div className="note note-warn" style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                  <Icon name="clock" size={20} />
                  <div>
                    <strong>Late Arrival:</strong> Arrived late for today’s session. Kindly ensure punctuality.
                  </div>
                </div>
              ) : (
                <div className="note" style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                  <Icon name="clock" size={18} className="muted" />
                  <div>
                    <strong>Roll Call In Progress:</strong> Daily attendance will be synced once the faculty concludes today’s batch.
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* CBSE 75% Attendance Compliance Meter */}
          <div className="panel">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: '8px' }}>
              <div>
                <h3 style={{ margin: '0 0 2px', fontSize: '1.05rem' }}>CBSE Board Attendance Compliance</h3>
                <p className="muted" style={{ margin: 0, fontSize: '0.82rem' }}>
                  Minimum 75% attendance required by CBSE Board regulations.
                </p>
              </div>
              <span className={`badge ${isCbseEligible ? 'badge-ok' : 'badge-bad'}`}>
                {isCbseEligible ? '✓ Board Exam Eligible' : '⚠️ Attendance At Risk (< 75%)'}
              </span>
            </div>

            <div style={{ marginTop: '16px' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '6px', fontSize: '0.9rem' }}>
                <span style={{ fontWeight: 600 }}>Overall Rate: {pct(att?.percentage)}</span>
                <span className="muted" style={{ fontSize: '0.8rem' }}>Target: 75% CBSE Benchmark</span>
              </div>
              <ProgressBar
                value={att?.percentage || 0}
                color={attPct >= 80 ? 'green' : attPct >= 75 ? 'blue' : 'rose'}
              />
            </div>

            <div className="attendance-pills-row" style={{ marginTop: '16px' }}>
              <div className="att-pill-box">
                <span className="att-num" style={{ color: 'var(--ok)' }}>{att?.present || 0}</span>
                <span className="att-lbl">Present</span>
              </div>
              <div className="att-pill-box">
                <span className="att-num" style={{ color: 'var(--warn)' }}>{att?.late || 0}</span>
                <span className="att-lbl">Late</span>
              </div>
              <div className="att-pill-box">
                <span className="att-num" style={{ color: 'var(--bad)' }}>{att?.absent || 0}</span>
                <span className="att-lbl">Absent</span>
              </div>
              <div className="att-pill-box">
                <span className="att-num" style={{ color: 'var(--muted)' }}>{att?.total || 0}</span>
                <span className="att-lbl">Conducted</span>
              </div>
            </div>
          </div>

          {/* Academic Report Card & Progress Section */}
          <div className="panel report-card-callout">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '12px' }}>
              <div>
                <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                  <Icon name="award" size={20} style={{ color: '#f59e0b' }} />
                  <h3 style={{ margin: 0, fontSize: '1.05rem' }}>CBSE Progress Report Card</h3>
                </div>
                <p className="muted" style={{ margin: '4px 0 0', fontSize: '0.82rem' }}>
                  Official term results, CBSE grading (A1–E), and tri-signature stamp block.
                </p>
              </div>

              <button
                type="button"
                className="btn btn-primary"
                onClick={() => setShowReportCard(true)}
                style={{ display: 'inline-flex', alignItems: 'center', gap: '8px' }}
              >
                <Icon name="award" size={16} />
                <span>View Full Report Card</span>
              </button>
            </div>
          </div>

          {/* Academic Trajectory & Predictive Board Exam Projection */}
          <div className="panel">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '14px' }}>
              <div>
                <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                  <Icon name="chart" size={18} style={{ color: '#4f46e5' }} />
                  <h3 style={{ margin: 0, fontSize: '1.05rem' }}>Academic Trajectory & Board Exam Projection</h3>
                </div>
                <p className="muted" style={{ margin: '3px 0 0', fontSize: '0.82rem' }}>
                  Month-over-month test progress, peer benchmark, and AI-predicted CBSE Board outcome.
                </p>
              </div>
            </div>
            <StudentPerformanceDashboard isMe showHeader={false} />
          </div>

          {/* PTM Action Plan & Teacher Consultation Follow-ups */}
          <div className="panel">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '14px' }}>
              <div>
                <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                  <Icon name="checkCircle" size={18} style={{ color: '#16a34a' }} />
                  <h3 style={{ margin: 0, fontSize: '1.05rem' }}>PTM Action Plan & Teacher Recommendations</h3>
                </div>
                <p className="muted" style={{ margin: '3px 0 0', fontSize: '0.82rem' }}>
                  Target action items, homework commitments, and study goals agreed during parent-teacher meetings.
                </p>
              </div>
              <Link to="/ptm" className="link" style={{ fontSize: '0.85rem' }}>
                Open PTM Portal →
              </Link>
            </div>
            <PTMActionItemsTracker isStudentPortal={true} />
          </div>

          {/* Fee Status & Printable Receipts */}
          <div className="panel">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '14px' }}>
              <div>
                <h3 style={{ margin: '0 0 2px', fontSize: '1.05rem' }}>Coaching Fee Ledger</h3>
                <p className="muted" style={{ margin: 0, fontSize: '0.82rem' }}>
                  Download and print official fee receipts with Surat branch authorization.
                </p>
              </div>
              <Link to="/fees" className="link" style={{ fontSize: '0.85rem' }}>
                View All Statements →
              </Link>
            </div>

            <div className="kpi-grid" style={{ marginBottom: '14px' }}>
              <StatCard
                label="Total Paid"
                value={inr(totalPaid)}
                icon="checkCircle"
                iconColor="green"
                trend="Verified payments"
                trendTone="ok"
              />
              <StatCard
                label="Outstanding Balance"
                value={inr(owing)}
                icon="rupee"
                iconColor={owing > 0 ? 'amber' : 'green'}
                trend={overdue > 0 ? `${inr(overdue)} Overdue` : 'No overdue'}
                trendTone={overdue > 0 ? 'bad' : 'ok'}
              />
            </div>

            {installmentScheduleReq.data && (
              <InstallmentRoadmapCard
                schedule={installmentScheduleReq.data}
                onViewReceipt={setViewingReceiptId}
                branchPhone={branch?.phone}
                branchName={branch?.name}
              />
            )}

            {fees.length === 0 ? (
              <Empty title="No fee invoices billed yet" />
            ) : (
              <div className="recent-payments-list">
                <span className="muted" style={{ fontSize: '0.78rem', textTransform: 'uppercase', letterSpacing: '0.04em', fontWeight: 700 }}>
                  Recent Official Receipts
                </span>
                <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', marginTop: '8px' }}>
                  {fees.flatMap((inv) =>
                    inv.payments.map((p) => (
                      <div key={p.id} className="payment-receipt-row">
                        <div>
                          <div style={{ fontWeight: 650, fontSize: '0.9rem' }}>{inv.title}</div>
                          <div className="muted" style={{ fontSize: '0.78rem' }}>
                            Paid on {fmtDate(p.paid_on)} via {p.method.toUpperCase()}
                          </div>
                        </div>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                          <span style={{ fontWeight: 700, color: 'var(--ok)', fontSize: '0.95rem' }}>
                            {inr(p.amount)}
                          </span>
                          <button
                            type="button"
                            className="chip"
                            onClick={() => setViewingReceiptId(p.id)}
                            style={{
                              padding: '4px 10px',
                              fontSize: '0.76rem',
                              color: 'var(--brand-blue)',
                              borderColor: 'var(--brand-blue-border)',
                              background: 'var(--brand-blue-soft)',
                              cursor: 'pointer',
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: '4px',
                            }}
                          >
                            <Icon name="printer" size={12} />
                            <span>Receipt</span>
                          </button>
                        </div>
                      </div>
                    ))
                  )}
                </div>
              </div>
            )}
          </div>

          {/* CBSE Syllabus Pacing & Board Exam Milestones */}
          <div className="panel">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '12px' }}>
              <div>
                <h3 style={{ margin: '0 0 2px', fontSize: '1.05rem' }}>NCERT Syllabus Pacing & Milestones</h3>
                <p className="muted" style={{ margin: 0, fontSize: '0.82rem' }}>
                  Curriculum completion tracking toward CBSE Term & Board Examinations.
                </p>
              </div>
              <span className="badge badge-ok">CBSE 2026–2027</span>
            </div>

            {syllabusList.length === 0 ? (
              <Empty title="Syllabus tracking starting soon" />
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
                {syllabusList.map((syl) => (
                  <div key={syl.batch_id} style={{ background: 'var(--surface-alt)', padding: '12px 14px', borderRadius: 'var(--radius)', border: '1px solid var(--line)' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                      <span style={{ fontWeight: 650, fontSize: '0.92rem' }}>{syl.batch_name}</span>
                      <span className={`badge ${syl.pacing_status === 'Behind Schedule' ? 'badge-bad' : 'badge-ok'}`}>
                        {syl.completion_percentage}% • {syl.pacing_status}
                      </span>
                    </div>
                    <div style={{ marginTop: '8px' }}>
                      <ProgressBar value={syl.completion_percentage} color={syl.completion_percentage >= 70 ? 'green' : 'blue'} />
                    </div>
                    <div className="muted" style={{ display: 'flex', justifyContent: 'space-between', marginTop: '6px', fontSize: '0.78rem' }}>
                      <span>Completed: {syl.completed_chapters + syl.revision_done_chapters} of {syl.total_chapters} chapters</span>
                      {syl.current_topic && <span>Active: <strong>{syl.current_topic}</strong></span>}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>


          {/* NCERT Homework & DPP Notebook Tracking */}
          <div className="panel">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '12px' }}>
              <div>
                <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                  <Icon name="book" size={18} style={{ color: '#0284c7' }} />
                  <h3 style={{ margin: 0, fontSize: '1.05rem' }}>Homework & DPP Notebooks</h3>
                </div>
                <p className="muted" style={{ margin: '2px 0 0', fontSize: '0.82rem' }}>
                  Faculty notebook checking, marks scored, and pending homework compliance.
                </p>
              </div>
              <span className={`badge ${pendingAsgns.length > 0 ? 'badge-warn' : 'badge-ok'}`}>
                {pendingAsgns.length > 0 ? `${pendingAsgns.length} Pending` : 'All Caught Up'}
              </span>
            </div>

            <div style={{ marginBottom: '14px' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '6px', fontSize: '0.88rem' }}>
                <span style={{ fontWeight: 600 }}>Checked Rate: {completionRate}%</span>
                <span className="muted" style={{ fontSize: '0.8rem' }}>{checkedAsgns.length} of {totalAsgns} completed</span>
              </div>
              <ProgressBar value={completionRate} color={completionRate >= 80 ? 'green' : completionRate >= 50 ? 'blue' : 'rose'} />
            </div>

            {assignments.length === 0 ? (
              <Empty title="No homework or DPPs assigned yet" />
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                {assignments.slice(0, 5).map((a) => {
                  const sub = a.submissions?.[0]
                  const isChecked = sub?.status === 'checked'
                  const isSubmitted = sub?.status === 'submitted'
                  const isPending = !sub || sub?.status === 'pending'
                  const isOverdue = isPending && a.is_past_due

                  return (
                    <div
                      key={a.id}
                      style={{
                        background: 'var(--surface-alt)',
                        padding: '12px 14px',
                        borderRadius: 'var(--radius)',
                        border: '1px solid var(--line)',
                      }}
                    >
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '8px' }}>
                        <div>
                          <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap' }}>
                            <span style={{ fontWeight: 650, fontSize: '0.92rem' }}>{a.title}</span>
                            <span className="badge badge-neutral" style={{ fontSize: '0.7rem' }}>
                              {ASGN_TYPE_LABELS[a.assignment_type] || 'Homework'}
                            </span>
                          </div>
                          <div className="muted" style={{ fontSize: '0.8rem', marginTop: '3px' }}>
                            {a.subject} • {a.batch_name} • Due: {fmtDate(a.due_date)}
                          </div>
                        </div>

                        <div>
                          {isChecked ? (
                            <span className="badge badge-ok">
                              ✓ Checked ({sub.marks_obtained !== null ? `${sub.marks_obtained}/${a.max_marks}` : 'Pass'})
                            </span>
                          ) : isSubmitted ? (
                            <span className="badge badge-neutral">Submitted (Awaiting Review)</span>
                          ) : isOverdue ? (
                            <span className="badge badge-bad">⚠️ Overdue</span>
                          ) : (
                            <span className="badge badge-warn">Pending</span>
                          )}
                        </div>
                      </div>

                      {sub?.remarks && (
                        <div
                          style={{
                            marginTop: '8px',
                            padding: '6px 10px',
                            background: 'var(--panel)',
                            borderRadius: '4px',
                            borderLeft: '3px solid var(--brand-blue)',
                            fontSize: '0.8rem',
                            color: 'var(--text-soft)',
                            fontStyle: 'italic',
                          }}
                        >
                          “{sub.remarks}”
                        </div>
                      )}
                    </div>
                  )
                })}
              </div>
            )}
          </div>


          {/* Academic Doubts & Faculty Guidance (Parent View) */}
          <div className="panel">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '12px' }}>
              <div>
                <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                  <Icon name="comment" size={18} style={{ color: '#0284c7' }} />
                  <h3 style={{ margin: 0, fontSize: '1.05rem' }}>Academic Doubts & Faculty Guidance</h3>
                </div>
                <p className="muted" style={{ margin: '2px 0 0', fontSize: '0.82rem' }}>
                  Track questions raised by your ward and faculty answers received.
                </p>
              </div>
              <Link to="/doubts" className="link" style={{ fontSize: '0.85rem' }}>
                View All Doubts →
              </Link>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(140px, 1fr))', gap: '10px', marginBottom: '12px' }}>
              <div style={{ background: 'var(--surface-alt)', padding: '10px 12px', borderRadius: 'var(--radius)', border: '1px solid var(--line)' }}>
                <div className="muted" style={{ fontSize: '0.75rem' }}>Total Questions</div>
                <div style={{ fontSize: '1.2rem', fontWeight: 700, color: 'var(--text)' }}>{myDoubts.length}</div>
              </div>
              <div style={{ background: 'var(--surface-alt)', padding: '10px 12px', borderRadius: 'var(--radius)', border: '1px solid var(--line)' }}>
                <div className="muted" style={{ fontSize: '0.75rem' }}>Faculty Answered</div>
                <div style={{ fontSize: '1.2rem', fontWeight: 700, color: 'var(--ok)' }}>{resolvedMyDoubts.length}</div>
              </div>
              <div style={{ background: 'var(--surface-alt)', padding: '10px 12px', borderRadius: 'var(--radius)', border: '1px solid var(--line)' }}>
                <div className="muted" style={{ fontSize: '0.75rem' }}>Awaiting Solution</div>
                <div style={{ fontSize: '1.2rem', fontWeight: 700, color: openMyDoubts.length > 0 ? 'var(--warn)' : 'var(--text-soft)' }}>
                  {openMyDoubts.length}
                </div>
              </div>
            </div>

            {myDoubts.length === 0 ? (
              <Empty title="No questions asked yet" />
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                {myDoubts.slice(0, 3).map((d) => (
                  <div key={d.id} className="payment-receipt-row">
                    <div>
                      <div style={{ fontWeight: 650, fontSize: '0.88rem' }}>{d.title}</div>
                      <div className="muted" style={{ fontSize: '0.78rem' }}>
                        {d.subject} • {d.batch_name} • {fmtDate(d.created_at)}
                      </div>
                    </div>
                    <div>
                      <span className={`badge ${d.status === 'resolved' ? 'badge-ok' : d.status === 'answered' ? 'badge-neutral' : 'badge-warn'}`}>
                        {d.status.toUpperCase()}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Surat Branch Counselor Desk Quick Hotline */}
          <div className="panel branch-helpdesk-card">
            <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
              <div className="helpdesk-icon-box">
                <Icon name="building" size={20} />
              </div>
              <div>
                <h4 style={{ margin: '0 0 2px', fontSize: '0.95rem' }}>Study Circle Helpdesk ({user?.branch_name})</h4>
                <p className="muted" style={{ margin: 0, fontSize: '0.8rem' }}>
                  {branch?.address || 'Surat, Gujarat'} • Desk: {branch?.phone || '+91 98250 11001'}
                </p>
              </div>
            </div>

            <div className="branch-hotline-actions" style={{ display: 'flex', gap: '10px', marginTop: '12px' }}>
              <a
                href={whatsappDeskUrl}
                target="_blank"
                rel="noreferrer"
                className="btn btn-secondary"
                style={{ flex: 1, display: 'inline-flex', justifyContent: 'center', alignItems: 'center', gap: '8px', color: '#16a34a' }}
              >
                <Icon name="whatsapp" size={16} />
                <span>WhatsApp Desk</span>
              </a>
              <a
                href={`tel:${cleanBranchPhone}`}
                className="btn btn-secondary"
                style={{ flex: 1, display: 'inline-flex', justifyContent: 'center', alignItems: 'center', gap: '8px' }}
              >
                <Icon name="user" size={16} />
                <span>Call Branch</span>
              </a>
            </div>
          </div>
        </div>
      ) : (
        /* =========================================================================
            STUDENT DASHBOARD: (Timetable, Live Lectures, Batches & Exams)
            ========================================================================= */
        <div className="student-view-container grid-gap">
          {/* CBSE Examination Hall Tickets & Admit Cards */}
          <StudentAdmitCardsCard cards={admitCardsReq.data} onPrint={setPrintingAdmitCard} />

          {/* NCERT Revision Notes & Formula Sheets Study Vault */}
          <StudentStudyMaterialsCard materials={materialsReq.data} onDownload={handleMaterialDownload} />

          {/* Faculty Review Banner */}
          <div className="panel" style={{ background: 'linear-gradient(135deg, #eff6ff 0%, #f0fdf4 100%)', border: '1px solid #bfdbfe' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '10px' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                <div style={{ background: '#2563eb', color: '#fff', width: '38px', height: '38px', borderRadius: '50%', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
                  <Icon name="award" size={20} />
                </div>
                <div>
                  <h4 style={{ margin: 0, fontSize: '0.98rem', color: '#1e3a8a' }}>Rate Your Faculty & Teaching Quality</h4>
                  <p style={{ margin: '2px 0 0', fontSize: '0.82rem', color: '#1e40af' }}>
                    Term 1 Confidential Review is active. Share your ratings on clarity, pace, and doubt solving!
                  </p>
                </div>
              </div>
              <Link to="/feedback" className="btn btn-primary" style={{ fontSize: '0.84rem' }}>
                ★ Give Feedback →
              </Link>
            </div>
          </div>

          {/* PTM Parent-Teacher Meeting Callout */}
          <div className="panel" style={{ background: 'linear-gradient(135deg, #fdf4ff 0%, #eff6ff 100%)', border: '1px solid #e9d5ff' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '10px' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                <div style={{ background: '#9333ea', color: '#fff', width: '38px', height: '38px', borderRadius: '50%', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
                  <Icon name="calendar" size={20} />
                </div>
                <div>
                  <h4 style={{ margin: 0, fontSize: '0.98rem', color: '#581c87' }}>Parent-Teacher Meeting (PTM) Scheduler</h4>
                  <p style={{ margin: '2px 0 0', fontSize: '0.82rem', color: '#7e22ce' }}>
                    Book a 15-minute 1-on-1 consultation slot with your subject teachers. Automated WhatsApp appointment reminders dispatched to parents.
                  </p>
                </div>
              </div>
              <Link to="/ptm" className="btn btn-primary" style={{ fontSize: '0.84rem', background: '#9333ea', borderColor: '#7e22ce' }}>
                Book PTM Slot →
              </Link>
            </div>
          </div>

          {/* PTM Action Plan & Recommendations */}
          <div className="panel">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '14px' }}>
              <div>
                <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                  <Icon name="checkCircle" size={18} style={{ color: '#16a34a' }} />
                  <h3 style={{ margin: 0, fontSize: '1.05rem' }}>Your PTM Action Targets & Homework Goals</h3>
                </div>
                <p className="muted" style={{ margin: '3px 0 0', fontSize: '0.82rem' }}>
                  Check off targets agreed with your faculty during 1-on-1 consultations.
                </p>
              </div>
              <Link to="/ptm" className="link" style={{ fontSize: '0.85rem' }}>
                PTM Schedule →
              </Link>
            </div>
            <PTMActionItemsTracker isStudentPortal={true} />
          </div>

          {/* Today's Lectures & Live Classrooms */}
          <div className="panel">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '12px' }}>
              <div>
                <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                  <Icon name="calendar" size={18} style={{ color: '#0284c7' }} />
                  <h3 style={{ margin: 0, fontSize: '1.05rem' }}>Today’s Classes ({todayDayName})</h3>
                </div>
                <p className="muted" style={{ margin: '2px 0 0', fontSize: '0.82rem' }}>
                  {todayDateDisplay} • Classrooms and timings for your enrolled batches.
                </p>
              </div>

              <Link to="/timetable" className="link" style={{ fontSize: '0.84rem' }}>
                Full Week →
              </Link>
            </div>

            {todaySlots.length === 0 ? (
              <div className="empty" style={{ padding: '24px 12px' }}>
                <Icon name="calendar" size={28} className="muted" />
                <p className="empty-title" style={{ fontSize: '0.92rem' }}>No lectures scheduled for today</p>
                <p className="muted" style={{ fontSize: '0.8rem' }}>Enjoy your self-study and revision session!</p>
              </div>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                {todaySlots.map((slot) => {
                  const isLive = isSlotLiveNow(slot.start_time, slot.end_time)
                  return (
                    <div
                      key={slot.id}
                      className={`today-slot-row ${isLive ? 'live-slot-highlight' : ''}`}
                    >
                      <div className="slot-time-col">
                        <span className="slot-time-text">{format12h(slot.start_time)}</span>
                        <span className="slot-time-sub">to {format12h(slot.end_time)}</span>
                        {isLive && <span className="live-pill">LIVE NOW</span>}
                      </div>

                      <div className="slot-info-col">
                        <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap' }}>
                          <span style={{ fontWeight: 650, fontSize: '0.92rem' }}>{slot.batch_name}</span>
                          <span className="badge badge-neutral" style={{ fontSize: '0.7rem' }}>
                            Class {slot.class_level}
                          </span>
                        </div>
                        <div className="muted" style={{ fontSize: '0.82rem', marginTop: '2px' }}>
                          {slot.subject}
                        </div>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '12px', marginTop: '6px', fontSize: '0.78rem' }}>
                          <span style={{ color: '#0284c7', fontWeight: 600 }}>📍 {slot.room_name}</span>
                          {slot.faculty_name && (
                            <span className="muted" style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
                              <Avatar name={slot.faculty_name} size={16} />
                              {slot.faculty_name}
                            </span>
                          )}
                        </div>
                      </div>
                    </div>
                  )
                })}
              </div>
            )}
          </div>


          {/* Enrolled Batches */}
          <div className="panel">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '12px' }}>
              <h3 style={{ margin: 0, fontSize: '1.05rem' }}>Your Enrolled Batches</h3>
              <span className="badge badge-ok">{batches.length} Batches</span>
            </div>

            {batches.length === 0 ? (
              <Empty title="Not enrolled in batches yet" />
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                {batches.map((b) => (
                  <div key={b.id} className="student-batch-card">
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
                      <span style={{ fontWeight: 650, fontSize: '0.92rem' }}>{b.name}</span>
                      <span className="badge badge-neutral" style={{ fontSize: '0.7rem' }}>Class {b.class_level}</span>
                    </div>
                    <div className="muted" style={{ fontSize: '0.82rem', marginTop: '3px' }}>
                      {b.subject} {b.faculty_name ? `• Faculty: ${b.faculty_name}` : ''}
                    </div>
                    {b.schedule && (
                      <div style={{ display: 'flex', alignItems: 'center', gap: '6px', marginTop: '6px', fontSize: '0.78rem', color: '#0369a1' }}>
                        <Icon name="clock" size={13} />
                        <span>{b.schedule}</span>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>


          {/* Academic Trajectory & Predictive Board Projection */}
          <div className="panel">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '14px' }}>
              <div>
                <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                  <Icon name="chart" size={18} style={{ color: '#4f46e5' }} />
                  <h3 style={{ margin: 0, fontSize: '1.05rem' }}>Your Academic Trajectory & Board Projection</h3>
                </div>
                <p className="muted" style={{ margin: '3px 0 0', fontSize: '0.82rem' }}>
                  Evaluate your month-over-month performance trend against your batch cohort.
                </p>
              </div>
            </div>
            <StudentPerformanceDashboard isMe showHeader={false} />
          </div>

          {/* Recent Exams & Marks */}
          <div className="panel">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '12px' }}>
              <h3 style={{ margin: 0, fontSize: '1.05rem' }}>Recent CBSE Tests & Marks</h3>
              <Link to="/exams" className="link" style={{ fontSize: '0.84rem' }}>
                All Marks →
              </Link>
            </div>

            {exams.length === 0 ? (
              <Empty title="No examinations held yet" />
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                {exams.slice(0, 4).map((ex) => (
                  <div key={ex.id} className="payment-receipt-row">
                    <div>
                      <div style={{ fontWeight: 600, fontSize: '0.88rem' }}>{ex.title}</div>
                      <div className="muted" style={{ fontSize: '0.78rem' }}>
                        {ex.subject} • {fmtDate(ex.exam_date)}
                      </div>
                    </div>
                    <div style={{ textAlign: 'right' }}>
                      <span className="badge badge-neutral" style={{ fontSize: '0.75rem' }}>
                        Total: {ex.total_marks}M
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>


          {/* Active NCERT Homework & Practice Problems */}
          <div className="panel">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '12px' }}>
              <div>
                <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                  <Icon name="book" size={18} style={{ color: '#0284c7' }} />
                  <h3 style={{ margin: 0, fontSize: '1.05rem' }}>Active Homework & DPP Practice Sheets</h3>
                </div>
                <p className="muted" style={{ margin: '2px 0 0', fontSize: '0.82rem' }}>
                  Worksheets, textbook exercises, and DPPs assigned by your subject faculty.
                </p>
              </div>
              <span className="badge badge-neutral">{assignments.length} Total Assigned</span>
            </div>

            {assignments.length === 0 ? (
              <Empty title="No assignments or DPPs pending" />
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                {assignments.map((a) => {
                  const sub = a.submissions?.[0]
                  const isChecked = sub?.status === 'checked'
                  const isSubmitted = sub?.status === 'submitted'
                  const isPending = !sub || sub?.status === 'pending'
                  const isOverdue = isPending && a.is_past_due

                  return (
                    <div
                      key={a.id}
                      style={{
                        background: isOverdue ? 'rgba(239, 68, 68, 0.04)' : 'var(--surface-alt)',
                        padding: '12px 14px',
                        borderRadius: 'var(--radius)',
                        border: `1px solid ${isOverdue ? 'rgba(239, 68, 68, 0.3)' : 'var(--line)'}`,
                      }}
                    >
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '8px' }}>
                        <div>
                          <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap' }}>
                            <span style={{ fontWeight: 650, fontSize: '0.92rem' }}>{a.title}</span>
                            <span className="badge badge-neutral" style={{ fontSize: '0.7rem' }}>
                              {ASGN_TYPE_LABELS[a.assignment_type] || 'Homework'}
                            </span>
                            <span className="badge badge-neutral" style={{ fontSize: '0.7rem' }}>
                              {a.max_marks} Marks
                            </span>
                          </div>
                          <div className="muted" style={{ fontSize: '0.8rem', marginTop: '3px' }}>
                            {a.subject} • {a.batch_name} • Due: {fmtDate(a.due_date)}
                          </div>
                          {a.instructions && (
                            <div style={{ fontSize: '0.82rem', marginTop: '6px', color: 'var(--text)' }}>
                              {a.instructions}
                            </div>
                          )}
                        </div>

                        <div>
                          {isChecked ? (
                            <div style={{ textAlign: 'right' }}>
                              <span className="badge badge-ok">✓ Checked</span>
                              <div style={{ fontWeight: 700, fontSize: '0.88rem', color: 'var(--ok)', marginTop: '4px' }}>
                                {sub.marks_obtained !== null ? `${sub.marks_obtained} / ${a.max_marks}` : 'Completed'}
                              </div>
                            </div>
                          ) : isSubmitted ? (
                            <span className="badge badge-neutral">Submitted</span>
                          ) : isOverdue ? (
                            <span className="badge badge-bad">⚠️ Overdue</span>
                          ) : (
                            <span className="badge badge-warn">To Do</span>
                          )}
                        </div>
                      </div>

                      {sub?.remarks && (
                        <div
                          style={{
                            marginTop: '8px',
                            padding: '6px 10px',
                            background: 'var(--panel)',
                            borderRadius: '4px',
                            borderLeft: '3px solid var(--brand-blue)',
                            fontSize: '0.8rem',
                            color: 'var(--text-soft)',
                            fontStyle: 'italic',
                          }}
                        >
                          Faculty Remarks: “{sub.remarks}”
                        </div>
                      )}
                    </div>
                  )
                })}
              </div>
            )}
          </div>

          {/* Academic Doubt Clearing & Q&A Desk (Student View) */}
          <div className="panel">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '12px' }}>
              <div>
                <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                  <Icon name="comment" size={18} style={{ color: '#0284c7' }} />
                  <h3 style={{ margin: 0, fontSize: '1.05rem' }}>Your Academic Doubts & Faculty Answers</h3>
                </div>
                <p className="muted" style={{ margin: '2px 0 0', fontSize: '0.82rem' }}>
                  NCERT derivations, DPP problems, and exam queries answered by subject faculty.
                </p>
              </div>
              <Link to="/doubts" className="btn btn-secondary" style={{ padding: '6px 12px', fontSize: '0.8rem', display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
                <Icon name="plus" size={14} />
                <span>Ask Doubt / View All</span>
              </Link>
            </div>

            {myDoubts.length === 0 ? (
              <Empty title="No questions asked yet">
                Got stuck on a formula or NCERT question? Post it to get hints from your batch teachers!
              </Empty>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                {myDoubts.slice(0, 3).map((d) => (
                  <div
                    key={d.id}
                    style={{
                      background: 'var(--surface-alt)',
                      padding: '12px 14px',
                      borderRadius: 'var(--radius)',
                      border: '1px solid var(--line)',
                    }}
                  >
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '8px' }}>
                      <div>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap' }}>
                          <span style={{ fontWeight: 650, fontSize: '0.92rem' }}>{d.title}</span>
                          <span className="badge badge-neutral" style={{ fontSize: '0.7rem' }}>{d.subject}</span>
                          {d.urgency === 'urgent' && <span className="badge badge-bad" style={{ fontSize: '0.7rem' }}>⚠️ Urgent</span>}
                        </div>
                        <div className="muted" style={{ fontSize: '0.8rem', marginTop: '3px' }}>
                          {d.batch_name} • {fmtDate(d.created_at)}
                        </div>
                      </div>

                      <span className={`badge ${d.status === 'resolved' ? 'badge-ok' : d.status === 'answered' ? 'badge-neutral' : 'badge-warn'}`}>
                        {d.status.toUpperCase()}
                      </span>
                    </div>

                    {d.replies?.find((r) => r.is_faculty_answer) && (
                      <div
                        style={{
                          marginTop: '8px',
                          padding: '6px 10px',
                          background: 'rgba(16, 185, 129, 0.05)',
                          borderRadius: '4px',
                          borderLeft: '3px solid var(--ok)',
                          fontSize: '0.8rem',
                          color: 'var(--text)',
                        }}
                      >
                        <strong style={{ color: 'var(--ok)' }}>Faculty Solution:</strong> “{d.replies.find((r) => r.is_faculty_answer).reply_text}”
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Printable Modals */}
      {showReportCard && (
        <StudentReportCardModal
          isMe
          onClose={() => setShowReportCard(false)}
        />
      )}

      {viewingReceiptId && (
        <FeeReceiptModal
          paymentId={viewingReceiptId}
          onClose={() => setViewingReceiptId(null)}
        />
      )}

      {printingAdmitCard && (
        <CBSEHallTicketPrintModal
          admitCard={printingAdmitCard}
          onClose={() => setPrintingAdmitCard(null)}
        />
      )}
    </>
  )
}

export function StudentAttendance() {
  const summary = useAsync(() => api.get('/attendance/me'), [])
  const history = useAsync(() => api.get('/attendance/me/history', { limit: 90 }), [])
  const batches = useAsync(() => api.get('/batches'), [])
  const [filterMonth, setFilterMonth] = useState('all')

  const nameOf = (id) => (batches.data || []).find((b) => b.id === id)?.name || 'Batch'
  const s = summary.data
  const records = history.data || []

  const filteredRecords = useMemo(() => {
    if (filterMonth === 'all') return records
    return records.filter((r) => r.on_date.slice(0, 7) === filterMonth)
  }, [records, filterMonth])

  // Extract available months from history
  const months = useMemo(() => {
    const set = new Set(records.map((r) => r.on_date.slice(0, 7)))
    return Array.from(set).sort().reverse()
  }, [records])

  return (
    <>
      <PageHead
        title="Attendance Records"
        sub="Official daily roll call log for CBSE Board compliance."
        actions={
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <span className={`badge ${s?.percentage >= 75 ? 'badge-ok' : 'badge-bad'}`}>
              {s?.percentage ? pct(s.percentage) : 'No data'}
            </span>
          </div>
        }
      />
      <ErrorNote error={summary.error || history.error} />
      {s && (
        <Strip
          items={[
            ['Attended', s.total ? pct(s.percentage) : 'No classes', s.total && s.percentage < 75 ? 'bad' : 'ok'],
            ['Present', s.present],
            ['Late', s.late],
            ['Absent', s.absent],
            ['Leave', s.leave],
          ]}
        />
      )}

      {/* Filter Bar */}
      {months.length > 1 && (
        <div style={{ display: 'flex', gap: '8px', alignItems: 'center', marginTop: '8px' }}>
          <span className="muted" style={{ fontSize: '0.82rem' }}>Filter Month:</span>
          <select
            value={filterMonth}
            onChange={(e) => setFilterMonth(e.target.value)}
            style={{ fontSize: '0.82rem', padding: '4px 8px' }}
          >
            <option value="all">All Months</option>
            {months.map((m) => (
              <option key={m} value={m}>
                {new Date(`${m}-01T00:00:00`).toLocaleDateString('en-IN', { month: 'long', year: 'numeric' })}
              </option>
            ))}
          </select>
        </div>
      )}

      {history.loading && !history.data && <Loading />}
      {filteredRecords.length === 0 && !history.loading && (
        <Empty title="No attendance entries found">
          Your faculty marks attendance at the start of each coaching lecture.
        </Empty>
      )}

      {filteredRecords.length > 0 && (
        <ul className="rows" style={{ marginTop: '10px' }}>
          {filteredRecords.map((r) => (
            <li key={r.id}>
              <div className="row-main">
                <span className="row-title">{fmtDate(r.on_date)}</span>
                <span className="row-sub">
                  {nameOf(r.batch_id)}
                  {r.note && ` • Note: ${r.note}`}
                </span>
              </div>
              <Badge kind={r.status} />
            </li>
          ))}
        </ul>
      )}
    </>
  )
}

export function StudentFees() {
  const [viewingReceiptId, setViewingReceiptId] = useState(null)
  const { data, error, loading, reload } = useAsync(() => api.get('/fees/me'), [])
  const scheduleReq = useAsync(() => api.get('/fees/me/installment-schedule'), [])
  const owing = (data || []).reduce((n, i) => n + i.balance, 0)
  const totalPaid = (data || []).reduce((n, i) => n + i.paid, 0)

  return (
    <>
      <PageHead
        title="Fee Statements & Receipts"
        sub="Download and print official receipts with branch authorization."
      />
      <ErrorNote error={error} onRetry={reload} />
      {loading && !data && <Loading label="Loading your fee statements" />}
      {data && (
        <Strip
          items={[
            ['Total Paid', inr(totalPaid), 'ok'],
            ['To pay', inr(owing), owing > 0 ? undefined : 'ok'],
          ]}
        />
      )}

      {scheduleReq.data && (
        <InstallmentRoadmapCard
          schedule={scheduleReq.data}
          onViewReceipt={setViewingReceiptId}
        />
      )}

      {data && data.length === 0 && (
        <Empty title="No invoices billed yet">
          When your Surat branch issues an invoice, it will appear here.
        </Empty>
      )}

      {data && data.length > 0 && (
        <ul className="rows">
          {data.map((i) => (
            <li key={i.id}>
              <div className="row-main">
                <span className="row-title">{i.title}</span>
                <span className="row-sub">Due {fmtDate(i.due_date)}</span>
                {i.payments.map((p) => (
                  <div key={p.id} style={{ display: 'flex', alignItems: 'center', gap: '8px', marginTop: '6px' }}>
                    <span className="row-sub">
                      Paid <strong>{inr(p.amount)}</strong> on {fmtDate(p.paid_on)} ({p.method.replace('_', ' ').toUpperCase()})
                    </span>
                    <button
                      type="button"
                      className="chip"
                      onClick={() => setViewingReceiptId(p.id)}
                      style={{
                        fontSize: '0.74rem',
                        padding: '1px 8px',
                        color: 'var(--ok)',
                        borderColor: 'var(--ok-border)',
                        background: 'var(--ok-bg)',
                        cursor: 'pointer',
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: '4px',
                      }}
                    >
                      <Icon name="printer" size={12} />
                      <span>Print Receipt</span>
                    </button>
                  </div>
                ))}
              </div>
              <div className="row-side">
                <Badge kind={i.status} />
              </div>
            </li>
          ))}
        </ul>
      )}

      {viewingReceiptId && (
        <FeeReceiptModal
          paymentId={viewingReceiptId}
          onClose={() => setViewingReceiptId(null)}
        />
      )}
    </>
  )
}
