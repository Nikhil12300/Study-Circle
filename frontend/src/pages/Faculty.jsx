import { useState } from 'react'
import { api } from '../api.js'
import { useAuth } from '../auth.jsx'
import { Avatar, Badge, Button, Empty, ErrorNote, Field, Loading, Modal, PageHead, useAsync, useDebounced, useSubmit } from '../ui.jsx'
import { BranchSelect } from './Students.jsx'
import { OFFICIAL_FACULTIES } from '../academicConfig.js'

function FacultyForm({ onDone, onClose }) {
  const { isSuper, scope } = useAuth()
  const [f, setF] = useState({ full_name: '', email: '', password: '', phone: '', subjects: '', qualification: '', branch_id: scope })
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value })
  const { busy, error, submit } = useSubmit(async () => {
    await api.post('/faculty', { ...f, branch_id: isSuper ? f.branch_id : undefined })
    onDone()
  })

  const handleSelectOfficial = (e) => {
    const found = OFFICIAL_FACULTIES.find((fac) => String(fac.id) === e.target.value)
    if (found) {
      const slug = found.name.toLowerCase().replace(/[^a-z]/g, '')
      setF((prev) => ({
        ...prev,
        full_name: found.name,
        subjects: found.subjects,
        qualification: found.qualification,
        email: prev.email || `${slug}@studycircle.in`,
      }))
    }
  }

  return (
    <form className="form-grid" onSubmit={submit}>
      <Field label="⚡ Quick Select Official Study Circle Faculty" hint="Pre-fill profile for official institute faculty">
        <select onChange={handleSelectOfficial} defaultValue="">
          <option value="">-- Choose from Official Faculty Roster --</option>
          {OFFICIAL_FACULTIES.map((fac) => (
            <option key={fac.id} value={fac.id}>
              {fac.name} — {fac.subjects} ({fac.stream})
            </option>
          ))}
        </select>
      </Field>

      {isSuper && <BranchSelect value={f.branch_id} onChange={(v) => setF({ ...f, branch_id: v })} />}
      <div className="form-grid two">
        <Field label="Full name"><input required value={f.full_name} onChange={set('full_name')} placeholder="e.g. Sahil Sir" /></Field>
        <Field label="Subjects"><input placeholder="e.g. Accountancy" required value={f.subjects} onChange={set('subjects')} /></Field>
        <Field label="Email (used to sign in)"><input type="email" required value={f.email} onChange={set('email')} placeholder="sahil@studycircle.in" /></Field>
        <Field label="Temporary password" hint="At least 8 characters"><input type="password" minLength={8} required value={f.password} onChange={set('password')} defaultValue="Welcome@123" /></Field>
        <Field label="Phone"><input value={f.phone} onChange={set('phone')} placeholder="+91 98250 12345" /></Field>
        <Field label="Qualification"><input value={f.qualification} onChange={set('qualification')} placeholder="e.g. M.Com, CA-Inter" /></Field>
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
  const [streamFilter, setStreamFilter] = useState('all')
  const [adding, setAdding] = useState(false)
  const dq = useDebounced(q)
  const { data, error, loading, reload } = useAsync(() => api.get('/faculty', { branch_id: scope, q: dq, limit: 500 }), [scope, dq])
  const branchName = (id) => branches.find((b) => b.id === id)?.code

  const toggle = async (p) => {
    if (p.is_active && !window.confirm(`Deactivate ${p.full_name}? They will no longer be able to sign in.`)) return
    await api.patch(`/faculty/${p.id}`, { is_active: !p.is_active })
    reload()
  }

  // Filter by stream
  const filteredData = (data || []).filter((p) => {
    if (streamFilter === 'all') return true
    const subs = (p.subjects || '').toLowerCase()
    if (streamFilter === 'commerce') {
      return subs.includes('account') || subs.includes('eco') || subs.includes('business') || subs.includes('entrepreneur') || subs.includes('stat')
    }
    if (streamFilter === 'science') {
      return subs.includes('physic') || subs.includes('chem') || subs.includes('bio') || subs.includes('math')
    }
    if (streamFilter === 'secondary') {
      return subs.includes('english') || subs.includes('hindi') || subs.includes('social') || subs.includes('science & math')
    }
    return true
  })

  return (
    <>
      <PageHead
        title="Faculty & Subject Specialists"
        sub={data ? `${filteredData.length} of ${data.length} faculty shown` : undefined}
        actions={<Button onClick={() => setAdding(true)}>+ Add Faculty Member</Button>}
      />

      {/* Official Study Circle Faculty Roster Quick Reference Banner */}
      <div
        className="panel"
        style={{
          background: 'linear-gradient(135deg, #f8fafc 0%, #f1f5f9 100%)',
          border: '1px solid #cbd5e1',
          padding: '14px 18px',
          marginBottom: '16px',
        }}
      >
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '8px', marginBottom: '8px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <span style={{ fontSize: '1.2rem' }}>👨‍🏫</span>
            <strong style={{ fontSize: '0.92rem', color: '#0f172a' }}>
              Study Circle Official Faculty Roster (16 Subject Specialists)
            </strong>
          </div>
          <span className="badge badge-primary" style={{ fontSize: '0.74rem' }}>
            CBSE 9th–12th Surat Campus
          </span>
        </div>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px', fontSize: '0.78rem' }}>
          {OFFICIAL_FACULTIES.map((fac) => (
            <span
              key={fac.id}
              style={{
                background: '#ffffff',
                border: '1px solid #e2e8f0',
                borderRadius: '6px',
                padding: '3px 8px',
                color: '#334155',
                display: 'inline-flex',
                alignItems: 'center',
                gap: '4px',
              }}
            >
              <strong style={{ color: '#0f172a' }}>{fac.name}</strong>
              <span style={{ color: '#64748b' }}>({fac.subjects})</span>
            </span>
          ))}
        </div>
      </div>

      <div className="toolbar" style={{ display: 'flex', gap: '10px', flexWrap: 'wrap' }}>
        <input
          type="search"
          placeholder="Search faculty name or subject..."
          aria-label="Search faculty"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          style={{ flex: 1, minWidth: '220px' }}
        />
        <select
          aria-label="Filter by Stream"
          value={streamFilter}
          onChange={(e) => setStreamFilter(e.target.value)}
          style={{ width: 'auto' }}
        >
          <option value="all">All Departments ({data?.length || 0})</option>
          <option value="commerce">📊 Commerce (Accounts, Eco, BST, Ent.)</option>
          <option value="science">🔬 Science (Physics, Chemistry, Biology, Maths)</option>
          <option value="secondary">📚 Secondary & Languages (English, Hindi, S.S)</option>
        </select>
      </div>

      <ErrorNote error={error} onRetry={reload} />
      {loading && !data && <Loading />}
      {data && filteredData.length === 0 && (
        <Empty title="No faculty found">
          {streamFilter !== 'all' ? 'No faculty found in the selected department.' : 'Add a faculty member, then assign them to a batch.'}
        </Empty>
      )}

      {filteredData.length > 0 && (
        <ul className="rows">
          {filteredData.map((p) => (
            <li key={p.id}>
              <Avatar name={p.full_name} size={44} />
              <div className="row-main">
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                  <span className="row-title" style={{ fontSize: '1rem', fontWeight: 700 }}>{p.full_name}</span>
                  {p.subjects && (
                    <span className="badge badge-accent" style={{ fontSize: '0.76rem', fontWeight: 650 }}>
                      {p.subjects}
                    </span>
                  )}
                  {isSuper && !scope && (
                    <span className="badge badge-neutral" style={{ fontSize: '0.74rem' }}>
                      {branchName(p.branch_id)}
                    </span>
                  )}
                </div>
                <span className="row-sub">
                  <span style={{ fontWeight: 650, color: 'var(--text-secondary)' }}>{p.employee_code}</span>
                  <span>•</span>
                  <span>{p.email}</span>
                  {p.phone && <span>• 📞 {p.phone}</span>}
                </span>
                {p.qualification && (
                  <span className="row-sub" style={{ fontSize: '0.8rem', color: '#475569' }}>
                    🎓 {p.qualification}
                  </span>
                )}
              </div>
              <div className="row-side">
                <Badge kind={p.is_active ? 'active' : 'inactive'} />
                <button className="link" onClick={() => toggle(p)} style={{ fontSize: '0.82rem' }}>
                  {p.is_active ? 'Deactivate' : 'Reactivate'}
                </button>
              </div>
            </li>
          ))}
        </ul>
      )}

      {adding && (
        <Modal title="Add Faculty Member" onClose={() => setAdding(false)}>
          <FacultyForm onClose={() => setAdding(false)} onDone={() => { setAdding(false); reload() }} />
        </Modal>
      )}
    </>
  )
}
