import { useState } from 'react'
import { Link } from 'react-router-dom'
import { useAuth } from '../auth.jsx'
import { api } from '../api.js'
import { ErrorNote, Icon, Loading, PageHead, ProgressBar, StatCard, inr, pct, useAsync } from '../ui.jsx'
import { AttendanceAlertsModal } from '../components/AttendanceAlertsModal.jsx'
import { WeeklyDigestModal } from '../components/WeeklyDigestModal.jsx'

export default function Dashboard() {
  const { user, isSuper, scope, setBranchFilter, branches } = useAuth()
  const [showAlertsModal, setShowAlertsModal] = useState(false)
  const [alertsInitialTab, setAlertsInitialTab] = useState('daily')
  const [showDigestModal, setShowDigestModal] = useState(false)
  const dash = useAsync(() => api.get('/reports/dashboard', { branch_id: scope }), [scope])
  const compare = useAsync(() => (isSuper ? api.get('/reports/branches') : Promise.resolve(null)), [isSuper])

  const scopeName = isSuper ? (scope ? branches.find((b) => b.id === scope)?.name : 'All Campuses Network') : user.branch_name
  const d = dash.data

  const collectionPct = d?.fees?.billed > 0 ? Math.round((d.fees.collected / d.fees.billed) * 100) : 0
  const attendanceVal = d?.attendance_today?.percentage ?? 0

  return (
    <>
      <PageHead
        title={scopeName || 'Coaching Dashboard'}
        sub={`Overview of students, daily roll call, batch schedules and fee collections.`}
        actions={
          <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
            <span className="badge badge-neutral">
              <Icon name="calendar" size={14} />
              {new Date().toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' })}
            </span>
          </div>
        }
      />

      <ErrorNote error={dash.error} onRetry={dash.reload} />
      {!d && dash.loading && <Loading label="Loading real-time coaching statistics" />}

      {d && (
        <>
          {/* Academic Offerings Badges */}
          <div
            style={{
              display: 'flex',
              flexWrap: 'wrap',
              gap: '8px',
              padding: '10px 14px',
              background: '#ffffff',
              border: '1px solid #e2e8f0',
              borderRadius: '8px',
              alignItems: 'center',
              fontSize: '0.82rem',
              marginBottom: '16px',
            }}
          >
            <span style={{ fontWeight: 700, color: '#0f172a' }}>CBSE Streams:</span>
            <span className="badge badge-neutral" style={{ background: '#eff6ff', color: '#1d4ed8', border: '1px solid #bfdbfe' }}>
              <strong>9th & 10th:</strong> Maths, Science, English, SS, Hindi
            </span>
            <span className="badge badge-neutral" style={{ background: '#ecfdf5', color: '#047857', border: '1px solid #a7f3d0' }}>
              <strong>11th & 12th Science:</strong> Maths, Biology, Physics, Chemistry
            </span>
            <span className="badge badge-neutral" style={{ background: '#fffbeb', color: '#b45309', border: '1px solid #fde68a' }}>
              <strong>11th & 12th Commerce:</strong> Accounts, BST, Eco, English, Ent, IP
            </span>
          </div>

          {/* NextOS Signature Quick Actions Hub */}
          <section className="grid-gap">
            <h4 style={{ margin: '0 0 2px' }}>Quick ERP Actions</h4>
            <div className="quick-actions-bar">
              <Link to="/batches" className="quick-action-card">
                <div className="quick-action-icon icon-blue">
                  <Icon name="check" size={18} />
                </div>
                <span>Take Roll Call</span>
              </Link>

              <Link to="/fees" className="quick-action-card">
                <div className="quick-action-icon icon-green">
                  <Icon name="rupee" size={18} />
                </div>
                <span>Collect Fees</span>
              </Link>

              <Link to="/inquiries" className="quick-action-card">
                <div className="quick-action-icon icon-amber">
                  <Icon name="user" size={18} />
                </div>
                <span>Inquiries CRM</span>
              </Link>

              <Link to="/materials" className="quick-action-card">
                <div className="quick-action-icon icon-blue">
                  <Icon name="book" size={18} />
                </div>
                <span>Study Vault</span>
              </Link>

              <Link to="/students" className="quick-action-card">
                <div className="quick-action-icon icon-purple">
                  <Icon name="users" size={18} />
                </div>
                <span>Enroll Student</span>
              </Link>

              <Link to="/batches" className="quick-action-card">
                <div className="quick-action-icon icon-amber">
                  <Icon name="book" size={18} />
                </div>
                <span>Manage Batches</span>
              </Link>

              <Link to="/exams" className="quick-action-card">
                <div className="quick-action-icon icon-amber">
                  <Icon name="award" size={18} />
                </div>
                <span>Exams & Marks</span>
              </Link>

              <Link to="/timetable" className="quick-action-card">
                <div className="quick-action-icon icon-blue">
                  <Icon name="calendar" size={18} />
                </div>
                <span>Class Timetable</span>
              </Link>

              <Link to="/syllabus" className="quick-action-card">
                <div className="quick-action-icon icon-purple">
                  <Icon name="book" size={18} />
                </div>
                <span>CBSE Syllabus & Pace</span>
              </Link>

              <Link to="/assignments" className="quick-action-card">
                <div className="quick-action-icon icon-green">
                  <Icon name="award" size={18} />
                </div>
                <span>Homework & DPPs</span>
              </Link>

              <Link to="/doubts" className="quick-action-card">
                <div className="quick-action-icon icon-blue">
                  <Icon name="comment" size={18} />
                </div>
                <span>Doubt Desk & Q&A</span>
              </Link>

              <Link to="/omr" className="quick-action-card">
                <div className="quick-action-icon icon-purple">
                  <Icon name="printer" size={18} />
                </div>
                <span>OMR Bubble Sheets</span>
              </Link>

              <Link to="/feedback" className="quick-action-card">
                <div className="quick-action-icon icon-amber">
                  <Icon name="award" size={18} />
                </div>
                <span>Faculty Reviews</span>
              </Link>

              <Link to="/ptm" className="quick-action-card">
                <div className="quick-action-icon icon-blue">
                  <Icon name="calendar" size={18} />
                </div>
                <span>PTM Scheduler</span>
              </Link>

              <Link to="/papers" className="quick-action-card">
                <div className="quick-action-icon icon-purple">
                  <Icon name="book" size={18} />
                </div>
                <span>CBSE Papers</span>
              </Link>

              <button
                type="button"
                className="quick-action-card"
                onClick={() => {
                  setAlertsInitialTab('daily')
                  setShowAlertsModal(true)
                }}
                style={{ border: 'none', background: 'var(--panel)', cursor: 'pointer', textAlign: 'left', font: 'inherit' }}
              >
                <div className="quick-action-icon icon-rose">
                  <Icon name="whatsapp" size={18} />
                </div>
                <span>Absent Alerts</span>
              </button>

              <button
                type="button"
                className="quick-action-card"
                onClick={() => {
                  setAlertsInitialTab('defaulters')
                  setShowAlertsModal(true)
                }}
                style={{ border: 'none', background: 'var(--panel)', cursor: 'pointer', textAlign: 'left', font: 'inherit' }}
              >
                <div className="quick-action-icon icon-rose">
                  <Icon name="award" size={18} />
                </div>
                <span>Defaulters Gateway</span>
              </button>

              <button
                type="button"
                className="quick-action-card"
                onClick={() => setShowDigestModal(true)}
                style={{ border: 'none', background: 'var(--panel)', cursor: 'pointer', textAlign: 'left', font: 'inherit' }}
              >
                <div className="quick-action-icon icon-green">
                  <Icon name="award" size={18} />
                </div>
                <span>Weekly Digests</span>
              </button>

              <Link to="/reports" className="quick-action-card">
                <div className="quick-action-icon icon-rose">
                  <Icon name="chart" size={18} />
                </div>
                <span>View Reports</span>
              </Link>
            </div>
          </section>

          {/* Academic & Operations KPI Cards */}
          <section className="grid-gap">
            <h4 style={{ margin: '0 0 2px' }}>Academic & Operations Metrics</h4>
            <div className="kpi-grid">
              <StatCard
                label="Total Enrolled Students"
                value={d.students}
                icon="users"
                iconColor="blue"
                trend="Active Learners"
                trendTone="ok"
              />

              <StatCard
                label="Teaching Faculty"
                value={d.faculty}
                icon="user"
                iconColor="purple"
                trend="Staff On Duty"
                trendTone="ok"
              />

              <StatCard
                label="Active Batches"
                value={d.batches}
                icon="book"
                iconColor="amber"
                trend="Running Sessions"
                trendTone="ok"
              />

              <StatCard
                label="Today's Attendance Rate"
                value={pct(d.attendance_today.percentage)}
                icon="check"
                iconColor={attendanceVal >= 75 ? 'green' : 'amber'}
                trend={`${d.attendance_today.attended} / ${d.attendance_today.marked} Marked Present`}
                trendTone={attendanceVal >= 75 ? 'ok' : 'warn'}
                progress={attendanceVal}
                progressColor={attendanceVal >= 75 ? 'green' : 'amber'}
              />
            </div>
          </section>

          {/* Financial Overview Card */}
          <section className="panel">
            <div className="panel-header">
              <div>
                <h2>Fee Billing & Collections</h2>
                <p className="muted">Live status of billed invoices, payments received, and overdue dues.</p>
              </div>
              <div style={{ textAlign: 'right' }}>
                <span className="badge badge-ok" style={{ fontSize: '0.85rem', padding: '4px 10px' }}>
                  {collectionPct}% Recovered
                </span>
              </div>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '16px' }}>
              <div style={{ padding: '12px 16px', background: 'var(--surface-alt)', borderRadius: 'var(--radius)' }}>
                <span className="muted" style={{ fontSize: '0.82rem', fontWeight: 600 }}>TOTAL BILLED</span>
                <div style={{ fontSize: '1.45rem', fontWeight: 800, marginTop: '4px' }}>{inr(d.fees.billed)}</div>
              </div>

              <div style={{ padding: '12px 16px', background: 'var(--ok-bg)', borderRadius: 'var(--radius)', border: '1px solid var(--ok-border)' }}>
                <span style={{ color: 'var(--ok)', fontSize: '0.82rem', fontWeight: 700 }}>COLLECTED REVENUE</span>
                <div style={{ color: 'var(--ok)', fontSize: '1.45rem', fontWeight: 800, marginTop: '4px' }}>{inr(d.fees.collected)}</div>
              </div>

              <div style={{ padding: '12px 16px', background: 'var(--surface-alt)', borderRadius: 'var(--radius)' }}>
                <span className="muted" style={{ fontSize: '0.82rem', fontWeight: 600 }}>OUTSTANDING BALANCE</span>
                <div style={{ fontSize: '1.45rem', fontWeight: 800, marginTop: '4px' }}>{inr(d.fees.outstanding)}</div>
              </div>

              <div style={{ padding: '12px 16px', background: d.fees.overdue > 0 ? 'var(--bad-bg)' : 'var(--surface-alt)', borderRadius: 'var(--radius)', border: d.fees.overdue > 0 ? '1px solid var(--bad-border)' : 'none' }}>
                <span style={{ color: d.fees.overdue > 0 ? 'var(--bad)' : 'var(--muted)', fontSize: '0.82rem', fontWeight: 700 }}>
                  OVERDUE DEFAULTERS
                </span>
                <div style={{ color: d.fees.overdue > 0 ? 'var(--bad)' : 'inherit', fontSize: '1.45rem', fontWeight: 800, marginTop: '4px' }}>
                  {inr(d.fees.overdue)}
                </div>
              </div>
            </div>

            <div>
              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.82rem', fontWeight: 600, color: 'var(--muted)', marginBottom: '4px' }}>
                <span>Recovery Progress</span>
                <span>{inr(d.fees.collected)} of {inr(d.fees.billed)} ({collectionPct}%)</span>
              </div>
              <ProgressBar value={collectionPct} color={collectionPct >= 75 ? 'green' : 'blue'} />
            </div>
          </section>
        </>
      )}

      {/* Super Admin Multi-Branch Comparison Grid */}
      {isSuper && (
        <section className="panel" aria-labelledby="by-branch">
          <div className="panel-header">
            <div>
              <h2 id="by-branch">Multi-Branch Network Comparison</h2>
              <p className="muted">Live operational and financial performance across all branch locations.</p>
            </div>
            {scope && (
              <button className="link" onClick={() => setBranchFilter(undefined)}>
                Show All Campuses
              </button>
            )}
          </div>

          <ErrorNote error={compare.error} onRetry={compare.reload} />

          {compare.data && (
            <div className="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>Branch Location</th>
                    <th>Status</th>
                    <th className="num">Students</th>
                    <th className="num">Faculty</th>
                    <th className="num">Today's Attendance</th>
                    <th className="num">Fee Collection</th>
                    <th className="num">Overdue Dues</th>
                  </tr>
                </thead>
                <tbody>
                  {compare.data.map((r) => (
                    <tr
                      key={r.branch_id}
                      className="clickable"
                      tabIndex={0}
                      onClick={() => setBranchFilter(r.branch_id)}
                      onKeyDown={(e) => e.key === 'Enter' && setBranchFilter(r.branch_id)}
                      style={{ background: scope === r.branch_id ? 'var(--brand-blue-soft)' : undefined }}
                    >
                      <td>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                          <strong>{r.name}</strong>
                          <span className="badge badge-neutral" style={{ fontSize: '0.72rem' }}>{r.code}</span>
                          <span className="muted" style={{ fontSize: '0.82rem' }}>• {r.city}</span>
                        </div>
                      </td>
                      <td>
                        <span className={`badge ${r.is_active ? 'badge-ok' : 'badge-neutral'}`}>
                          {r.is_active ? 'Active' : 'Deactivated'}
                        </span>
                      </td>
                      <td className="num" style={{ fontWeight: 600 }}>{r.students}</td>
                      <td className="num">{r.faculty}</td>
                      <td className="num">
                        <span className={`badge ${r.attendance_today.percentage >= 75 ? 'badge-ok' : 'badge-warn'}`}>
                          {pct(r.attendance_today.percentage)}
                        </span>
                      </td>
                      <td className="num" style={{ fontWeight: 700, color: 'var(--ok)' }}>{inr(r.fees.collected)}</td>
                      <td className="num" style={{ fontWeight: 700, color: r.fees.overdue > 0 ? 'var(--bad)' : 'inherit' }}>
                        {inr(r.fees.overdue)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      )}

      {showAlertsModal && (
        <AttendanceAlertsModal
          branchId={scope}
          date={new Date().toLocaleDateString('sv-SE')}
          initialTab={alertsInitialTab}
          onClose={() => setShowAlertsModal(false)}
        />
      )}

      {showDigestModal && (
        <WeeklyDigestModal
          branchId={scope}
          onClose={() => setShowDigestModal(false)}
        />
      )}
    </>
  )
}
