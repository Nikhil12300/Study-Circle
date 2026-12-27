import { useEffect, useMemo, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { api } from '../api.js'
import { useAuth } from '../auth.jsx'
import { Button, Empty, ErrorNote, Field, Icon, Loading, PageHead, fmtDate, inr, todayISO, useAsync, useSubmit } from '../ui.jsx'
import { AttendanceAlertsModal } from '../components/AttendanceAlertsModal.jsx'

const STATUSES = [['present', 'Present'], ['absent', 'Absent'], ['late', 'Late'], ['leave', 'Leave']]

function AttendanceSheet({ batch }) {
  const [date, setDate] = useState(todayISO())
  const roster = useAsync(() => api.get(`/batches/${batch.id}/students`), [batch.id])
  const saved = useAsync(() => api.get('/attendance', { batch_id: batch.id, on_date: date }), [batch.id, date])
  const [marks, setMarks] = useState({})
  const [done, setDone] = useState(null)
  const [showAlerts, setShowAlerts] = useState(false)

  useEffect(() => {
    if (saved.data) setMarks(Object.fromEntries(saved.data.map((r) => [r.student_id, r.status])))
  }, [saved.data])
  // Clear the "saved" confirmation only when the teacher moves to another date, not when the sheet refreshes after saving.
  useEffect(() => { setDone(null) }, [date])

  const students = roster.data || []
  const tally = useMemo(() => {
    const t = { present: 0, absent: 0, late: 0, leave: 0 }
    Object.values(marks).forEach((s) => { t[s] += 1 })
    return t
  }, [marks])
  const unmarked = students.length - Object.keys(marks).length

  const { busy, error, submit } = useSubmit(async () => {
    const records = students.filter((s) => marks[s.id]).map((s) => ({ student_id: s.id, status: marks[s.id] }))
    await api.post('/attendance/mark', { batch_id: batch.id, on_date: date, records })
    setDone(`Saved attendance for ${records.length} ${records.length === 1 ? 'student' : 'students'} on ${fmtDate(date)}.`)
    saved.reload()
  })

  return (
    <div className="grid-gap">
      <div className="toolbar">
        <Field label="Date">
          <input type="date" max={todayISO()} value={date} onChange={(e) => e.target.value && setDate(e.target.value)} />
        </Field>
        <Button variant="secondary" disabled={!students.length}
                onClick={() => setMarks(Object.fromEntries(students.map((s) => [s.id, 'present'])))}>
          Mark everyone present
        </Button>
      </div>
      <ErrorNote error={roster.error || saved.error} onRetry={() => { roster.reload(); saved.reload() }} />
      {roster.loading && !roster.data && <Loading />}
      {roster.data && students.length === 0 && <Empty title="No students in this batch">Enroll students from the Students tab first.</Empty>}
      {students.length > 0 && (
        <>
          <ol className="register" aria-label={`Roll call for ${fmtDate(date)}`}>
            {students.map((s, i) => (
              <li key={s.id}>
                <span className="roll-no" aria-hidden="true">{i + 1}</span>
                <span className="roll-name">{s.full_name}<span className="roll-adm">{s.admission_no}</span></span>
                <div className="marks" role="group" aria-label={`Attendance for ${s.full_name}`}>
                  {STATUSES.map(([key, label]) => (
                    <button key={key} type="button" className="mark-btn" data-s={key} aria-pressed={marks[s.id] === key}
                            onClick={() => setMarks({ ...marks, [s.id]: key })}>{label}</button>
                  ))}
                </div>
              </li>
            ))}
          </ol>
          <div className="save-bar">
            <div className="tally" aria-live="polite">
              <span><b>{tally.present}</b> present</span>
              <span><b>{tally.absent}</b> absent</span>
              <span><b>{tally.late}</b> late</span>
              <span><b>{tally.leave}</b> on leave</span>
              {unmarked > 0 && <span><b>{unmarked}</b> not marked</span>}
            </div>
            <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
              {(tally.absent > 0 || tally.late > 0) && (
                <button
                  type="button"
                  className="btn btn-secondary"
                  onClick={() => setShowAlerts(true)}
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '6px',
                    color: '#10b981',
                    borderColor: '#10b981',
                    fontSize: '0.82rem',
                  }}
                  title="Preview & Send WhatsApp Alerts to Absent/Late Students"
                >
                  <Icon name="whatsapp" size={15} />
                  <span>WhatsApp Alerts ({tally.absent + tally.late})</span>
                </button>
              )}
              <Button busy={busy} onClick={submit} disabled={Object.keys(marks).length === 0}>
                Save attendance
              </Button>
            </div>
          </div>
          {done && (
            <div
              className="note note-ok"
              style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '8px' }}
              role="status"
            >
              <span>{done}</span>
              {(tally.absent > 0 || tally.late > 0) && (
                <button
                  type="button"
                  className="btn btn-secondary"
                  onClick={() => setShowAlerts(true)}
                  style={{
                    padding: '4px 12px',
                    fontSize: '0.80rem',
                    color: '#047857',
                    borderColor: '#a7f3d0',
                    background: '#f0fdf4',
                    fontWeight: 600,
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '6px',
                  }}
                >
                  <Icon name="whatsapp" size={15} />
                  <span>📲 WhatsApp & SMS Alerts ({tally.absent + tally.late})</span>
                </button>
              )}
            </div>
          )}
          <ErrorNote error={error} />

          {showAlerts && (
            <AttendanceAlertsModal
              batchId={batch.id}
              date={date}
              onClose={() => setShowAlerts(false)}
            />
          )}
        </>
      )}
    </div>
  )
}

function Roster({ batch, canEdit }) {
  const { data, error, loading, reload } = useAsync(() => api.get(`/batches/${batch.id}/students`), [batch.id])
  const all = useAsync(() => (canEdit ? api.get('/students', { branch_id: batch.branch_id, limit: 500 }) : Promise.resolve([])), [batch.branch_id, canEdit])
  const [pick, setPick] = useState('')
  const enrolled = new Set((data || []).map((s) => s.id))
  const options = (all.data || []).filter((s) => s.is_active && !enrolled.has(s.id))
  const add = useSubmit(async () => {
    await api.post(`/batches/${batch.id}/students`, { student_id: Number(pick) })
    setPick('')
    reload()
  })
  const remove = async (s) => {
    if (!window.confirm(`Remove ${s.full_name} from this batch? Their past attendance is kept.`)) return
    await api.del(`/batches/${batch.id}/students/${s.id}`)
    reload()
  }

  return (
    <div className="grid-gap">
      {canEdit && (
        <form className="toolbar" onSubmit={add.submit}>
          <select aria-label="Student to enroll" value={pick} onChange={(e) => setPick(e.target.value)} style={{ flex: '1 1 220px', width: 'auto' }}>
            <option value="">Choose a student to enroll</option>
            {options.map((s) => <option key={s.id} value={s.id}>{s.full_name} ({s.admission_no})</option>)}
          </select>
          <Button type="submit" busy={add.busy} disabled={!pick}>Enroll</Button>
        </form>
      )}
      <ErrorNote error={error || add.error} onRetry={reload} />
      {loading && !data && <Loading />}
      {data && data.length === 0 && <Empty title="No students enrolled">{canEdit ? 'Pick a student above to enroll them.' : 'Your branch admin enrolls students.'}</Empty>}
      {data && data.length > 0 && (
        <ul className="rows">
          {data.map((s) => (
            <li key={s.id}>
              <div className="row-main">
                <span className="row-title">{s.full_name}</span>
                <span className="row-sub">{s.admission_no}{s.guardian_phone && `, guardian ${s.guardian_phone}`}</span>
              </div>
              {canEdit && <button className="link" onClick={() => remove(s)}>Remove</button>}
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}

function BatchFees({ batch }) {
  const [f, setF] = useState({ title: '', due_date: '', amount: '' })
  const [result, setResult] = useState(null)
  const { busy, error, submit } = useSubmit(async () => {
    const r = await api.post('/fees/invoices/bulk', {
      batch_id: batch.id, title: f.title, due_date: f.due_date, amount: f.amount ? Number(f.amount) : undefined,
    })
    setResult(r)
  })
  return (
    <form className="panel" onSubmit={submit}>
      <h2>Bill the whole batch</h2>
      <p className="muted">Creates one invoice per enrolled student. Running it again with the same title skips students who are already billed.</p>
      <div className="form-grid two">
        <Field label="Invoice title"><input required placeholder="November 2026 fee" value={f.title} onChange={(e) => setF({ ...f, title: e.target.value })} /></Field>
        <Field label="Due date"><input type="date" required value={f.due_date} onChange={(e) => setF({ ...f, due_date: e.target.value })} /></Field>
      </div>
      <Field label="Amount per student (₹)" hint={batch.fee_amount ? `Leave empty to use the batch fee, ${inr(batch.fee_amount)}.` : 'This batch has no fee set, so enter an amount.'}>
        <input type="number" min="1" required={!batch.fee_amount} value={f.amount} onChange={(e) => setF({ ...f, amount: e.target.value })} />
      </Field>
      <ErrorNote error={error} />
      {result && (
        <div className="note note-ok" role="status">
          Billed {result.created} {result.created === 1 ? 'student' : 'students'} {inr(result.amount)} each.
          {result.skipped > 0 && ` ${result.skipped} already had this invoice.`}
        </div>
      )}
      <div><Button type="submit" busy={busy}>Create invoices</Button></div>
    </form>
  )
}

export default function BatchDetail() {
  const { id } = useParams()
  const { isAdmin } = useAuth()
  const { data: batch, error, loading, reload } = useAsync(() => api.get(`/batches/${id}`), [id])
  const [tab, setTab] = useState('attendance')

  if (loading && !batch) return <Loading />
  if (error) return <><ErrorNote error={error} onRetry={reload} /><Link to="/batches">Back to batches</Link></>

  const tabs = [['attendance', 'Attendance'], ['students', 'Students'], ...(isAdmin ? [['fees', 'Fees']] : [])]
  return (
    <>
      <PageHead title={batch.name}
                sub={[batch.subject, batch.class_level && `Class ${batch.class_level}`, batch.faculty_name, batch.schedule].filter(Boolean).join(', ')} />
      <div className="tabs" role="tablist">
        {tabs.map(([key, label]) => (
          <button key={key} role="tab" aria-selected={tab === key} onClick={() => setTab(key)}>{label}</button>
        ))}
      </div>
      {tab === 'attendance' && <AttendanceSheet batch={batch} />}
      {tab === 'students' && <Roster batch={batch} canEdit={isAdmin} />}
      {tab === 'fees' && isAdmin && <BatchFees batch={batch} />}
    </>
  )
}
