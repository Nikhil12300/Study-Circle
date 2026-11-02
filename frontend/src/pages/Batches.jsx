import { useState } from 'react'
import { Link } from 'react-router-dom'
import { api } from '../api.js'
import { useAuth } from '../auth.jsx'
import { Badge, Button, Empty, ErrorNote, Field, Loading, Modal, PageHead, inr, useAsync, useSubmit } from '../ui.jsx'
import { BranchSelect, CLASS_LEVELS } from './Students.jsx'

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
            {CLASS_LEVELS.map((c) => <option key={c}>{c}</option>)}
          </select>
        </Field>
        <Field label="Subject"><input value={f.subject} onChange={set('subject')} /></Field>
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
  const { data, error, loading, reload } = useAsync(() => api.get('/batches', { branch_id: scope }), [scope])

  return (
    <>
      <PageHead title={isAdmin ? 'Batches' : 'My batches'}
                sub={isAdmin ? undefined : `Open a batch to take attendance, ${user.full_name.split(' ')[0]}.`}
                actions={isAdmin && <Button onClick={() => setAdding(true)}>New batch</Button>} />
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
              <div className="row-main">
                <span className="row-title"><Link to={`/batches/${b.id}`}>{b.name}</Link></span>
                <span className="row-sub">{[b.subject, b.class_level && `Class ${b.class_level}`, b.faculty_name].filter(Boolean).join(', ')}</span>
                {b.schedule && <span className="row-sub">{b.schedule}</span>}
              </div>
              <div className="row-side">
                <span className="amount">{b.student_count} {b.student_count === 1 ? 'student' : 'students'}</span>
                {isAdmin && b.fee_amount > 0 && <span className="row-sub">{inr(b.fee_amount)} a month</span>}
                {!b.is_active && <Badge kind="inactive" />}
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
    </>
  )
}
