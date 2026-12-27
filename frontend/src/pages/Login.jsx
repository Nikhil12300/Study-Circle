import { useState } from 'react'
import { useAuth } from '../auth.jsx'
import { api } from '../api.js'
import { Button, ErrorNote, Field, Icon, Modal, useSubmit } from '../ui.jsx'

const DEMO = [
  { role: 'Central Admin', desc: 'All 5 Branches & Surat HQ Analytics', email: 'admin@studycircle.in', pass: 'Admin@123', color: 'blue' },
  { role: 'City Light Admin', desc: 'Head Branch (9-10 & 11-12 Sci & Comm)', email: 'clt.admin@studycircle.in', pass: 'Welcome@123', color: 'green' },
  { role: 'Adajan Admin', desc: 'Adajan Campus (9-10 & 11-12 Comm)', email: 'adj.admin@studycircle.in', pass: 'Welcome@123', color: 'purple' },
  { role: 'Faculty Member', desc: 'Nikhil Sir (Maths & Science, City Light)', email: 'clt.f1@studycircle.in', pass: 'Welcome@123', color: 'blue' },
  { role: 'Enrolled Student', desc: 'Student Portal (Class 10 CBSE)', email: 'clt.s01@studycircle.in', pass: 'Welcome@123', color: 'amber' },
  { role: 'Registered Parent', desc: 'Parent Portal (Child Monitoring, Fees & PTM)', email: 'clt.p01@studycircle.in', pass: 'Welcome@123', color: 'cyan' },
]

export default function Login() {
  const { login } = useAuth()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [showForgot, setShowForgot] = useState(false)
  const [forgotEmail, setForgotEmail] = useState('')
  const [forgotMsg, setForgotMsg] = useState(null)

  const { busy, error, submit } = useSubmit(() => login(email.trim(), password))

  const handleForgotSubmit = async (e) => {
    e.preventDefault()
    try {
      const res = await api.post('/auth/forgot-password', { email: forgotEmail.trim() })
      setForgotMsg(res.message + (res.reset_token ? ` (Dev Token: ${res.reset_token.slice(0, 16)}…)` : ''))
    } catch (err) {
      setForgotMsg(err.message || 'Failed to process password reset request.')
    }
  }

  return (
    <div className="login-page">
      {/* NextOS Left Hero Showcase */}
      <section className="login-brand-panel">
        <div className="login-brand-header">
          <svg width="34" height="34" viewBox="0 0 512 512" fill="none" aria-hidden="true">
            <rect width="512" height="512" rx="120" fill="#1e293b" />
            <circle cx="256" cy="256" r="160" stroke="#3b82f6" strokeWidth="32" strokeDasharray="30 15" />
            <path d="M160 260l70 70 140-160" fill="none" stroke="#10b981" strokeWidth="44" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
          <span>Study Circle <span style={{ color: '#10b981' }}>ERP</span></span>
        </div>

        <div className="login-hero-copy">
          <span style={{ color: '#10b981', fontWeight: 750, fontSize: '0.85rem', textTransform: 'uppercase', letterSpacing: '0.08em' }}>
            Surat's Premier CBSE 9th–12th Coaching Network
          </span>
          <h1>Study Circle Coaching Institute ERP</h1>
          <p>
            Unified multi-branch platform across City Light (Head Branch), Adajan, J9, Vesu, and Katargam. Streamlined admissions, mobile roll call, and fee collections.
          </p>

          {/* Official Academic Curriculum Showcase */}
          <div style={{ background: 'rgba(255, 255, 255, 0.06)', borderRadius: '10px', padding: '14px 16px', margin: '16px 0', border: '1px solid rgba(255, 255, 255, 0.1)' }}>
            <div style={{ fontSize: '0.76rem', fontWeight: 800, textTransform: 'uppercase', color: '#38bdf8', letterSpacing: '0.05em', marginBottom: '8px' }}>
              Official Academic Offerings & CBSE Curriculum
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', fontSize: '0.82rem' }}>
              <div>
                <span style={{ color: '#f8fafc', fontWeight: 700 }}>• 9th & 10th Standard:</span>
                <span style={{ color: '#cbd5e1', marginLeft: '6px' }}>Maths, Science, English, SS, Hindi</span>
              </div>
              <div>
                <span style={{ color: '#34d399', fontWeight: 700 }}>• 11th & 12th Commerce:</span>
                <span style={{ color: '#cbd5e1', marginLeft: '6px' }}>Accountancy, Business Studies, Economics, English, Entrepreneurship, Information Practices</span>
              </div>
              <div>
                <span style={{ color: '#60a5fa', fontWeight: 700 }}>• 11th & 12th Science:</span>
                <span style={{ color: '#cbd5e1', marginLeft: '6px' }}>Maths, Biology, Physics, Chemistry</span>
              </div>
            </div>
          </div>

          <div className="login-features-list">
            <div className="login-feature-item">
              <div className="login-feature-icon">
                <Icon name="building" size={20} />
              </div>
              <div className="login-feature-text">
                <h4>Multi-Branch & Franchise Network</h4>
                <p>Central management with strict branch-level isolation and comparative analytics.</p>
              </div>
            </div>

            <div className="login-feature-item">
              <div className="login-feature-icon">
                <Icon name="check" size={20} />
              </div>
              <div className="login-feature-text">
                <h4>1-Tap Daily Attendance & Roll Call</h4>
                <p>Fast mobile roll call for faculty with automated presence calculations.</p>
              </div>
            </div>

            <div className="login-feature-item">
              <div className="login-feature-icon">
                <Icon name="rupee" size={20} />
              </div>
              <div className="login-feature-text">
                <h4>Fee Invoicing, Receipts & Defaulters</h4>
                <p>Bulk batch billing, partial payment tracking, and automated overdue identification.</p>
              </div>
            </div>

            <div className="login-feature-item">
              <div className="login-feature-icon">
                <Icon name="award" size={20} />
              </div>
              <div className="login-feature-text">
                <h4>Mobile-Ready Student & Parent Portal</h4>
                <p>Installable PWA works on any device without app store download barriers.</p>
              </div>
            </div>
          </div>
        </div>

        <div className="login-brand-footer">
          <span>© Study Circle Education ERP</span>
          <span>•</span>
          <span>Enterprise Edition v1.2</span>
        </div>
      </section>

      {/* Right Login Box */}
      <section className="login-form-panel">
        <div className="login-form-box">
          <div className="login-form-head">
            <h2>Welcome back</h2>
            <p className="muted">Enter your credentials to access your coaching institute portal.</p>
          </div>

          <form className="form-grid" onSubmit={submit}>
            <Field label="Email Address">
              <input
                type="email"
                autoComplete="username"
                required
                placeholder="name@studycircle.in"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
              />
            </Field>

            <Field label="Password">
              <div style={{ position: 'relative' }}>
                <input
                  type="password"
                  autoComplete="current-password"
                  required
                  placeholder="••••••••"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                />
              </div>
            </Field>

            <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: '-6px' }}>
              <button type="button" className="link" style={{ fontSize: '0.85rem' }} onClick={() => setShowForgot(true)}>
                Forgot password?
              </button>
            </div>

            <ErrorNote error={error} />

            <Button type="submit" variant="primary" busy={busy}>
              Sign In to ERP Portal
            </Button>
          </form>

          {/* Quick 1-Click Demo Accounts */}
          <div className="demo-role-section">
            <p>1-Click Demo Roles (Development & Testing)</p>
            <div className="demo-role-cards">
              {DEMO.map((item) => (
                <button
                  key={item.email}
                  type="button"
                  className="demo-role-btn"
                  onClick={() => {
                    setEmail(item.email)
                    setPassword(item.pass)
                  }}
                >
                  <span className="demo-role-title">{item.role}</span>
                  <span className="demo-role-email">{item.email}</span>
                </button>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* Password Reset Modal */}
      {showForgot && (
        <Modal title="Reset Password" onClose={() => { setShowForgot(false); setForgotMsg(null) }}>
          <form className="form-grid" onSubmit={handleForgotSubmit}>
            <p className="muted" style={{ fontSize: '0.9rem' }}>
              Enter your registered institute email address. We will generate a secure reset link.
            </p>
            <Field label="Registered Email">
              <input
                type="email"
                required
                placeholder="you@studycircle.in"
                value={forgotEmail}
                onChange={(e) => setForgotEmail(e.target.value)}
              />
            </Field>
            {forgotMsg && <div className="note note-ok">{forgotMsg}</div>}
            <div style={{ display: 'flex', gap: '8px', justifyContent: 'flex-end', marginTop: '8px' }}>
              <Button type="button" variant="secondary" onClick={() => setShowForgot(false)}>Close</Button>
              <Button type="submit" variant="primary">Send Reset Link</Button>
            </div>
          </form>
        </Modal>
      )}
    </div>
  )
}
