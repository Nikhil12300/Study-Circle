import { useState } from 'react'
import { useAuth } from '../auth.jsx'
import { Button, ErrorNote, Field, useSubmit } from '../ui.jsx'

const DEMO = [
  ['Central admin', 'admin@studycircle.in', 'Admin@123'],
  ['Surat admin', 'srt.admin@studycircle.in', 'Welcome@123'],
  ['Faculty', 'srt.f1@studycircle.in', 'Welcome@123'],
  ['Student', 'srt.s01@studycircle.in', 'Welcome@123'],
]

export default function Login() {
  const { login } = useAuth()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const { busy, error, submit } = useSubmit(() => login(email.trim(), password))

  return (
    <div className="login">
      <section className="login-hero">
        <h1>Study Circle</h1>
        <p>Attendance, fees and batches for every branch, in one place.</p>
      </section>
      <section className="login-card">
        <h2>Sign in</h2>
        <form className="form-grid" onSubmit={submit}>
          <Field label="Email">
            <input type="email" autoComplete="username" required value={email} onChange={(e) => setEmail(e.target.value)} />
          </Field>
          <Field label="Password">
            <input type="password" autoComplete="current-password" required value={password} onChange={(e) => setPassword(e.target.value)} />
          </Field>
          <ErrorNote error={error} />
          <Button type="submit" busy={busy}>Sign in</Button>
        </form>
        {import.meta.env.DEV && (
          <div className="demo">
            <p className="muted">Demo accounts (development only)</p>
            <div className="chips">
              {DEMO.map(([label, e, p]) => (
                <button key={e} type="button" className="chip" onClick={() => { setEmail(e); setPassword(p) }}>{label}</button>
              ))}
            </div>
          </div>
        )}
      </section>
    </div>
  )
}
