import { useState } from 'react'
import { api } from '../api.js'
import { useAuth } from '../auth.jsx'
import { Avatar, Badge, Button, Empty, ErrorNote, Field, Icon, Loading, Modal, PageHead, useAsync, useDebounced, useSubmit } from '../ui.jsx'
import { StudentReportCardModal } from '../components/StudentReportCardModal.jsx'

export const CLASS_LEVELS = ['9', '10', '11', '12']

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
  const [createParent, setCreateParent] = useState(true)
  const [f, setF] = useState({
    full_name: '',
    email: '',
    password: '',
    phone: '',
    class_level: '',
    guardian_name: '',
    guardian_phone: '',
    guardian_email: '',
    parent_password: '',
    branch_id: scope,
  })
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value })
  const { busy, error, submit } = useSubmit(async () => {
    const payload = {
      ...f,
      branch_id: isSuper ? f.branch_id : undefined,
      guardian_email: createParent && f.guardian_email ? f.guardian_email.trim() : undefined,
      parent_password: createParent && f.parent_password ? f.parent_password : (createParent && f.guardian_email ? 'Welcome@123' : undefined),
    }
    await api.post('/students', payload)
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
            {CLASS_LEVELS.map((c) => <option key={c} value={c}>Class {c}</option>)}
          </select>
        </Field>
        <Field label="Student email (Login ID)"><input type="email" required value={f.email} onChange={set('email')} /></Field>
        <Field label="Student password" hint="At least 8 characters"><input type="password" minLength={8} required value={f.password} onChange={set('password')} /></Field>
        <Field label="Student phone"><input value={f.phone} onChange={set('phone')} /></Field>
        <Field label="Guardian name"><input value={f.guardian_name} onChange={set('guardian_name')} /></Field>
      </div>
      <Field label="Guardian phone"><input value={f.guardian_phone} onChange={set('guardian_phone')} /></Field>

      {/* Separate Parent Credentials Option */}
      <div style={{ background: 'var(--panel-subtle)', borderRadius: '8px', padding: '12px 14px', border: '1px solid var(--border)' }}>
        <label style={{ display: 'flex', alignItems: 'center', gap: '8px', cursor: 'pointer', fontWeight: 650, fontSize: '0.88rem' }}>
          <input
            type="checkbox"
            checked={createParent}
            onChange={(e) => setCreateParent(e.target.checked)}
          />
          <span>Create separate login credentials for Parent / Guardian</span>
        </label>
        {createParent && (
          <div className="form-grid two" style={{ marginTop: '10px' }}>
            <Field label="Guardian Email (Parent Login ID)">
              <input
                type="email"
                value={f.guardian_email}
                onChange={set('guardian_email')}
                placeholder="e.g. parent@studycircle.in"
              />
            </Field>
            <Field label="Parent Password" hint="Defaults to Welcome@123 if blank">
              <input
                type="password"
                minLength={8}
                value={f.parent_password}
                onChange={set('parent_password')}
                placeholder="Welcome@123"
              />
            </Field>
          </div>
        )}
      </div>

      <ErrorNote error={error} />
      <div className="modal-actions">
        <Button type="button" variant="secondary" onClick={onClose}>Cancel</Button>
        <Button type="submit" busy={busy}>Add student</Button>
      </div>
    </form>
  )
}

function ParentCredentialsModal({ student, onClose, onDone }) {
  const [f, setF] = useState({
    guardian_email: student.parent_email || student.guardian_email || '',
    password: '',
    guardian_name: student.guardian_name || '',
    guardian_phone: student.guardian_phone || '',
  })
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value })
  const { busy, error, submit } = useSubmit(async () => {
    await api.post(`/students/${student.id}/parent-credentials`, f)
    onDone()
  })

  return (
    <Modal title={`Parent Credentials - ${student.full_name}`} onClose={onClose}>
      <form className="form-grid" onSubmit={submit}>
        <div style={{ background: 'var(--panel-subtle)', padding: '10px 14px', borderRadius: '8px', fontSize: '0.85rem' }}>
          <div><strong>Student:</strong> {student.full_name} ({student.admission_no})</div>
          {student.has_parent_account ? (
            <div style={{ color: '#10b981', marginTop: '4px' }}>
              ✓ Parent account is active ({student.parent_email}). You can reset the password or update guardian details below.
            </div>
          ) : (
            <div style={{ color: '#f59e0b', marginTop: '4px' }}>
              ⚠️ No separate parent account is currently linked. Create separate parent credentials below.
            </div>
          )}
        </div>

        <Field label="Guardian / Parent Email (Login ID)" hint="Separate email for parent portal">
          <input type="email" required value={f.guardian_email} onChange={set('guardian_email')} placeholder="parent@example.com" />
        </Field>
        <Field label="Parent Password" hint="At least 8 characters">
          <input type="password" minLength={8} required value={f.password} onChange={set('password')} placeholder="Enter new password" />
        </Field>
        <div className="form-grid two">
          <Field label="Guardian Name">
            <input value={f.guardian_name} onChange={set('guardian_name')} placeholder="e.g. Bhavin Patel" />
          </Field>
          <Field label="Guardian Phone">
            <input value={f.guardian_phone} onChange={set('guardian_phone')} placeholder="e.g. 98250 12345" />
          </Field>
        </div>

        <ErrorNote error={error} />

        <div className="modal-actions">
          <Button type="button" variant="secondary" onClick={onClose}>Cancel</Button>
          <Button type="submit" busy={busy}>
            {student.has_parent_account ? 'Update Parent Password' : 'Create Parent Account'}
          </Button>
        </div>
      </form>
    </Modal>
  )
}

export default function Students() {
  const { isAdmin, isSuper, scope, branches } = useAuth()
  const [q, setQ] = useState('')
  const [level, setLevel] = useState('')
  const [adding, setAdding] = useState(false)
  const [reportCardStudentId, setReportCardStudentId] = useState(null)
  const [managingParentStudent, setManagingParentStudent] = useState(null)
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
          {CLASS_LEVELS.map((c) => <option key={c} value={c}>Class {c}</option>)}
        </select>
      </div>
      <ErrorNote error={error} onRetry={reload} />
      {loading && !data && <Loading />}
      {data && data.length === 0 && <Empty title="No students found">{isAdmin ? 'Add a student or change the search.' : 'Students appear here once they are enrolled in your batches.'}</Empty>}
      {data && data.length > 0 && (
        <ul className="rows">
          {data.map((s) => (
            <li key={s.id}>
              <Avatar name={s.full_name} size={42} />
              <div className="row-main">
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                  <span className="row-title">{s.full_name}</span>
                  {s.class_level && <span className="badge badge-neutral" style={{ fontSize: '0.74rem' }}>Class {s.class_level}</span>}
                  {isSuper && !scope && <span className="badge badge-neutral" style={{ fontSize: '0.74rem' }}>{branchName(s.branch_id)}</span>}
                  {s.has_parent_account ? (
                    <span className="badge badge-primary" style={{ fontSize: '0.70rem' }} title={`Parent Account: ${s.parent_email}`}>
                      👨‍👩‍👧 Parent: {s.parent_email}
                    </span>
                  ) : (
                    <span className="badge badge-neutral" style={{ fontSize: '0.70rem', opacity: 0.8 }}>
                      No Parent Login
                    </span>
                  )}
                </div>
                <span className="row-sub">
                  <span style={{ fontWeight: 650, color: 'var(--text-secondary)' }}>{s.admission_no}</span>
                  <span>•</span>
                  <span>{s.email}</span>
                  {s.phone && (
                    <>
                      <span>•</span>
                      <span>📞 {s.phone}</span>
                    </>
                  )}
                </span>
                {s.guardian_phone && (
                  <span className="row-sub" style={{ fontSize: '0.8rem' }}>
                    Guardian: {s.guardian_name ? `${s.guardian_name} (${s.guardian_phone})` : s.guardian_phone}
                  </span>
                )}
              </div>
              <div className="row-side" style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: '6px' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap', justifyContent: 'flex-end' }}>
                  {isAdmin && (
                    <button
                      type="button"
                      className="chip"
                      onClick={() => setManagingParentStudent(s)}
                      style={{
                        fontSize: '0.74rem',
                        padding: '2px 8px',
                        color: 'var(--primary)',
                        borderColor: 'var(--border)',
                        background: 'var(--panel-subtle)',
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: '4px',
                        cursor: 'pointer',
                      }}
                      title="Manage separate Parent Portal login credentials"
                    >
                      <Icon name="user" size={13} />
                      <span>{s.has_parent_account ? 'Parent Login' : '+ Parent Account'}</span>
                    </button>
                  )}
                  <button
                    type="button"
                    className="chip"
                    onClick={() => setReportCardStudentId(s.id)}
                    style={{
                      fontSize: '0.74rem',
                      padding: '2px 8px',
                      color: 'var(--accent)',
                      borderColor: 'var(--border)',
                      background: 'var(--panel-subtle)',
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '4px',
                      cursor: 'pointer'
                    }}
                    title="View & Print Official CBSE Report Card"
                  >
                    <Icon name="award" size={13} />
                    <span>Report Card</span>
                  </button>
                  <Badge kind={s.is_active ? 'active' : 'inactive'} />
                </div>
                {isAdmin && (
                  <button className="link" onClick={() => toggle(s)} style={{ fontSize: '0.80rem' }}>
                    {s.is_active ? 'Deactivate' : 'Reactivate'}
                  </button>
                )}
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
      {managingParentStudent && (
        <ParentCredentialsModal
          student={managingParentStudent}
          onClose={() => setManagingParentStudent(null)}
          onDone={() => { setManagingParentStudent(null); reload() }}
        />
      )}
      {reportCardStudentId && (
        <StudentReportCardModal
          studentId={reportCardStudentId}
          onClose={() => setReportCardStudentId(null)}
        />
      )}
    </>
  )
}
