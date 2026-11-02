import { useState } from 'react'
import { api } from '../api.js'
import { useAuth } from '../auth.jsx'
import { Badge, Button, Empty, ErrorNote, Field, Loading, Modal, PageHead, useAsync, useDebounced, useSubmit } from '../ui.jsx'
import { BranchSelect } from './Students.jsx'

function FacultyForm({ onDone, onClose }) {
  const { isSuper, scope } = useAuth()
  const [f, setF] = useState({ full_name: '', email: '', password: '', phone: '', subjects: '', qualification: '', branch_id: scope })
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value })
  const { busy, error, submit } = useSubmit(async () => {
    await api.post('/faculty', { ...f, branch_id: isSuper ? f.branch_id : undefined })
    onDone()
  })
  return (
    <form className="form-grid" onSubmit={submit}>
      {isSuper && <BranchSelect value={f.branch_id} onChange={(v) => setF({ ...f, branch_id: v })} />}
      <div className="form-grid two">
        <Field label="Full name"><input required value={f.full_name} onChange={set('full_name')} /></Field>
        <Field label="Subjects"><input placeholder="Mathematics, Physics" value={f.subjects} onChange={set('subjects')} /></Field>
        <Field label="Email (used to sign in)"><input type="email" required value={f.email} onChange={set('email')} /></Field>
        <Field label="Temporary password" hint="At least 8 characters"><input type="password" minLength={8} required value={f.password} onChange={set('password')} /></Field>
        <Field label="Phone"><input value={f.phone} onChange={set('phone')} /></Field>
        <Field label="Qualification"><input value={f.qualification} onChange={set('qualification')} /></Field>
      </div>
      <ErrorNote error={error} />
      <div className="modal-actions">
        <Button type="button" variant="secondary" onClick={onClose}>Cancel</Button>
        <Button type="submit" busy={busy}>Add faculty</Button>
      </div>
    </form>
  )
}

export default function Faculty() {
  const { isSuper, scope, branches } = useAuth()
  const [q, setQ] = useState('')
  const [adding, setAdding] = useState(false)
  const dq = useDebounced(q)
  const { data, error, loading, reload } = useAsync(() => api.get('/faculty', { branch_id: scope, q: dq, limit: 500 }), [scope, dq])
  const branchName = (id) => branches.find((b) => b.id === id)?.code

  const toggle = async (p) => {
    if (p.is_active && !window.confirm(`Deactivate ${p.full_name}? They will no longer be able to sign in.`)) return
    await api.patch(`/faculty/${p.id}`, { is_active: !p.is_active })
    reload()
  }

  return (
    <>
      <PageHead title="Faculty" sub={data ? `${data.length} shown` : undefined} actions={<Button onClick={() => setAdding(true)}>Add faculty</Button>} />
      <div className="toolbar">
        <input type="search" placeholder="Search name or subject" aria-label="Search faculty" value={q} onChange={(e) => setQ(e.target.value)} />
      </div>
      <ErrorNote error={error} onRetry={reload} />
      {loading && !data && <Loading />}
      {data && data.length === 0 && <Empty title="No faculty found">Add a faculty member, then assign them to a batch.</Empty>}
      {data && data.length > 0 && (
        <ul className="rows">
          {data.map((p) => (
            <li key={p.id}>
              <div className="row-main">
                <span className="row-title">{p.full_name}</span>
                <span className="row-sub">{p.employee_code}{p.subjects && `, ${p.subjects}`}{isSuper && !scope && `, ${branchName(p.branch_id) || ''}`}</span>
                <span className="row-sub">{[p.email, p.phone].filter(Boolean).join(', ')}</span>
              </div>
              <div className="row-side">
                {!p.is_active && <Badge kind="inactive" />}
                <button className="link" onClick={() => toggle(p)}>{p.is_active ? 'Deactivate' : 'Reactivate'}</button>
              </div>
            </li>
          ))}
        </ul>
      )}
      {adding && (
        <Modal title="Add faculty" onClose={() => setAdding(false)}>
          <FacultyForm onClose={() => setAdding(false)} onDone={() => { setAdding(false); reload() }} />
        </Modal>
      )}
    </>
  )
}
