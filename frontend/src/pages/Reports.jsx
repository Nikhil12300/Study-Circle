import { useState, useMemo, useEffect } from 'react'
import { api } from '../api.js'
import { useAuth } from '../auth.jsx'
import { Empty, ErrorNote, Field, Icon, Loading, PageHead, inr, pct, useAsync } from '../ui.jsx'
import { WhatsAppReminderModal } from '../components/FeeReceipt.jsx'
import { StudentPerformanceDashboard, StudentComparisonView } from '../components/StudentPerformanceDashboard.jsx'

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
const compact = (n) => (n >= 100000 ? `${(n / 100000).toFixed(1)}L` : n >= 1000 ? `${(n / 1000).toFixed(1)}k` : String(n))

function MonthlyChart({ months }) {
  const W = 640, H = 220, pad = { l: 8, r: 8, t: 22, b: 26 }
  const max = Math.max(...months.map((m) => m.collected), 1)
  const slot = (W - pad.l - pad.r) / 12
  return (
    <>
      <svg className="chart" viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`Fees collected per month. Highest month ${inr(max)}.`}>
        <line x1={pad.l} x2={W - pad.r} y1={H - pad.b} y2={H - pad.b} />
        {months.map((m, i) => {
          const h = ((H - pad.t - pad.b) * m.collected) / max
          const x = pad.l + i * slot + slot * 0.18
          return (
            <g key={m.month}>
              <rect className="b" x={x} y={H - pad.b - h} width={slot * 0.64} height={Math.max(h, m.collected ? 2 : 0)} rx="3" />
              {m.collected > 0 && <text className="val" x={x + slot * 0.32} y={H - pad.b - h - 6} textAnchor="middle">{compact(m.collected)}</text>}
              <text x={x + slot * 0.32} y={H - 8} textAnchor="middle">{MONTHS[i]}</text>
            </g>
          )
        })}
      </svg>
      <table className="sr-only">
        <caption>Fees collected per month</caption>
        <thead><tr><th>Month</th><th>Collected</th></tr></thead>
        <tbody>{months.map((m) => <tr key={m.month}><td>{MONTHS[m.month - 1]}</td><td>{inr(m.collected)}</td></tr>)}</tbody>
      </table>
    </>
  )
}

function Collections({ scope }) {
  const [year, setYear] = useState(new Date().getFullYear())
  const { data, error, loading, reload } = useAsync(() => api.get('/reports/fees/monthly', { year, branch_id: scope }), [year, scope])
  const years = [0, 1, 2].map((d) => new Date().getFullYear() - d)
  return (
    <section className="panel" aria-labelledby="collections">
      <div className="page-head">
        <h2 id="collections">Fees collected in {year}</h2>
        <div style={{ minWidth: 120 }}>
          <Field label="Year">
            <select value={year} onChange={(e) => setYear(Number(e.target.value))}>{years.map((y) => <option key={y}>{y}</option>)}</select>
          </Field>
        </div>
      </div>
      <ErrorNote error={error} onRetry={reload} />
      {loading && !data && <Loading />}
      {data && (
        <>
          <p><strong>{inr(data.total)}</strong> <span className="muted">collected this year</span></p>
          <MonthlyChart months={data.months} />
        </>
      )}
    </section>
  )
}

function Defaulters({ scope }) {
  const [reminding, setReminding] = useState(null)
  const { data, error, loading, reload } = useAsync(() => api.get('/reports/fees/defaulters', { branch_id: scope }), [scope])
  return (
    <section className="grid-gap" aria-labelledby="defaulters">
      <h2 id="defaulters">Overdue Fees & Defaulters</h2>
      <ErrorNote error={error} onRetry={reload} />
      {loading && !data && <Loading label="Checking overdue fee ledgers" />}
      {data && data.length === 0 && <Empty title="Nothing overdue">Every invoice past its due date is paid.</Empty>}
      {data && data.length > 0 && (
        <ul className="rows">
          {data.slice(0, 50).map((d) => (
            <li key={d.student_id} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <div className="row-main">
                <span className="row-title">{d.full_name}</span>
                <span className="row-sub">
                  <span style={{ fontWeight: 600 }}>{d.admission_no}</span>
                  {d.guardian_phone && <span> • Parent Phone: {d.guardian_phone}</span>}
                </span>
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                <span className="amount" style={{ color: 'var(--bad)', fontSize: '0.98rem' }}>
                  {inr(d.overdue_balance)}
                </span>
                <button
                  type="button"
                  className="btn btn-secondary"
                  style={{
                    padding: '4px 8px',
                    fontSize: '0.78rem',
                    color: '#10b981',
                    borderColor: '#10b981',
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '4px',
                    cursor: 'pointer'
                  }}
                  title="Send WhatsApp Reminder to Parent"
                  onClick={() => setReminding({
                    student_name: d.full_name,
                    admission_no: d.admission_no,
                    guardian_phone: d.guardian_phone,
                    balance: d.overdue_balance,
                    title: 'Overdue Coaching Fees',
                    due_date: new Date().toLocaleDateString('sv-SE'),
                  })}
                >
                  <Icon name="whatsapp" size={14} />
                  <span>Reminder</span>
                </button>
              </div>
            </li>
          ))}
        </ul>
      )}
      {reminding && (
        <WhatsAppReminderModal
          invoice={reminding}
          onClose={() => setReminding(null)}
        />
      )}
    </section>
  )
}

function BatchAttendance({ scope }) {
  const batches = useAsync(() => api.get('/batches', { branch_id: scope }), [scope])
  const [batchId, setBatchId] = useState('')
  const report = useAsync(() => (batchId ? api.get('/reports/attendance', { batch_id: batchId }) : Promise.resolve(null)), [batchId])
  return (
    <section className="grid-gap" aria-labelledby="att-report">
      <h2 id="att-report">Attendance by batch</h2>
      <Field label="Batch">
        <select value={batchId} onChange={(e) => setBatchId(e.target.value)}>
          <option value="">Choose a batch</option>
          {(batches.data || []).map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
        </select>
      </Field>
      <ErrorNote error={report.error} onRetry={report.reload} />
      {report.data && report.data.students.length === 0 && <Empty title="No students in this batch" />}
      {report.data && report.data.students.length > 0 && (
        <div className="table-wrap">
          <table>
            <thead><tr><th>Student</th><th className="num">Sessions</th><th className="num">Attended</th><th>Attendance</th></tr></thead>
            <tbody>
              {report.data.students.map((s) => (
                <tr key={s.student_id}>
                  <td>{s.full_name} <span className="muted">{s.admission_no}</span></td>
                  <td className="num">{s.sessions}</td>
                  <td className="num">{s.attended}</td>
                  <td>
                    {s.percentage !== null && <span className={`bar ${s.percentage < 75 ? 'low' : ''}`}><i style={{ width: `${s.percentage}%` }} /></span>}
                    {pct(s.percentage)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  )
}

function AcademicTrends({ scope }) {
  const [mode, setMode] = useState('individual') // 'individual' | 'compare'
  const [selectedStudentId, setSelectedStudentId] = useState('')
  const [student1Id, setStudent1Id] = useState('')
  const [student2Id, setStudent2Id] = useState('')
  const [classFilter, setClassFilter] = useState('all')
  const [searchQuery, setSearchQuery] = useState('')

  const studentsReq = useAsync(() => api.get('/students', { branch_id: scope }), [scope])
  const students = studentsReq.data || []

  const filteredStudents = useMemo(() => {
    return students.filter((s) => {
      const matchClass = classFilter === 'all' || s.class_level === classFilter
      const matchQuery =
        !searchQuery ||
        s.full_name.toLowerCase().includes(searchQuery.toLowerCase()) ||
        s.admission_no.toLowerCase().includes(searchQuery.toLowerCase())
      return matchClass && matchQuery
    })
  }, [students, classFilter, searchQuery])

  // Automatically select first student if none selected
  useEffect(() => {
    if (!selectedStudentId && students.length > 0) {
      setSelectedStudentId(String(students[0].id))
    }
    if (!student1Id && students.length > 0) {
      setStudent1Id(String(students[0].id))
    }
    if (!student2Id && students.length > 1) {
      setStudent2Id(String(students[1].id))
    }
  }, [students, selectedStudentId, student1Id, student2Id])

  return (
    <div style={{ display: 'grid', gap: '20px' }}>
      {/* Control Bar */}
      <div
        style={{
          background: 'var(--panel)',
          border: '1px solid var(--border)',
          borderRadius: 'var(--radius)',
          padding: '16px 20px',
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          flexWrap: 'wrap',
          gap: '14px',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
          <button
            type="button"
            className={`btn ${mode === 'individual' ? 'btn-primary' : 'btn-secondary'}`}
            style={{ fontSize: '0.84rem' }}
            onClick={() => setMode('individual')}
          >
            👤 Individual Student Trajectory
          </button>
          <button
            type="button"
            className={`btn ${mode === 'compare' ? 'btn-primary' : 'btn-secondary'}`}
            style={{ fontSize: '0.84rem' }}
            onClick={() => setMode('compare')}
          >
            ⚖️ Side-by-Side Comparison
          </button>
        </div>

        {/* Filter Controls */}
        {mode === 'individual' ? (
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
            <select
              value={classFilter}
              onChange={(e) => setClassFilter(e.target.value)}
              style={{ fontSize: '0.82rem', padding: '6px 10px', borderRadius: 'var(--radius)' }}
            >
              <option value="all">All Classes (9th–12th)</option>
              <option value="9">Class 9th</option>
              <option value="10">Class 10th</option>
              <option value="11">Class 11th</option>
              <option value="12">Class 12th</option>
            </select>

            <input
              type="text"
              placeholder="Search student or Adm No..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              style={{ fontSize: '0.82rem', padding: '6px 10px', width: '200px', borderRadius: 'var(--radius)' }}
            />

            <select
              value={selectedStudentId}
              onChange={(e) => setSelectedStudentId(e.target.value)}
              style={{ fontSize: '0.82rem', padding: '6px 12px', minWidth: '220px', fontWeight: 650, borderRadius: 'var(--radius)' }}
            >
              {filteredStudents.length === 0 ? (
                <option value="">No students matched</option>
              ) : (
                filteredStudents.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.full_name} ({s.admission_no} • Class {s.class_level})
                  </option>
                ))
              )}
            </select>
          </div>
        ) : (
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
              <span className="muted" style={{ fontSize: '0.78rem', fontWeight: 700 }}>Student A:</span>
              <select
                value={student1Id}
                onChange={(e) => setStudent1Id(e.target.value)}
                style={{ fontSize: '0.82rem', padding: '6px 10px', minWidth: '180px', borderRadius: 'var(--radius)' }}
              >
                {students.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.full_name} ({s.admission_no})
                  </option>
                ))}
              </select>
            </div>

            <span style={{ fontWeight: 800, color: 'var(--muted)', fontSize: '0.85rem' }}>vs</span>

            <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
              <span className="muted" style={{ fontSize: '0.78rem', fontWeight: 700 }}>Student B:</span>
              <select
                value={student2Id}
                onChange={(e) => setStudent2Id(e.target.value)}
                style={{ fontSize: '0.82rem', padding: '6px 10px', minWidth: '180px', borderRadius: 'var(--radius)' }}
              >
                {students.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.full_name} ({s.admission_no})
                  </option>
                ))}
              </select>
            </div>
          </div>
        )}
      </div>

      <ErrorNote error={studentsReq.error} onRetry={studentsReq.reload} />
      {studentsReq.loading && !students.length && <Loading label="Loading student roster..." />}

      {/* Render Active View */}
      {mode === 'individual' ? (
        selectedStudentId ? (
          <StudentPerformanceDashboard studentId={selectedStudentId} />
        ) : (
          <Empty title="Select a student to view academic trajectory" />
        )
      ) : (
        student1Id && student2Id ? (
          <StudentComparisonView studentId1={student1Id} studentId2={student2Id} />
        ) : (
          <Empty title="Select two students to compare their performance" />
        )
      )}
    </div>
  )
}

export default function Reports() {
  const { scope } = useAuth()
  const [activeTab, setActiveTab] = useState('academic') // 'academic' | 'fees' | 'attendance'

  return (
    <>
      <PageHead
        title="Institute Reports & Analytics"
        sub="Academic trajectories, predictive CBSE board performance, fee collections, and batch roll call attendance."
      />

      {/* Primary Category Switcher */}
      <div
        style={{
          display: 'flex',
          gap: '8px',
          borderBottom: '1px solid var(--border)',
          paddingBottom: '12px',
          marginBottom: '20px',
          overflowX: 'auto',
        }}
      >
        <button
          type="button"
          className={`btn ${activeTab === 'academic' ? 'btn-primary' : 'btn-secondary'}`}
          style={{ fontSize: '0.86rem', display: 'inline-flex', alignItems: 'center', gap: '6px' }}
          onClick={() => setActiveTab('academic')}
        >
          <span>📈 Academic Trajectory & Board Prediction</span>
        </button>
        <button
          type="button"
          className={`btn ${activeTab === 'fees' ? 'btn-primary' : 'btn-secondary'}`}
          style={{ fontSize: '0.86rem', display: 'inline-flex', alignItems: 'center', gap: '6px' }}
          onClick={() => setActiveTab('fees')}
        >
          <span>💰 Fee Collections & Defaulters</span>
        </button>
        <button
          type="button"
          className={`btn ${activeTab === 'attendance' ? 'btn-primary' : 'btn-secondary'}`}
          style={{ fontSize: '0.86rem', display: 'inline-flex', alignItems: 'center', gap: '6px' }}
          onClick={() => setActiveTab('attendance')}
        >
          <span>📋 Batch Roll Call Attendance</span>
        </button>
      </div>

      {activeTab === 'academic' && <AcademicTrends scope={scope} />}
      {activeTab === 'fees' && (
        <div style={{ display: 'grid', gap: '24px' }}>
          <Collections scope={scope} />
          <Defaulters scope={scope} />
        </div>
      )}
      {activeTab === 'attendance' && <BatchAttendance scope={scope} />}
    </>
  )
}
