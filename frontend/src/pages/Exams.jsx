import { useState, useMemo } from 'react'
import { api } from '../api.js'
import { useAuth } from '../auth.jsx'
import {
  Avatar,
  Badge,
  Button,
  Empty,
  ErrorNote,
  Field,
  Icon,
  Loading,
  Modal,
  PageHead,
  ProgressBar,
  StatCard,
  fmtDate,
  pct,
  useAsync,
  useSubmit,
} from '../ui.jsx'
import { StudentReportCardModal } from '../components/StudentReportCardModal.jsx'
import { WeeklyDigestModal } from '../components/WeeklyDigestModal.jsx'
import { AdmitCardsManagerModal } from '../components/AdmitCardsManagerModal.jsx'

const EXAM_TYPES = [
  { id: 'unit_test', label: 'Unit Test / Periodic Test', badge: 'neutral' },
  { id: 'term_exam', label: 'Term Examination', badge: 'ok' },
  { id: 'prelim', label: 'Prelim Exam', badge: 'warn' },
  { id: 'mock_board', label: 'CBSE Mock Board', badge: 'ok' },
  { id: 'weekly_quiz', label: 'Weekly Chapter Quiz', badge: 'neutral' },
]

function getGradeTone(grade) {
  if (['A1', 'A2', 'B1'].includes(grade)) return 'ok'
  if (['B2', 'C1', 'C2'].includes(grade)) return 'warn'
  if (['D'].includes(grade)) return 'warn'
  if (['E', 'AB'].includes(grade)) return 'bad'
  return 'neutral'
}

function GradeBadge({ grade, passed }) {
  if (!grade) return <span className="badge badge-neutral">—</span>
  const tone = getGradeTone(grade)
  return (
    <span className={`badge badge-${tone}`} style={{ fontWeight: 750 }}>
      {grade} {grade !== 'AB' && (passed ? '• Pass' : '• Fail')}
    </span>
  )
}

function CreateExamModal({ onClose, onCreated, batches }) {
  const { isSuper, scope } = useAuth()
  const [f, setF] = useState({
    batch_id: batches[0]?.id || '',
    title: '',
    exam_type: 'unit_test',
    subject: batches[0]?.subject || '',
    total_marks: 50,
    passing_marks: 17.5,
    exam_date: new Date().toLocaleDateString('sv-SE'),
  })

  const handleBatchChange = (bid) => {
    const sel = batches.find((b) => b.id === Number(bid))
    setF({
      ...f,
      batch_id: bid,
      subject: sel?.subject || f.subject,
    })
  }

  const { busy, error, submit } = useSubmit(async () => {
    await api.post('/exams', {
      batch_id: Number(f.batch_id),
      title: f.title.trim(),
      exam_type: f.exam_type,
      subject: f.subject.trim(),
      total_marks: Number(f.total_marks),
      passing_marks: Number(f.passing_marks),
      exam_date: f.exam_date,
    })
    onCreated()
    onClose()
  })

  return (
    <Modal title="Schedule CBSE Exam / Test" onClose={onClose}>
      <form className="form-grid" onSubmit={submit}>
        <Field label="Batch">
          <select
            required
            value={f.batch_id}
            onChange={(e) => handleBatchChange(e.target.value)}
          >
            <option value="">Select Target Batch</option>
            {batches.map((b) => (
              <option key={b.id} value={b.id}>
                {b.name} (Class {b.class_level} • {b.subject})
              </option>
            ))}
          </select>
        </Field>

        <Field label="Exam / Test Title">
          <input
            required
            placeholder="e.g. Unit Test 2 - Electrostatics & Optics"
            value={f.title}
            onChange={(e) => setF({ ...f, title: e.target.value })}
          />
        </Field>

        <div className="form-grid two">
          <Field label="Exam Type">
            <select
              value={f.exam_type}
              onChange={(e) => setF({ ...f, exam_type: e.target.value })}
            >
              {EXAM_TYPES.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.label}
                </option>
              ))}
            </select>
          </Field>

          <Field label="Subject">
            <input
              required
              placeholder="e.g. Mathematics"
              value={f.subject}
              onChange={(e) => setF({ ...f, subject: e.target.value })}
            />
          </Field>

          <Field label="Total Maximum Marks">
            <input
              type="number"
              step="0.5"
              min="1"
              required
              value={f.total_marks}
              onChange={(e) => {
                const tot = Number(e.target.value)
                setF({
                  ...f,
                  total_marks: tot,
                  passing_marks: Math.round(tot * 0.33 * 10) / 10,
                })
              }}
            />
          </Field>

          <Field label="Passing Marks (33% CBSE)">
            <input
              type="number"
              step="0.5"
              min="0"
              max={f.total_marks}
              required
              value={f.passing_marks}
              onChange={(e) => setF({ ...f, passing_marks: Number(e.target.value) })}
            />
          </Field>
        </div>

        <Field label="Exam Date">
          <input
            type="date"
            required
            value={f.exam_date}
            onChange={(e) => setF({ ...f, exam_date: e.target.value })}
          />
        </Field>

        <ErrorNote error={error} />

        <div className="modal-actions">
          <Button type="button" variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" busy={busy}>
            Create Exam
          </Button>
        </div>
      </form>
    </Modal>
  )
}

function BatchExamAnalyticsModal({ batches, initialBatchId, onClose, onViewStudentReport }) {
  const [batchId, setBatchId] = useState(initialBatchId || batches[0]?.id || '')
  const { data: analytics, loading, error } = useAsync(
    () => (batchId ? api.get(`/exams/batches/${batchId}/analytics`) : Promise.resolve(null)),
    [batchId]
  )

  return (
    <Modal title="Batch AI Exam Performance Analytics" onClose={onClose}>
      <div style={{ marginBottom: '16px' }}>
        <Field label="Select Target Batch">
          <select value={batchId} onChange={(e) => setBatchId(e.target.value)}>
            {batches.map((b) => (
              <option key={b.id} value={b.id}>
                {b.name} (Class {b.class_level} • {b.subject})
              </option>
            ))}
          </select>
        </Field>
      </div>

      <ErrorNote error={error} />
      {loading && <Loading label="Calculating AI cohort analytics..." />}

      {analytics && (
        <div>
          {/* Key Metric Tiles */}
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(130px, 1fr))',
              gap: '10px',
              marginBottom: '16px',
            }}
          >
            <div style={{ background: 'var(--panel-subtle)', padding: '10px 12px', borderRadius: 'var(--radius)', border: '1px solid var(--border)' }}>
              <div className="muted" style={{ fontSize: '0.72rem', fontWeight: 700 }}>BATCH AVERAGE</div>
              <div style={{ fontSize: '1.3rem', fontWeight: 850, color: 'var(--accent)', marginTop: '2px' }}>
                {analytics.batch_average_pct}%
              </div>
              <div className="muted" style={{ fontSize: '0.72rem' }}>{analytics.exams_count} Tests Recorded</div>
            </div>

            <div style={{ background: 'var(--panel-subtle)', padding: '10px 12px', borderRadius: 'var(--radius)', border: '1px solid var(--border)' }}>
              <div className="muted" style={{ fontSize: '0.72rem', fontWeight: 700 }}>PASS CLEARANCE</div>
              <div style={{ fontSize: '1.3rem', fontWeight: 850, color: analytics.pass_rate_pct >= 75 ? 'var(--ok)' : 'var(--warn)', marginTop: '2px' }}>
                {analytics.pass_rate_pct}%
              </div>
              <div className="muted" style={{ fontSize: '0.72rem' }}>Cleared Pass Benchmark</div>
            </div>

            <div style={{ background: 'var(--panel-subtle)', padding: '10px 12px', borderRadius: 'var(--radius)', border: '1px solid var(--border)' }}>
              <div className="muted" style={{ fontSize: '0.72rem', fontWeight: 700 }}>SCORE SPREAD</div>
              <div style={{ fontSize: '1.1rem', fontWeight: 800, marginTop: '4px' }}>
                <span style={{ color: 'var(--ok)' }}>{analytics.highest_pct}%</span> / <span style={{ color: 'var(--bad)' }}>{analytics.lowest_pct}%</span>
              </div>
              <div className="muted" style={{ fontSize: '0.72rem' }}>Highest / Lowest</div>
            </div>

            <div style={{ background: 'var(--panel-subtle)', padding: '10px 12px', borderRadius: 'var(--radius)', border: '1px solid var(--border)' }}>
              <div className="muted" style={{ fontSize: '0.72rem', fontWeight: 700 }}>TOTAL STUDENTS</div>
              <div style={{ fontSize: '1.3rem', fontWeight: 850, marginTop: '2px' }}>
                {analytics.total_students}
              </div>
              <div className="muted" style={{ fontSize: '0.72rem' }}>Active Enrollees</div>
            </div>
          </div>

          {/* Topper Card */}
          {analytics.topper_name ? (
            <div
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                padding: '12px 14px',
                background: 'linear-gradient(135deg, rgba(234, 179, 8, 0.12), rgba(245, 158, 11, 0.05))',
                border: '1px solid rgba(234, 179, 8, 0.35)',
                borderRadius: 'var(--radius)',
                marginBottom: '16px',
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                <div style={{ fontSize: '1.5rem' }}>🏆</div>
                <div>
                  <div style={{ fontSize: '0.72rem', textTransform: 'uppercase', fontWeight: 800, color: '#b45309' }}>
                    Batch Academic Topper
                  </div>
                  <div style={{ fontWeight: 800, fontSize: '0.98rem' }}>
                    {analytics.topper_name}
                  </div>
                  <div className="muted" style={{ fontSize: '0.74rem' }}>
                    Roll: {analytics.topper_admission_no} • Class {analytics.class_level}
                  </div>
                </div>
              </div>
              <div style={{ textAlign: 'right' }}>
                <div style={{ fontSize: '1.4rem', fontWeight: 900, color: '#b45309' }}>
                  {analytics.topper_pct}%
                </div>
                <div className="muted" style={{ fontSize: '0.72rem' }}>Aggregate Percentage</div>
              </div>
            </div>
          ) : null}

          {/* Attention & Remedial Guidance */}
          <div
            style={{
              padding: '12px 14px',
              background: analytics.needs_attention_count > 0 ? 'var(--panel-subtle)' : 'rgba(34, 197, 94, 0.08)',
              border: '1px solid var(--border)',
              borderRadius: 'var(--radius)',
              marginBottom: '16px',
            }}
          >
            <div style={{ fontWeight: 750, fontSize: '0.86rem', display: 'flex', alignItems: 'center', gap: '6px' }}>
              <Icon name="alert" size={16} />
              <span>Academic Interventions & Remedial Tracking</span>
            </div>
            <div className="muted" style={{ fontSize: '0.8rem', marginTop: '4px' }}>
              {analytics.needs_attention_count > 0
                ? `${analytics.needs_attention_count} student(s) in this batch are scoring below 50% or have attendance shortages and require targeted doubt clearing.`
                : 'All evaluated students in this batch are performing above the 50% benchmark.'}
            </div>
          </div>
        </div>
      )}

      <div className="modal-actions" style={{ marginTop: '16px' }}>
        <Button variant="secondary" onClick={onClose}>
          Close
        </Button>
      </div>
    </Modal>
  )
}

function MarksEntryModal({ examId, onClose, onUpdated, onViewReportCard }) {
  const { data: exam, loading, error, reload } = useAsync(() => api.get(`/exams/${examId}`), [examId])
  const [entries, setEntries] = useState({})
  const [saving, setSaving] = useState(false)
  const [saveError, setSaveError] = useState(null)

  // Initialize form entries once exam details load
  const initialMap = useMemo(() => {
    if (!exam?.results) return {}
    const map = {}
    for (const r of exam.results) {
      map[r.student_id] = {
        marks_obtained: r.marks_obtained !== null && r.marks_obtained !== undefined ? r.marks_obtained : '',
        is_absent: Boolean(r.is_absent),
        remarks: r.remarks || '',
      }
    }
    return map
  }, [exam])

  const formValues = { ...initialMap, ...entries }

  const setStudentField = (sid, field, value) => {
    setEntries((prev) => ({
      ...prev,
      [sid]: {
        ...(prev[sid] || initialMap[sid] || { marks_obtained: '', is_absent: false, remarks: '' }),
        [field]: value,
      },
    }))
  }

  const handleMarkAllPresent = () => {
    const updated = { ...formValues }
    for (const r of exam?.results || []) {
      updated[r.student_id] = {
        ...(updated[r.student_id] || {}),
        is_absent: false,
      }
    }
    setEntries(updated)
  }

  const handleSave = async (e) => {
    e.preventDefault()
    setSaving(true)
    setSaveError(null)
    try {
      const payload = {
        results: (exam?.results || []).map((r) => {
          const val = formValues[r.student_id]
          const isAb = Boolean(val?.is_absent)
          const marks = isAb || val?.marks_obtained === '' || val?.marks_obtained === undefined
            ? null
            : Number(val.marks_obtained)
          return {
            student_id: r.student_id,
            marks_obtained: marks,
            is_absent: isAb,
            remarks: val?.remarks || '',
          }
        }),
      }
      await api.post(`/exams/${examId}/marks`, payload)
      onUpdated()
      onClose()
    } catch (err) {
      setSaveError(err.message || 'Failed to record marks')
    } finally {
      setSaving(false)
    }
  }

  return (
    <Modal title={exam ? `Enter Marks • ${exam.title}` : 'Exam Marks Entry'} onClose={onClose}>
      {loading && <Loading label="Loading batch student marks sheet" />}
      <ErrorNote error={error || saveError} />

      {exam && (
        <form onSubmit={handleSave}>
          {/* Quick Header Summary */}
          <div
            style={{
              display: 'flex',
              flexWrap: 'wrap',
              gap: '12px',
              alignItems: 'center',
              justifyContent: 'space-between',
              padding: '12px 14px',
              background: 'var(--panel-subtle)',
              border: '1px solid var(--border)',
              borderRadius: 'var(--radius)',
              marginBottom: '16px',
            }}
          >
            <div>
              <div style={{ fontWeight: 700, fontSize: '0.95rem' }}>{exam.batch_name}</div>
              <div className="muted" style={{ fontSize: '0.8rem' }}>
                Subject: <strong>{exam.subject}</strong> • Max: <strong>{exam.total_marks}</strong> • Pass: <strong>{exam.passing_marks}</strong>
              </div>
            </div>

            <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
              <Button type="button" variant="secondary" onClick={handleMarkAllPresent}>
                Mark All Present
              </Button>
            </div>
          </div>

          {/* Marks Table */}
          <div style={{ maxHeight: '55vh', overflowY: 'auto', border: '1px solid var(--border)', borderRadius: 'var(--radius)' }}>
            <table className="data-table" style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.88rem' }}>
              <thead>
                <tr style={{ background: 'var(--panel)', borderBottom: '1px solid var(--border)', textAlign: 'left' }}>
                  <th style={{ padding: '10px 12px' }}>Student</th>
                  <th style={{ padding: '10px 12px', width: '90px' }}>Absent</th>
                  <th style={{ padding: '10px 12px', width: '120px' }}>Marks Scored</th>
                  <th style={{ padding: '10px 12px', width: '90px' }}>CBSE %</th>
                  <th style={{ padding: '10px 12px', width: '100px' }}>Grade</th>
                  <th style={{ padding: '10px 12px' }}>Teacher Remarks</th>
                  <th style={{ padding: '10px 12px', width: '60px', textAlign: 'center' }}>Report</th>
                </tr>
              </thead>
              <tbody>
                {(exam.results || []).map((r) => {
                  const state = formValues[r.student_id] || {}
                  const isAb = Boolean(state.is_absent)
                  const rawMarks = state.marks_obtained
                  const marksNum = rawMarks !== '' && rawMarks !== undefined ? Number(rawMarks) : null
                  const calcPct = marksNum !== null && !isAb && exam.total_marks > 0
                    ? Math.round((marksNum / exam.total_marks) * 1000) / 10
                    : null

                  let grade = '—'
                  let passed = false
                  if (isAb) {
                    grade = 'AB'
                    passed = false
                  } else if (calcPct !== null) {
                    if (calcPct >= 90) grade = 'A1'
                    else if (calcPct >= 80) grade = 'A2'
                    else if (calcPct >= 70) grade = 'B1'
                    else if (calcPct >= 60) grade = 'B2'
                    else if (calcPct >= 50) grade = 'C1'
                    else if (calcPct >= 40) grade = 'C2'
                    else if (calcPct >= 33) grade = 'D'
                    else grade = 'E'
                    passed = marksNum >= exam.passing_marks
                  }

                  return (
                    <tr key={r.student_id} style={{ borderBottom: '1px solid var(--border)' }}>
                      <td style={{ padding: '8px 12px' }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                          <Avatar name={r.student_name} size={30} />
                          <div>
                            <div style={{ fontWeight: 650 }}>{r.student_name}</div>
                            <div className="muted" style={{ fontSize: '0.74rem' }}>{r.admission_no}</div>
                          </div>
                        </div>
                      </td>

                      <td style={{ padding: '8px 12px' }}>
                        <label style={{ display: 'flex', alignItems: 'center', gap: '4px', cursor: 'pointer' }}>
                          <input
                            type="checkbox"
                            checked={isAb}
                            onChange={(e) => setStudentField(r.student_id, 'is_absent', e.target.checked)}
                          />
                          <span style={{ fontSize: '0.8rem', color: isAb ? 'var(--bad)' : 'inherit' }}>
                            {isAb ? 'Absent' : 'No'}
                          </span>
                        </label>
                      </td>

                      <td style={{ padding: '8px 12px' }}>
                        <input
                          type="number"
                          step="0.5"
                          min="0"
                          max={exam.total_marks}
                          disabled={isAb}
                          placeholder={isAb ? 'AB' : '0.0'}
                          value={isAb ? '' : (rawMarks ?? '')}
                          onChange={(e) => setStudentField(r.student_id, 'marks_obtained', e.target.value)}
                          style={{
                            width: '90px',
                            padding: '6px 8px',
                            fontWeight: 700,
                            textAlign: 'right',
                            borderColor: marksNum > exam.total_marks ? 'var(--bad)' : 'var(--border)',
                          }}
                        />
                      </td>

                      <td style={{ padding: '8px 12px', fontWeight: 600 }}>
                        {isAb ? <span style={{ color: 'var(--bad)' }}>AB</span> : calcPct !== null ? `${calcPct}%` : '—'}
                      </td>

                      <td style={{ padding: '8px 12px' }}>
                        <GradeBadge grade={grade} passed={passed} />
                      </td>

                      <td style={{ padding: '8px 12px' }}>
                        <input
                          type="text"
                          placeholder="e.g. Well done"
                          value={state.remarks || ''}
                          onChange={(e) => setStudentField(r.student_id, 'remarks', e.target.value)}
                          style={{ width: '100%', padding: '6px 8px', fontSize: '0.82rem' }}
                        />
                      </td>

                      <td style={{ padding: '8px 12px', textAlign: 'center' }}>
                        <button
                          type="button"
                          className="btn btn-secondary"
                          style={{ padding: '4px 8px', fontSize: '0.72rem' }}
                          title="Open AI Report Card"
                          onClick={() => onViewReportCard && onViewReportCard(r.student_id)}
                        >
                          <Icon name="award" size={13} />
                        </button>
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>

          <div className="modal-actions" style={{ marginTop: '16px' }}>
            <Button type="button" variant="secondary" onClick={onClose}>
              Cancel
            </Button>
            <Button type="submit" busy={saving}>
              Save Marks & Report Card
            </Button>
          </div>
        </form>
      )}
    </Modal>
  )
}

function StudentExamPortal() {
  const [showReportCard, setShowReportCard] = useState(false)
  const { data: records, loading, error, reload } = useAsync(() => api.get('/exams/student/me'), [])

  const stats = useMemo(() => {
    if (!records || records.length === 0) return null
    const presentRecords = records.filter((r) => !r.is_absent && r.marks_obtained !== null)
    const avgPct = presentRecords.length > 0
      ? Math.round(presentRecords.reduce((sum, r) => sum + (r.percentage || 0), 0) / presentRecords.length)
      : 0
    const passedCount = presentRecords.filter((r) => r.passed).length
    const passRate = presentRecords.length > 0 ? Math.round((passedCount / presentRecords.length) * 100) : 0
    return {
      total: records.length,
      average: avgPct,
      passRate,
    }
  }, [records])

  return (
    <>
      <PageHead
        title="My Exams & Academic Report Card"
        sub="CBSE periodic unit tests, mock boards, and term examination marks."
        actions={
          <Button onClick={() => setShowReportCard(true)}>
            <Icon name="award" size={16} />
            <span>Print Official CBSE Report Card</span>
          </Button>
        }
      />

      <ErrorNote error={error} onRetry={reload} />
      {loading && <Loading label="Loading your exam results" />}

      {stats && (
        <section className="kpi-grid">
          <StatCard
            label="Total Tests Taken"
            value={stats.total}
            icon="award"
            iconColor="blue"
            trend="All Terms"
            trendTone="neutral"
          />
          <StatCard
            label="Cumulative Score Avg"
            value={`${stats.average}%`}
            icon="chart"
            iconColor="green"
            trend="Overall Performance"
            trendTone={stats.average >= 75 ? 'ok' : 'warn'}
            progress={stats.average}
            progressColor="green"
          />
          <StatCard
            label="Pass Clearance Rate"
            value={`${stats.passRate}%`}
            icon="check"
            iconColor="purple"
            trend="Board Clearance"
            trendTone={stats.passRate >= 80 ? 'ok' : 'warn'}
            progress={stats.passRate}
            progressColor="purple"
          />
        </section>
      )}

      {records && records.length === 0 && (
        <Empty title="No exam records found">
          You haven't been assigned or graded in any examinations yet.
        </Empty>
      )}

      {records && records.length > 0 && (
        <div style={{ background: 'var(--panel)', border: '1px solid var(--border)', borderRadius: 'var(--radius)', overflow: 'hidden' }}>
          <div style={{ padding: '14px 18px', borderBottom: '1px solid var(--border)', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <h4 style={{ margin: 0 }}>Official Marksheet Record</h4>
            <span className="badge badge-neutral">{records.length} exams recorded</span>
          </div>

          <table className="data-table" style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.88rem' }}>
            <thead>
              <tr style={{ background: 'var(--panel-subtle)', borderBottom: '1px solid var(--border)', textAlign: 'left' }}>
                <th style={{ padding: '12px 14px' }}>Exam Title</th>
                <th style={{ padding: '12px 14px' }}>Subject</th>
                <th style={{ padding: '12px 14px' }}>Date</th>
                <th style={{ padding: '12px 14px' }}>Marks Scored</th>
                <th style={{ padding: '12px 14px' }}>Percentage</th>
                <th style={{ padding: '12px 14px' }}>CBSE Grade</th>
                <th style={{ padding: '12px 14px' }}>Batch Avg</th>
                <th style={{ padding: '12px 14px' }}>Teacher Remarks</th>
              </tr>
            </thead>
            <tbody>
              {records.map((r) => (
                <tr key={r.exam_id} style={{ borderBottom: '1px solid var(--border)' }}>
                  <td style={{ padding: '12px 14px', fontWeight: 650 }}>
                    <div>{r.exam_title}</div>
                    <div className="muted" style={{ fontSize: '0.75rem' }}>{r.batch_name}</div>
                  </td>
                  <td style={{ padding: '12px 14px' }}>{r.subject}</td>
                  <td style={{ padding: '12px 14px' }}>{fmtDate(r.exam_date)}</td>
                  <td style={{ padding: '12px 14px', fontWeight: 700 }}>
                    {r.is_absent ? (
                      <span style={{ color: 'var(--bad)' }}>Absent</span>
                    ) : r.marks_obtained !== null ? (
                      <span>{r.marks_obtained} <span className="muted" style={{ fontWeight: 400 }}>/ {r.total_marks}</span></span>
                    ) : (
                      <span className="muted">Pending</span>
                    )}
                  </td>
                  <td style={{ padding: '12px 14px', fontWeight: 650 }}>
                    {r.percentage !== null && !r.is_absent ? `${r.percentage}%` : '—'}
                  </td>
                  <td style={{ padding: '12px 14px' }}>
                    <GradeBadge grade={r.grade} passed={r.passed} />
                  </td>
                  <td style={{ padding: '12px 14px' }}>
                    {r.batch_avg ? `${r.batch_avg} / ${r.total_marks}` : '—'}
                  </td>
                  <td style={{ padding: '12px 14px', color: 'var(--text-secondary)' }}>
                    {r.remarks || '—'}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {showReportCard && (
        <StudentReportCardModal
          isMe
          onClose={() => setShowReportCard(false)}
        />
      )}
    </>
  )
}

export default function Exams() {
  const { user, isAdmin, scope } = useAuth()
  if (user?.role === 'student') {
    return <StudentExamPortal />
  }

  const [q, setQ] = useState('')
  const [selectedBatch, setSelectedBatch] = useState('')
  const [selectedType, setSelectedType] = useState('')
  const [creating, setCreating] = useState(false)
  const [gradingExamId, setGradingExamId] = useState(null)
  const [admitCardsExamId, setAdmitCardsExamId] = useState(null)
  const [batchAnalyticsOpen, setBatchAnalyticsOpen] = useState(false)
  const [reportCardStudentId, setReportCardStudentId] = useState(null)
  const [showWeeklyDigests, setShowWeeklyDigests] = useState(false)

  const { data: batches } = useAsync(() => api.get('/batches', { branch_id: scope }), [scope])
  const { data: exams, error, loading, reload } = useAsync(
    () => api.get('/exams', { branch_id: scope, batch_id: selectedBatch || undefined, exam_type: selectedType || undefined }),
    [scope, selectedBatch, selectedType]
  )

  const filteredExams = useMemo(() => {
    if (!exams) return []
    if (!q.trim()) return exams
    const term = q.toLowerCase()
    return exams.filter(
      (e) =>
        e.title.toLowerCase().includes(term) ||
        e.subject.toLowerCase().includes(term) ||
        e.batch_name.toLowerCase().includes(term)
    )
  }, [exams, q])

  const kpis = useMemo(() => {
    if (!exams || exams.length === 0) return null
    const total = exams.length
    const withAvg = exams.filter((e) => e.batch_avg !== null)
    const overallAvg = withAvg.length > 0
      ? Math.round((withAvg.reduce((sum, e) => sum + (e.batch_avg / e.total_marks) * 100, 0) / withAvg.length) * 10) / 10
      : null
    const withPass = exams.filter((e) => e.pass_percentage !== null)
    const overallPass = withPass.length > 0
      ? Math.round(withPass.reduce((sum, e) => sum + e.pass_percentage, 0) / withPass.length)
      : null
    const totalGraded = exams.reduce((sum, e) => sum + (e.graded_count || 0), 0)

    return { total, overallAvg, overallPass, totalGraded }
  }, [exams])

  const handleDelete = async (id, title) => {
    if (!window.confirm(`Delete exam "${title}" and all its recorded marks?`)) return
    try {
      await api.delete(`/exams/${id}`)
      reload()
    } catch (err) {
      alert(err.message || 'Failed to delete exam')
    }
  }

  return (
    <>
      <PageHead
        title="Exams & Test Series"
        sub="Conduct CBSE unit tests, term exams, and prelim mock boards across batches."
        actions={
          <div style={{ display: 'flex', gap: '8px' }}>
            <Button
              variant="secondary"
              onClick={() => setShowWeeklyDigests(true)}
            >
              <Icon name="award" size={16} />
              <span>Weekly Digests</span>
            </Button>
            <Button
              variant="secondary"
              onClick={() => setBatchAnalyticsOpen(true)}
              disabled={!batches || batches.length === 0}
            >
              <Icon name="chart" size={16} />
              <span>Batch AI Analytics</span>
            </Button>
            <Button onClick={() => setCreating(true)}>
              <Icon name="plus" size={16} />
              <span>Schedule Exam</span>
            </Button>
          </div>
        }
      />

      <ErrorNote error={error} onRetry={reload} />

      {/* KPI Cards */}
      {kpis && (
        <section className="kpi-grid">
          <StatCard
            label="Total Tests Scheduled"
            value={kpis.total}
            icon="award"
            iconColor="blue"
            trend="Active Batches"
            trendTone="ok"
          />
          <StatCard
            label="Overall Batch Score Avg"
            value={kpis.overallAvg ? `${kpis.overallAvg}%` : 'No marks yet'}
            icon="chart"
            iconColor="green"
            trend="CBSE Syllabus Mastery"
            trendTone={kpis.overallAvg >= 70 ? 'ok' : 'warn'}
            progress={kpis.overallAvg || 0}
            progressColor="green"
          />
          <StatCard
            label="Overall Pass Rate"
            value={kpis.overallPass ? `${kpis.overallPass}%` : '—'}
            icon="check"
            iconColor="purple"
            trend="Board Clearance"
            trendTone={kpis.overallPass >= 80 ? 'ok' : 'warn'}
            progress={kpis.overallPass || 0}
            progressColor="purple"
          />
          <StatCard
            label="Student Papers Graded"
            value={kpis.totalGraded}
            icon="users"
            iconColor="blue"
            trend="Evaluation Completed"
            trendTone="ok"
          />
        </section>
      )}

      {/* Toolbar filters */}
      <div className="toolbar" style={{ display: 'flex', gap: '10px', flexWrap: 'wrap' }}>
        <input
          type="search"
          placeholder="Search by test title, batch or subject"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          style={{ minWidth: '240px' }}
        />

        <select
          value={selectedBatch}
          onChange={(e) => setSelectedBatch(e.target.value)}
          style={{ width: 'auto' }}
        >
          <option value="">All Batches</option>
          {(batches || []).map((b) => (
            <option key={b.id} value={b.id}>
              {b.name} (Class {b.class_level})
            </option>
          ))}
        </select>

        <select
          value={selectedType}
          onChange={(e) => setSelectedType(e.target.value)}
          style={{ width: 'auto' }}
        >
          <option value="">All Test Types</option>
          {EXAM_TYPES.map((t) => (
            <option key={t.id} value={t.id}>
              {t.label}
            </option>
          ))}
        </select>
      </div>

      {loading && !exams && <Loading label="Loading examinations list" />}

      {filteredExams.length === 0 && !loading && (
        <Empty title="No exams found">
          Schedule your first periodic unit test or prelim exam to begin recording marks.
        </Empty>
      )}

      {/* Exam List */}
      {filteredExams.length > 0 && (
        <ul className="rows">
          {filteredExams.map((e) => {
            const isFullyGraded = e.students_count > 0 && e.graded_count >= e.students_count
            const avgPct = e.batch_avg !== null ? Math.round((e.batch_avg / e.total_marks) * 100) : null

            return (
              <li key={e.id} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <div style={{ display: 'flex', alignItems: 'flex-start', gap: '12px' }}>
                  <div
                    className="avatar-circle"
                    style={{
                      background: 'var(--panel-subtle)',
                      border: '1px solid var(--border)',
                      color: 'var(--accent)',
                    }}
                  >
                    <Icon name="award" size={20} />
                  </div>

                  <div className="row-main">
                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                      <span className="row-title">{e.title}</span>
                      <span className="badge badge-neutral" style={{ fontSize: '0.74rem' }}>
                        {e.batch_name}
                      </span>
                      <span className="badge badge-neutral" style={{ fontSize: '0.74rem' }}>
                        Class {e.class_level}
                      </span>
                      <span className={`badge badge-${isFullyGraded ? 'ok' : 'warn'}`} style={{ fontSize: '0.74rem' }}>
                        {isFullyGraded ? 'Graded' : `${e.graded_count}/${e.students_count} Graded`}
                      </span>
                    </div>

                    <div className="row-sub" style={{ marginTop: '4px' }}>
                      <span>Subject: <strong>{e.subject}</strong></span>
                      <span>•</span>
                      <span>Max Marks: <strong>{e.total_marks}</strong> (Pass: {e.passing_marks})</span>
                      <span>•</span>
                      <span>Date: <strong>{fmtDate(e.exam_date)}</strong></span>
                      {e.batch_avg !== null && (
                        <>
                          <span>•</span>
                          <span style={{ color: 'var(--ok)', fontWeight: 650 }}>
                            Batch Avg: {e.batch_avg} ({avgPct}%)
                          </span>
                        </>
                      )}
                      {e.highest_marks !== null && (
                        <>
                          <span>•</span>
                          <span style={{ fontWeight: 650 }}>
                            Highest: {e.highest_marks}/{e.total_marks}
                          </span>
                        </>
                      )}
                    </div>
                  </div>
                </div>

                <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
                  <Button variant="primary" onClick={() => setGradingExamId(e.id)}>
                    <Icon name="check" size={15} />
                    <span>Enter / Edit Marks</span>
                  </Button>
                  <Button
                    variant="secondary"
                    onClick={() => setAdmitCardsExamId(e.id)}
                    title="Manage CBSE Hall Tickets and Seating"
                    style={{
                      borderColor: 'var(--brand-blue-border, #bfdbfe)',
                      background: 'var(--brand-blue-soft, #eff6ff)',
                      color: 'var(--brand-blue, #2563eb)',
                    }}
                  >
                    <Icon name="fileText" size={15} />
                    <span>Hall Tickets</span>
                  </Button>
                  <Button
                    variant="secondary"
                    onClick={() => handleDelete(e.id, e.title)}
                    title="Delete Exam"
                    style={{ padding: '8px 10px', color: 'var(--bad)' }}
                  >
                    ×
                  </Button>
                </div>
              </li>
            )
          })}
        </ul>
      )}

      {creating && (
        <CreateExamModal
          batches={batches || []}
          onClose={() => setCreating(false)}
          onCreated={reload}
        />
      )}

      {gradingExamId && (
        <MarksEntryModal
          examId={gradingExamId}
          onClose={() => setGradingExamId(null)}
          onUpdated={reload}
          onViewReportCard={(sid) => setReportCardStudentId(sid)}
        />
      )}

      {batchAnalyticsOpen && (
        <BatchExamAnalyticsModal
          batches={batches || []}
          initialBatchId={selectedBatch}
          onClose={() => setBatchAnalyticsOpen(false)}
          onViewStudentReport={(sid) => setReportCardStudentId(sid)}
        />
      )}

      {reportCardStudentId && (
        <StudentReportCardModal
          studentId={reportCardStudentId}
          onClose={() => setReportCardStudentId(null)}
        />
      )}

      {showWeeklyDigests && (
        <WeeklyDigestModal
          initialBatchId={selectedBatch}
          branchId={scope}
          onClose={() => setShowWeeklyDigests(false)}
        />
      )}

      {admitCardsExamId && (
        <AdmitCardsManagerModal
          examId={admitCardsExamId}
          onClose={() => setAdmitCardsExamId(null)}
          onUpdated={reload}
        />
      )}
    </>
  )
}
