import React, { useState, useMemo } from 'react'
import { api } from '../api.js'
import { useAuth } from '../auth.jsx'
import { PageHead, Button, Icon, Loading, ErrorNote, StatCard, fmtDate, useAsync } from '../ui.jsx'
import { NewInquiryModal } from '../components/NewInquiryModal.jsx'
import { InquiryDetailModal, cleanPhone } from '../components/InquiryDetailModal.jsx'

const STAGES = [
  { id: 'all', label: 'All Inquiries' },
  { id: 'new', label: 'New Leads', tone: 'neutral' },
  { id: 'contacted', label: 'Contacted', tone: 'warn' },
  { id: 'demo_scheduled', label: 'Demo Scheduled', tone: 'blue' },
  { id: 'demo_attended', label: 'Demo Attended', tone: 'blue' },
  { id: 'negotiation', label: 'Negotiation', tone: 'amber' },
  { id: 'admitted', label: 'Admitted 🎉', tone: 'ok' },
  { id: 'lost', label: 'Lost / Inactive', tone: 'bad' },
]

export default function Inquiries() {
  const { user, isSuper, scope } = useAuth()

  const [activeStage, setActiveStage] = useState('all')
  const [selectedClass, setSelectedClass] = useState('')
  const [followupFilter, setFollowupFilter] = useState('')
  const [search, setSearch] = useState('')
  const [showNewModal, setShowNewModal] = useState(false)
  const [selectedInquiry, setSelectedInquiry] = useState(null)

  // API Requests
  const { data: kpis, reload: reloadKpis } = useAsync(() => api.get('/inquiries/kpis'), [])
  const { data: inquiries, loading, error, reload: reloadList } = useAsync(
    () => api.get('/inquiries', {
      status: activeStage !== 'all' ? activeStage : undefined,
      class_level: selectedClass || undefined,
      followup: followupFilter || undefined,
      search: search || undefined,
    }),
    [activeStage, selectedClass, followupFilter, search]
  )

  const { data: batches } = useAsync(() => api.get('/batches'), [])
  const { data: faculty } = useAsync(() => api.get('/faculty'), [])

  const reloadAll = () => {
    reloadList()
    reloadKpis()
  }

  const inqList = inquiries || []

  return (
    <>
      <PageHead
        title="Prospective Student Inquiries & Admission CRM"
        sub="Surat branch lead pipeline, parent follow-ups, trial demo lectures, and 1-click admission conversion."
        actions={
          <Button variant="primary" onClick={() => setShowNewModal(true)}>
            <Icon name="plus" size={16} />
            <span>+ Capture Walk-in Inquiry</span>
          </Button>
        }
      />

      <ErrorNote error={error} />

      {/* KPI Ribbon */}
      {kpis && (
        <div className="kpi-grid" style={{ marginBottom: '18px' }}>
          <StatCard
            label="Total Inquiries"
            value={kpis.total_inquiries}
            icon="user"
            iconColor="blue"
            trend={`${kpis.new_leads_count} New Leads`}
            trendTone="ok"
          />
          <StatCard
            label="Demos in Pipeline"
            value={kpis.demo_scheduled_count + kpis.demo_attended_count}
            icon="calendar"
            iconColor="purple"
            trend={`${kpis.demo_scheduled_count} Scheduled`}
            trendTone="ok"
          />
          <StatCard
            label="Admissions Converted"
            value={kpis.admitted_count}
            icon="checkCircle"
            iconColor="green"
            trend={`${kpis.conversion_rate_pct}% Conversion`}
            trendTone="ok"
          />
          <StatCard
            label="Follow-ups Due Today"
            value={kpis.followups_due_today}
            icon="clock"
            iconColor={kpis.followups_due_today > 0 ? 'amber' : 'green'}
            trend={kpis.followups_overdue > 0 ? `${kpis.followups_overdue} Overdue!` : 'All calls on track'}
            trendTone={kpis.followups_overdue > 0 ? 'bad' : 'ok'}
          />
        </div>
      )}

      {/* Pipeline Stage Tabs */}
      <div
        className="tabs"
        style={{
          display: 'flex',
          gap: '6px',
          overflowX: 'auto',
          borderBottom: '1px solid var(--border-color, #e2e8f0)',
          marginBottom: '14px',
          paddingBottom: '2px',
        }}
      >
        {STAGES.map((st) => (
          <button
            key={st.id}
            type="button"
            className={`tab-btn ${activeStage === st.id ? 'active' : ''}`}
            onClick={() => setActiveStage(st.id)}
            style={{
              padding: '6px 12px',
              fontSize: '0.84rem',
              fontWeight: 650,
              border: 'none',
              background: activeStage === st.id ? 'var(--brand-blue-soft, #eff6ff)' : 'transparent',
              color: activeStage === st.id ? 'var(--brand-blue, #2563eb)' : 'var(--text-muted, #64748b)',
              borderRadius: '6px',
              cursor: 'pointer',
              whiteSpace: 'nowrap',
            }}
          >
            {st.label}
          </button>
        ))}
      </div>

      {/* Filter & Search Bar */}
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          flexWrap: 'wrap',
          gap: '10px',
          background: 'var(--panel-subtle, #f8fafc)',
          border: '1px solid var(--border-color, #e2e8f0)',
          borderRadius: '8px',
          padding: '10px 14px',
          marginBottom: '16px',
        }}
      >
        <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', alignItems: 'center' }}>
          <select
            value={selectedClass}
            onChange={(e) => setSelectedClass(e.target.value)}
            style={{ fontSize: '0.82rem', padding: '6px 10px', borderRadius: '6px' }}
          >
            <option value="">All Classes (9th–12th)</option>
            <option value="9">Class 9th</option>
            <option value="10">Class 10th</option>
            <option value="11">Class 11th</option>
            <option value="12">Class 12th</option>
          </select>

          <select
            value={followupFilter}
            onChange={(e) => setFollowupFilter(e.target.value)}
            style={{ fontSize: '0.82rem', padding: '6px 10px', borderRadius: '6px' }}
          >
            <option value="">All Follow-up Timelines</option>
            <option value="today">⏰ Due Today</option>
            <option value="overdue">🚨 Overdue Follow-ups</option>
            <option value="upcoming">📅 Upcoming Follow-ups</option>
          </select>

          {(selectedClass || followupFilter || search || activeStage !== 'all') && (
            <button
              type="button"
              className="chip"
              onClick={() => {
                setActiveStage('all')
                setSelectedClass('')
                setFollowupFilter('')
                setSearch('')
              }}
              style={{ padding: '4px 8px', fontSize: '0.78rem', cursor: 'pointer' }}
            >
              Reset Filters
            </button>
          )}
        </div>

        <div>
          <input
            type="text"
            placeholder="Search student, school, phone..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            style={{ fontSize: '0.82rem', padding: '6px 12px', borderRadius: '6px', width: '220px' }}
          />
        </div>
      </div>

      {loading && !inquiries && <Loading label="Loading prospective student CRM pipeline..." />}

      {/* Inquiry Cards Grid */}
      {inqList.length === 0 && !loading && (
        <div
          style={{
            textAlign: 'center',
            padding: '48px 20px',
            background: 'var(--panel-subtle, #f8fafc)',
            border: '1px dashed var(--border-color, #e2e8f0)',
            borderRadius: '12px',
          }}
        >
          <div style={{ fontSize: '2.4rem', marginBottom: '8px' }}>📋</div>
          <div style={{ fontWeight: 750, fontSize: '1.05rem', color: '#0f172a' }}>
            No inquiries found matching criteria
          </div>
          <p className="muted" style={{ margin: '4px 0 16px', fontSize: '0.85rem' }}>
            Capture prospective walk-in counseling inquiries or clear existing filters.
          </p>
          <Button variant="primary" onClick={() => setShowNewModal(true)}>
            <Icon name="plus" size={15} />
            <span>+ Capture Walk-in Inquiry</span>
          </Button>
        </div>
      )}

      {inqList.length > 0 && (
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fill, minmax(320px, 1fr))',
            gap: '14px',
          }}
        >
          {inqList.map((inq) => {
            const isAdmitted = inq.status === 'admitted'
            const isLost = inq.status === 'lost'
            const cleanP = cleanPhone(inq.phone)
            const waUrl = `https://api.whatsapp.com/send?phone=${cleanP}`

            return (
              <div
                key={inq.id}
                style={{
                  background: 'var(--panel-bg, #ffffff)',
                  border:
                    inq.is_followup_overdue
                      ? '1px solid #fca5a5'
                      : inq.is_followup_due
                      ? '1px solid #fde68a'
                      : '1px solid var(--border-color, #e2e8f0)',
                  borderRadius: '10px',
                  padding: '16px',
                  boxShadow: '0 1px 3px rgba(0,0,0,0.04)',
                  display: 'flex',
                  flexDirection: 'column',
                  justifyContent: 'space-between',
                  transition: 'transform 0.15s ease',
                }}
              >
                <div>
                  {/* Top Badges */}
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px' }}>
                    <div style={{ display: 'flex', gap: '6px' }}>
                      <span
                        style={{
                          background: '#0f172a',
                          color: '#ffffff',
                          fontSize: '0.72rem',
                          fontWeight: 700,
                          padding: '2px 7px',
                          borderRadius: '4px',
                        }}
                      >
                        Class {inq.class_level}th
                      </span>
                      <span
                        style={{
                          background:
                            isAdmitted
                              ? '#dcfce7'
                              : isLost
                              ? '#fee2e2'
                              : inq.status === 'demo_scheduled'
                              ? '#eff6ff'
                              : '#fef3c7',
                          color:
                            isAdmitted
                              ? '#166534'
                              : isLost
                              ? '#991b1b'
                              : inq.status === 'demo_scheduled'
                              ? '#1e40af'
                              : '#92400e',
                          fontSize: '0.72rem',
                          fontWeight: 700,
                          padding: '2px 7px',
                          borderRadius: '4px',
                          textTransform: 'uppercase',
                        }}
                      >
                        {inq.status.replace('_', ' ')}
                      </span>
                    </div>

                    <span className="muted" style={{ fontSize: '0.74rem' }}>
                      {fmtDate(inq.created_at)}
                    </span>
                  </div>

                  {/* Student & Parent Info */}
                  <div style={{ fontWeight: 750, fontSize: '1.02rem', color: '#0f172a' }}>
                    {inq.student_name}
                  </div>
                  <div className="muted" style={{ fontSize: '0.8rem', marginTop: '2px' }}>
                    Parent: <strong>{inq.guardian_name}</strong> • 📞 {inq.phone}
                  </div>
                  {inq.current_school && (
                    <div style={{ fontSize: '0.78rem', color: '#3b82f6', marginTop: '3px', fontWeight: 600 }}>
                      🏫 {inq.current_school}
                    </div>
                  )}

                  {/* Goal & Source */}
                  <div style={{ fontSize: '0.78rem', color: '#475569', marginTop: '6px', lineHeight: 1.35 }}>
                    🎯 <strong>{inq.target_stream}</strong>
                  </div>

                  {/* Followup Pill */}
                  <div style={{ marginTop: '10px' }}>
                    {inq.next_followup_date && !isAdmitted && !isLost ? (
                      <span
                        style={{
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: '4px',
                          padding: '2px 8px',
                          borderRadius: '4px',
                          fontSize: '0.74rem',
                          fontWeight: 700,
                          background: inq.is_followup_overdue ? '#fee2e2' : inq.is_followup_due ? '#fef3c7' : '#f1f5f9',
                          color: inq.is_followup_overdue ? '#991b1b' : inq.is_followup_due ? '#92400e' : '#475569',
                        }}
                      >
                        {inq.is_followup_overdue ? '🚨 Follow-up Overdue: ' : inq.is_followup_due ? '⏰ Due Today: ' : '📅 Follow-up: '}
                        {fmtDate(inq.next_followup_date)}
                      </span>
                    ) : isAdmitted ? (
                      <span style={{ fontSize: '0.74rem', fontWeight: 700, color: '#16a34a' }}>
                        ✓ Converted to Enrolled Student
                      </span>
                    ) : null}
                  </div>
                </div>

                {/* Bottom Action Footer */}
                <div
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    marginTop: '14px',
                    paddingTop: '10px',
                    borderTop: '1px solid var(--border-color, #e2e8f0)',
                  }}
                >
                  <span className="muted" style={{ fontSize: '0.74rem' }}>
                    {inq.followups_count} log{inq.followups_count !== 1 ? 's' : ''}
                  </span>

                  <div style={{ display: 'flex', gap: '6px' }}>
                    <a
                      href={waUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="chip"
                      title="WhatsApp Parent"
                      style={{
                        padding: '4px 8px',
                        fontSize: '0.76rem',
                        color: '#15803d',
                        borderColor: '#86efac',
                        background: '#f0fdf4',
                        cursor: 'pointer',
                        textDecoration: 'none',
                        display: 'inline-flex',
                        alignItems: 'center',
                      }}
                    >
                      <span>💬 Chat</span>
                    </a>

                    <Button
                      variant="secondary"
                      onClick={() => setSelectedInquiry(inq)}
                      style={{ padding: '4px 10px', fontSize: '0.78rem' }}
                    >
                      <span>Dossier →</span>
                    </Button>
                  </div>
                </div>
              </div>
            )
          })}
        </div>
      )}

      {/* New Inquiry Modal */}
      {showNewModal && (
        <NewInquiryModal
          onClose={() => setShowNewModal(false)}
          onCreated={reloadAll}
          counselors={faculty || []}
        />
      )}

      {/* Detail / Follow-up / Conversion Modal */}
      {selectedInquiry && (
        <InquiryDetailModal
          inquiry={selectedInquiry}
          onClose={() => setSelectedInquiry(null)}
          onUpdated={reloadAll}
          batches={batches || []}
        />
      )}
    </>
  )
}
