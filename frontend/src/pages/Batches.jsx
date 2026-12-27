import { useState } from 'react'
import { Link } from 'react-router-dom'
import { api } from '../api.js'
import { useAuth } from '../auth.jsx'
import { Badge, Button, Empty, ErrorNote, Field, Icon, Loading, Modal, PageHead, inr, useAsync, useSubmit } from '../ui.jsx'
import { BranchSelect, CLASS_LEVELS } from './Students.jsx'
import { AttendanceAlertsModal } from '../components/AttendanceAlertsModal.jsx'
import { WeeklyDigestModal } from '../components/WeeklyDigestModal.jsx'
import { ACADEMIC_OFFERINGS } from '../academicConfig.js'

function BatchForm({ onDone, onClose }) {
  const { isSuper, scope } = useAuth()
  const [f, setF] = useState({ name: '', class_level: '', subject: '', faculty_id: '', schedule: '', fee_amount: '', branch_id: scope })
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value })
  const branchForFaculty = isSuper ? f.branch_id : undefined
  const faculty = useAsync(
    () => (isSuper && !f.branch_id ? Promise.resolve([]) : api.get('/faculty', { branch_id: branchForFaculty, limit: 500 })),
    [isSuper, f.branch_id])
  const { busy, error, submit } = useSubmit(async () => {
    await api.post('/batches', {
      name: f.name, class_level: f.class_level, subject: f.subject, schedule: f.schedule,
      faculty_id: f.faculty_id ? Number(f.faculty_id) : null,
      fee_amount: Number(f.fee_amount || 0), branch_id: isSuper ? f.branch_id : undefined,
    })
    onDone()
  })
  return (
    <form className="form-grid" onSubmit={submit}>
      {isSuper && <BranchSelect value={f.branch_id} onChange={(v) => setF({ ...f, branch_id: v, faculty_id: '' })} />}
      <Field label="Batch name"><input required placeholder="Class 10 Science, morning" value={f.name} onChange={set('name')} /></Field>
      <div className="form-grid two">
        <Field label="Class">
          <select value={f.class_level} onChange={set('class_level')}>
            <option value="">Not set</option>
            {CLASS_LEVELS.map((c) => <option key={c} value={c}>Class {c}</option>)}
          </select>
        </Field>
        <Field label="Subject">
          <select
            value={f.subject}
            onChange={set('subject')}
          >
            <option value="">Select Official Subject</option>
            {(!f.class_level || f.class_level === '9' || f.class_level === '10') && (
              <optgroup label="9th & 10th Standard Subjects">
                {ACADEMIC_OFFERINGS.secondary.subjects.map((s) => (
                  <option key={`sec-${s}`} value={s}>{s}</option>
                ))}
              </optgroup>
            )}
            {(!f.class_level || f.class_level === '11' || f.class_level === '12') && (
              <>
                <optgroup label="11th & 12th Science Stream">
                  {ACADEMIC_OFFERINGS.science.subjects.map((s) => (
                    <option key={`sci-${s}`} value={s}>{s}</option>
                  ))}
                </optgroup>
                <optgroup label="11th & 12th Commerce Stream">
                  {ACADEMIC_OFFERINGS.commerce.subjects.map((s) => (
                    <option key={`comm-${s}`} value={s}>{s}</option>
                  ))}
                </optgroup>
              </>
            )}
            <option value="Science & Mathematics">Science & Mathematics (Combined)</option>
          </select>
        </Field>
        <Field label="Faculty">
          <select value={f.faculty_id} onChange={set('faculty_id')}>
            <option value="">Assign later</option>
            {(faculty.data || []).filter((p) => p.is_active).map((p) => <option key={p.id} value={p.id}>{p.full_name}</option>)}
          </select>
        </Field>
        <Field label="Monthly fee (₹)"><input type="number" min="0" value={f.fee_amount} onChange={set('fee_amount')} /></Field>
      </div>
      <Field label="Schedule"><input placeholder="Mon, Wed, Fri 5:00 to 6:30 PM" value={f.schedule} onChange={set('schedule')} /></Field>
      <ErrorNote error={error} />
      <div className="modal-actions">
        <Button type="button" variant="secondary" onClick={onClose}>Cancel</Button>
        <Button type="submit" busy={busy}>Create batch</Button>
      </div>
    </form>
  )
}

export default function Batches() {
  const { user, isAdmin, scope } = useAuth()
  const [adding, setAdding] = useState(false)
  const [showRollCallAlerts, setShowRollCallAlerts] = useState(false)
  const [digestBatchId, setDigestBatchId] = useState(null)
  const [showWeeklyDigests, setShowWeeklyDigests] = useState(false)
  const { data, error, loading, reload } = useAsync(() => api.get('/batches', { branch_id: scope }), [scope])

  return (
    <>
      <PageHead
        title={isAdmin ? 'Batches & Roll Call' : 'My Batches & Roll Call'}
        sub={isAdmin ? 'Batch schedules, student enrollment, and daily attendance roll call.' : `Open a batch to take attendance, ${user.full_name.split(' ')[0]}.`}
        actions={
          <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
            <Button variant="secondary" onClick={() => setShowWeeklyDigests(true)}>
              <Icon name="award" size={15} />
              <span>Weekly Digests</span>
            </Button>
            {isAdmin && (
              <Button variant="secondary" onClick={() => setShowRollCallAlerts(true)}>
                <Icon name="whatsapp" size={15} />
                <span>Attendance & Defaulters Gateway</span>
              </Button>
            )}
            {isAdmin && <Button onClick={() => setAdding(true)}>New batch</Button>}
          </div>
        }
      />
      <ErrorNote error={error} onRetry={reload} />
      {loading && !data && <Loading />}
      {data && data.length === 0 && (
        <Empty title={isAdmin ? 'No batches yet' : 'No batches assigned'}>
          {isAdmin ? 'Create a batch, then enroll students in it.' : 'Ask your branch admin to assign you to a batch.'}
        </Empty>
      )}
      {data && data.length > 0 && (
        <ul className="rows">
          {data.map((b) => (
            <li key={b.id}>
              <div className="quick-action-icon icon-blue" style={{ width: '42px', height: '42px' }}>
                <Icon name="book" size={20} />
              </div>
              <div className="row-main">
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                  <span className="row-title">
                    <Link to={`/batches/${b.id}`}>{b.name}</Link>
                  </span>
                  {b.class_level && <span className="badge badge-neutral" style={{ fontSize: '0.74rem' }}>Class {b.class_level}</span>}
                  {b.subject && <span className="badge badge-neutral" style={{ fontSize: '0.74rem' }}>{b.subject}</span>}
                  {!b.is_active && <Badge kind="inactive" />}
                </div>
                <span className="row-sub">
                  <span>Instructor: <strong>{b.faculty_name || 'Not assigned'}</strong></span>
                  {b.schedule && (
                    <>
                      <span>•</span>
                      <span>🕒 {b.schedule}</span>
                    </>
                  )}
                </span>
              </div>
              <div className="row-side">
                <span className="badge badge-ok" style={{ fontSize: '0.8rem', padding: '3px 9px' }}>
                  {b.student_count} {b.student_count === 1 ? 'student' : 'students'}
                </span>
                {isAdmin && b.fee_amount > 0 && <span className="row-sub">{inr(b.fee_amount)} / month</span>}
                <Link to={`/batches/${b.id}`} className="btn btn-secondary" style={{ padding: '4px 10px', minHeight: '30px', fontSize: '0.8rem' }}>
                  Roll Call →
                </Link>
                <button
                  type="button"
                  className="btn btn-secondary"
                  title="Weekly Digest"
                  onClick={() => {
                    setDigestBatchId(b.id)
                    setShowWeeklyDigests(true)
                  }}
                  style={{ padding: '4px 8px', minHeight: '30px', fontSize: '0.8rem' }}
                >
                  <Icon name="award" size={14} />
                </button>
              </div>
            </li>
          ))}
        </ul>
      )}
      {adding && (
        <Modal title="New batch" onClose={() => setAdding(false)}>
          <BatchForm onClose={() => setAdding(false)} onDone={() => { setAdding(false); reload() }} />
        </Modal>
      )}
      {showRollCallAlerts && (
        <AttendanceAlertsModal
          branchId={scope}
          date={new Date().toLocaleDateString('sv-SE')}
          onClose={() => setShowRollCallAlerts(false)}
        />
      )}
      {showWeeklyDigests && (
        <WeeklyDigestModal
          initialBatchId={digestBatchId}
          branchId={scope}
          onClose={() => {
            setShowWeeklyDigests(false)
            setDigestBatchId(null)
          }}
        />
      )}
    </>
  )
}
