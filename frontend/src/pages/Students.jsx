import { useState } from 'react'
import { api } from '../api.js'
import { useAuth } from '../auth.jsx'
import { Badge, Button, Empty, ErrorNote, Field, Loading, Modal, PageHead, useAsync, useDebounced, useSubmit } from '../ui.jsx'

export const CLASS_LEVELS = ['6', '7', '8', '9', '10', '11', '12', 'Dropper', 'B.Sc.']

export function BranchSelect({ value, onChange }) {
  const { branches } = useAuth()
  return (
    <Field label="Branch">
      <select required value={value ?? ''} onChange={(e) => onChange(e.target.value ? Number(e.target.value) : undefined)}>
        <option value="">Choose a branch</option>
        {branches.filter((b) => b.is_active).map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
      </select>
    </Field>
  )
}

function StudentForm({ onDone, onClose }) {
  const { isSuper, scope } = useAuth()
  const [f, setF] = useState({ full_name: '', email: '', password: '', phone: '', class_level: '', guardian_name: '', guardian_phone: '', branch_id: scope })
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value })
  const { busy, error, submit } = useSubmit(async () => {
    await api.post('/students', { ...f, branch_id: isSuper ? f.branch_id : undefined })
    onDone()
  })
  return (
    <form className="form-grid" onSubmit={submit}>
      {isSuper && <BranchSelect value={f.branch_id} onChange={(v) => setF({ ...f, branch_id: v })} />}
      <div className="form-grid two">
        <Field label="Full name"><input required value={f.full_name} onChange={set('full_name')} /></Field>
        <Field label="Class">
          <select value={f.class_level} onChange={set('class_level')}>
            <option value="">Not set</option>
            {CLASS_LEVELS.map((c) => <option key={c}>{c}</option>)}
          </select>
        </Field>
        <Field label="Email (used to sign in)"><input type="email" required value={f.email} onChange={set('email')} /></Field>
        <Field label="Temporary password" hint="At least 8 characters"><input type="password" minLength={8} required value={f.password} onChange={set('password')} /></Field>
        <Field label="Student phone"><input value={f.phone} onChange={set('phone')} /></Field>
        <Field label="Guardian name"><input value={f.guardian_name} onChange={set('guardian_name')} /></Field>
      </div>
      <Field label="Guardian phone"><input value={f.guardian_phone} onChange={set('guardian_phone')} /></Field>
      <ErrorNote error={error} />
      <div className="modal-actions">
        <Button type="button" variant="secondary" onClick={onClose}>Cancel</Button>
        <Button type="submit" busy={busy}>Add student</Button>
      </div>
    </form>
  )
}

export default function Students() {
  const { isAdmin, isSuper, scope, branches } = useAuth()
  const [q, setQ] = useState('')
  const [level, setLevel] = useState('')
  const [adding, setAdding] = useState(false)
  const dq = useDebounced(q)
  const { data, error, loading, reload } = useAsync(
    () => api.get('/students', { branch_id: scope, q: dq, class_level: level, limit: 500 }), [scope, dq, level])
  const branchName = (id) => branches.find((b) => b.id === id)?.code

  const toggle = async (s) => {
    if (s.is_active && !window.confirm(`Deactivate ${s.full_name}? They will no longer be able to sign in.`)) return
    await api.patch(`/students/${s.id}`, { is_active: !s.is_active })
    reload()
  }

  return (
    <>
      <PageHead title="Students" sub={data ? `${data.length} shown` : undefined}
                actions={isAdmin && <Button onClick={() => setAdding(true)}>Add student</Button>} />
      <div className="toolbar">
        <input type="search" placeholder="Search name, email or admission number" aria-label="Search students" value={q} onChange={(e) => setQ(e.target.value)} />
        <select aria-label="Class" style={{ width: 'auto' }} value={level} onChange={(e) => setLevel(e.target.value)}>
          <option value="">All classes</option>
          {['6', '7', '8', '9', '10', '11', '12'].map((c) => <option key={c} value={c}>Class {c}</option>)}
        </select>
      </div>
      <ErrorNote error={error} onRetry={reload} />
      {loading && !data && <Loading />}
      {data && data.length === 0 && <Empty title="No students found">{isAdmin ? 'Add a student or change the search.' : 'Students appear here once they are enrolled in your batches.'}</Empty>}
      {data && data.length > 0 && (
        <ul className="rows">
          {data.map((s) => (
            <li key={s.id}>
              <div className="row-main">
                <span className="row-title">{s.full_name}</span>
                <span className="row-sub">{s.admission_no}{s.class_level && `, Class ${s.class_level}`}{isSuper && !scope && `, ${branchName(s.branch_id) || ''}`}</span>
                {s.guardian_phone && <span className="row-sub">Guardian {s.guardian_name && `${s.guardian_name}, `}{s.guardian_phone}</span>}
              </div>
              <div className="row-side">
                {!s.is_active && <Badge kind="inactive" />}
                {isAdmin && <button className="link" onClick={() => toggle(s)}>{s.is_active ? 'Deactivate' : 'Reactivate'}</button>}
              </div>
            </li>
          ))}
        </ul>
      )}
      {adding && (
        <Modal title="Add student" onClose={() => setAdding(false)}>
          <StudentForm onClose={() => setAdding(false)} onDone={() => { setAdding(false); reload() }} />
        </Modal>
      )}
    </>
  )
}
