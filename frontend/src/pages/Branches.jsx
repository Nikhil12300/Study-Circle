import { useState } from 'react'
import { api } from '../api.js'
import { useAuth } from '../auth.jsx'
import { Badge, Button, Empty, ErrorNote, Field, Loading, Modal, PageHead, useAsync, useSubmit } from '../ui.jsx'

function BranchForm({ onDone, onClose }) {
  const [f, setF] = useState({ code: '', name: '', city: '', address: '', phone: '', admin_name: '', admin_email: '', admin_password: '' })
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value })
  const { busy, error, submit } = useSubmit(async () => {
    const b = await api.post('/branches', { code: f.code, name: f.name, city: f.city, address: f.address, phone: f.phone })
    if (f.admin_email) {
      await api.post(`/branches/${b.id}/admins`, { email: f.admin_email, password: f.admin_password, full_name: f.admin_name })
    }
    onDone()
  })
  return (
    <form className="form-grid" onSubmit={submit}>
      <div className="form-grid two">
        <Field label="Branch name"><input required value={f.name} onChange={set('name')} /></Field>
        <Field label="Short code" hint="2–10 letters, used in admission numbers"><input required maxLength={10} value={f.code} onChange={set('code')} /></Field>
        <Field label="City"><input required value={f.city} onChange={set('city')} /></Field>
        <Field label="Phone"><input value={f.phone} onChange={set('phone')} /></Field>
      </div>
      <Field label="Address"><input value={f.address} onChange={set('address')} /></Field>
      <h3>Branch admin (optional)</h3>
      <div className="form-grid two">
        <Field label="Full name"><input value={f.admin_name} onChange={set('admin_name')} required={!!f.admin_email} /></Field>
        <Field label="Email"><input type="email" value={f.admin_email} onChange={set('admin_email')} /></Field>
      </div>
      <Field label="Temporary password" hint="At least 8 characters"><input type="password" minLength={8} value={f.admin_password} onChange={set('admin_password')} required={!!f.admin_email} /></Field>
      <ErrorNote error={error} />
      <div className="modal-actions">
        <Button type="button" variant="secondary" onClick={onClose}>Cancel</Button>
        <Button type="submit" busy={busy}>Create branch</Button>
      </div>
    </form>
  )
}

export default function Branches() {
  const { reloadBranches, setBranchFilter } = useAuth()
  const { data, error, loading, reload } = useAsync(() => api.get('/branches'), [])
  const [adding, setAdding] = useState(false)

  const toggle = async (b) => {
    if (b.is_active && !window.confirm(`Deactivate ${b.name}? Nobody in this branch will be able to sign in.`)) return
    await api.patch(`/branches/${b.id}`, { is_active: !b.is_active })
    reload()
    reloadBranches()
  }

  return (
    <>
      <PageHead title="Branches" sub="Each branch has its own students, faculty, batches, attendance and fees."
                actions={<Button onClick={() => setAdding(true)}>Add branch</Button>} />
      <ErrorNote error={error} onRetry={reload} />
      {loading && !data && <Loading />}
      {data && data.length === 0 && <Empty title="No branches yet">Add the first branch to get started.</Empty>}
      {data && data.length > 0 && (
        <ul className="rows">
          {data.map((b) => (
            <li key={b.id}>
              <div className="row-main">
                <span className="row-title">{b.name} <span className="muted">({b.code})</span></span>
                <span className="row-sub">{[b.address, b.phone].filter(Boolean).join(', ') || b.city}</span>
              </div>
              <div className="row-side">
                <Badge kind={b.is_active ? 'active' : 'inactive'} />
                <span>
                  <button className="link" onClick={() => setBranchFilter(b.id)}>View</button>
                  <button className="link" onClick={() => toggle(b)}>{b.is_active ? 'Deactivate' : 'Reactivate'}</button>
                </span>
              </div>
            </li>
          ))}
        </ul>
      )}
      {adding && (
        <Modal title="Add branch" onClose={() => setAdding(false)}>
          <BranchForm onClose={() => setAdding(false)} onDone={() => { setAdding(false); reload(); reloadBranches() }} />
        </Modal>
      )}
    </>
  )
}
