import { useMemo, useState } from 'react'
import { api } from '../api.js'
import { useAuth } from '../auth.jsx'
import {
  Avatar,
  Badge,
  Button,
  Empty,
  ErrorNote,
  Icon,
  Loading,
  PageHead,
  StatCard,
  fmtDate,
  useAsync,
} from '../ui.jsx'
import { AskDoubtModal } from '../components/AskDoubtModal.jsx'
import { DoubtDetailModal } from '../components/DoubtDetailModal.jsx'

export default function Doubts() {
  const { user, isAdmin, isSuper, scope, branches } = useAuth()
  const [selectedBatchId, setSelectedBatchId] = useState('all')
  const [statusFilter, setStatusFilter] = useState('all')
  const [urgencyFilter, setUrgencyFilter] = useState('all')
  const [onlyMine, setOnlyMine] = useState(false)
  const [search, setSearch] = useState('')
  const [showAskModal, setShowAskModal] = useState(false)
  const [activeDoubt, setActiveDoubt] = useState(null)

  // API Requests
  const doubtsReq = useAsync(
    () =>
      api.get('/doubts', {
        branch_id: scope,
        only_mine: onlyMine ? true : undefined,
      }),
    [scope, onlyMine]
  )

  const batchesReq = useAsync(
    () => api.get('/batches', { branch_id: scope }),
    [scope]
  )

  const syllabusReq = useAsync(
    () => api.get('/syllabus/batches', { branch_id: scope }),
    [scope]
  )

  const doubts = doubtsReq.data || []
  const batches = batchesReq.data || []
  const syllabusBatches = syllabusReq.data || []

  const allChapters = useMemo(() => {
    return syllabusBatches.flatMap((sb) => sb.chapters || [])
  }, [syllabusBatches])

  // KPIs
  const totalDoubts = doubts.length
  const openDoubts = doubts.filter((d) => d.status === 'open').length
  const urgentDoubts = doubts.filter((d) => d.urgency === 'urgent').length
  const resolvedDoubts = doubts.filter((d) => d.status === 'resolved').length
  const answeredDoubts = doubts.filter((d) => d.status === 'answered').length
  const facultyAnsweredRate =
    totalDoubts > 0 ? Math.round(((answeredDoubts + resolvedDoubts) / totalDoubts) * 100) : 100

  // Filtered Doubts
  const filteredDoubts = useMemo(() => {
    return doubts.filter((d) => {
      if (selectedBatchId !== 'all' && d.batch_id !== Number(selectedBatchId)) return false
      if (statusFilter !== 'all' && d.status !== statusFilter) return false
      if (urgencyFilter !== 'all' && d.urgency !== urgencyFilter) return false
      if (search.trim()) {
        const q = search.toLowerCase()
        const matchTitle = d.title.toLowerCase().includes(q)
        const matchQ = d.question.toLowerCase().includes(q)
        const matchSub = d.subject.toLowerCase().includes(q)
        const matchStudent = d.student_name.toLowerCase().includes(q)
        if (!matchTitle && !matchQ && !matchSub && !matchStudent) return false
      }
      return true
    })
  }, [doubts, selectedBatchId, statusFilter, urgencyFilter, search])

  const currentBranchName = isSuper
    ? scope
      ? branches.find((b) => b.id === scope)?.name
      : 'All Surat Campuses'
    : user.branch_name

  return (
    <>
      <PageHead
        title="Academic Doubt Clearing Desk & Peer Forum"
        sub={`${currentBranchName} • NCERT conceptual queries, DPP questions, formula derivations, and faculty solutions.`}
        actions={
          <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
            <Button
              variant="primary"
              onClick={() => setShowAskModal(true)}
              disabled={batches.length === 0}
            >
              <Icon name="plus" size={16} />
              <span>Ask a Doubt</span>
            </Button>
          </div>
        }
      />

      {/* KPI Cards */}
      <div className="kpi-grid">
        <StatCard
          label="Total Questions"
          value={totalDoubts}
          icon="book"
          iconColor="blue"
          trend={`${batches.length} active batches`}
          trendTone="ok"
        />
        <StatCard
          label="Open / Unanswered"
          value={openDoubts}
          icon="clock"
          iconColor={openDoubts > 0 ? 'amber' : 'green'}
          trend={openDoubts > 0 ? 'Requires faculty reply' : 'All caught up'}
          trendTone={openDoubts > 0 ? 'bad' : 'ok'}
        />
        <StatCard
          label="Faculty Resolution Rate"
          value={`${facultyAnsweredRate}%`}
          icon="checkCircle"
          iconColor="green"
          trend={`${answeredDoubts + resolvedDoubts} answered & resolved`}
          trendTone="ok"
        />
        <StatCard
          label="Urgent Before Exam"
          value={urgentDoubts}
          icon="alert"
          iconColor={urgentDoubts > 0 ? 'rose' : 'blue'}
          trend={urgentDoubts > 0 ? 'High priority' : 'No urgent alerts'}
          trendTone={urgentDoubts > 0 ? 'bad' : 'ok'}
        />
      </div>

      {/* Filters and Search Bar */}
      <div
        className="panel"
        style={{
          display: 'flex',
          flexWrap: 'wrap',
          gap: '12px',
          alignItems: 'center',
          justifyContent: 'space-between',
          marginBottom: '16px',
        }}
      >
        <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', alignItems: 'center', flex: 1 }}>
          {/* Status Tabs */}
          <div className="filter-pill-group" style={{ display: 'inline-flex', gap: '4px', background: 'var(--surface-alt)', padding: '3px', borderRadius: 'var(--radius)' }}>
            {[
              ['all', 'All Doubts'],
              ['open', 'Open'],
              ['answered', 'Answered'],
              ['resolved', 'Resolved'],
            ].map(([val, label]) => (
              <button
                key={val}
                type="button"
                onClick={() => setStatusFilter(val)}
                className={`filter-btn ${statusFilter === val ? 'active' : ''}`}
                style={{
                  padding: '4px 12px',
                  borderRadius: 'var(--radius)',
                  fontSize: '0.8rem',
                  fontWeight: 600,
                  border: 'none',
                  background: statusFilter === val ? 'var(--panel)' : 'transparent',
                  color: statusFilter === val ? 'var(--brand-blue)' : 'var(--text-soft)',
                  cursor: 'pointer',
                  boxShadow: statusFilter === val ? '0 1px 3px rgba(0,0,0,0.1)' : 'none',
                }}
              >
                {label}
              </button>
            ))}
          </div>

          {/* Batch Filter */}
          <select
            value={selectedBatchId}
            onChange={(e) => setSelectedBatchId(e.target.value)}
            style={{ padding: '6px 10px', fontSize: '0.84rem' }}
          >
            <option value="all">All Batches ({batches.length})</option>
            {batches.map((b) => (
              <option key={b.id} value={b.id}>
                {b.name} (Class {b.class_level})
              </option>
            ))}
          </select>

          {/* Urgency Filter */}
          <select
            value={urgencyFilter}
            onChange={(e) => setUrgencyFilter(e.target.value)}
            style={{ padding: '6px 10px', fontSize: '0.84rem' }}
          >
            <option value="all">All Priorities</option>
            <option value="urgent">⚠️ Urgent Queries Only</option>
            <option value="normal">Normal Queries</option>
          </select>

          {/* Student "Only Mine" Toggle */}
          {user.role === 'student' && (
            <label style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', fontSize: '0.84rem', cursor: 'pointer', userSelect: 'none' }}>
              <input
                type="checkbox"
                checked={onlyMine}
                onChange={(e) => setOnlyMine(e.target.checked)}
              />
              <span>My Doubts Only</span>
            </label>
          )}
        </div>

        {/* Search */}
        <div style={{ position: 'relative', minWidth: '220px' }}>
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search doubts, topics, student..."
            style={{ width: '100%', paddingLeft: '30px', fontSize: '0.84rem' }}
          />
          <div style={{ position: 'absolute', left: '8px', top: '50%', transform: 'translateY(-50%)', opacity: 0.5 }}>
            <Icon name="search" size={14} />
          </div>
        </div>
      </div>

      <ErrorNote error={doubtsReq.error} onRetry={doubtsReq.reload} />
      {doubtsReq.loading && !doubts.length && <Loading label="Loading academic doubts forum..." />}

      {/* Doubts Feed */}
      {!doubtsReq.loading && filteredDoubts.length === 0 ? (
        <Empty
          title="No academic doubts found matching filters"
          action={
            <Button variant="secondary" onClick={() => setShowAskModal(true)}>
              Ask a New Question
            </Button>
          }
        />
      ) : (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(360px, 1fr))', gap: '14px' }}>
          {filteredDoubts.map((d) => {
            const isOpen = d.status === 'open'
            const isResolved = d.status === 'resolved'
            const isAnswered = d.status === 'answered'
            const isUrgent = d.urgency === 'urgent'

            const latestFacultyReply = d.replies?.find((r) => r.is_faculty_answer)

            return (
              <div
                key={d.id}
                className="panel"
                style={{
                  display: 'flex',
                  flexDirection: 'column',
                  justifyContent: 'space-between',
                  padding: '16px',
                  borderRadius: 'var(--radius)',
                  border: isUrgent && isOpen ? '1.5px solid rgba(239, 68, 68, 0.4)' : '1px solid var(--line)',
                  background: isUrgent && isOpen ? 'rgba(239, 68, 68, 0.02)' : 'var(--panel)',
                  cursor: 'pointer',
                  transition: 'transform 0.15s ease, box-shadow 0.15s ease',
                }}
                onClick={() => setActiveDoubt(d)}
              >
                <div>
                  {/* Top Tags */}
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '10px' }}>
                    <div style={{ display: 'flex', gap: '6px', alignItems: 'center', flexWrap: 'wrap' }}>
                      <span className="badge badge-neutral" style={{ fontSize: '0.72rem', fontWeight: 700 }}>
                        {d.subject}
                      </span>
                      <span className="badge badge-neutral" style={{ fontSize: '0.72rem' }}>
                        {d.batch_name}
                      </span>
                      {isUrgent && (
                        <span className="badge badge-bad" style={{ fontSize: '0.7rem' }}>
                          ⚠️ URGENT
                        </span>
                      )}
                    </div>

                    <span
                      className={`badge ${isResolved ? 'badge-ok' : isAnswered ? 'badge-neutral' : 'badge-warn'}`}
                      style={{ fontSize: '0.72rem' }}
                    >
                      {d.status.toUpperCase()}
                    </span>
                  </div>

                  {/* Title & Excerpt */}
                  <h4 style={{ margin: '0 0 6px', fontSize: '0.98rem', color: 'var(--text)', lineHeight: '1.35' }}>
                    {d.title}
                  </h4>

                  <p
                    className="muted"
                    style={{
                      margin: '0 0 10px',
                      fontSize: '0.84rem',
                      lineHeight: '1.45',
                      display: '-webkit-box',
                      WebkitLineClamp: 2,
                      WebkitBoxOrient: 'vertical',
                      overflow: 'hidden',
                    }}
                  >
                    {d.question}
                  </p>

                  {/* Faculty Solution Snippet Callout */}
                  {latestFacultyReply && (
                    <div
                      style={{
                        padding: '8px 10px',
                        background: 'rgba(16, 185, 129, 0.06)',
                        borderLeft: '3px solid var(--ok)',
                        borderRadius: '4px',
                        fontSize: '0.8rem',
                        color: 'var(--text)',
                        marginBottom: '10px',
                      }}
                    >
                      <div style={{ fontWeight: 650, color: 'var(--ok)', fontSize: '0.74rem', marginBottom: '2px' }}>
                        ✓ {latestFacultyReply.author_name} (Faculty Answer):
                      </div>
                      <div
                        style={{
                          display: '-webkit-box',
                          WebkitLineClamp: 2,
                          WebkitBoxOrient: 'vertical',
                          overflow: 'hidden',
                        }}
                      >
                        {latestFacultyReply.reply_text}
                      </div>
                    </div>
                  )}
                </div>

                {/* Footer Meta */}
                <div
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    paddingTop: '10px',
                    borderTop: '1px solid var(--line)',
                    fontSize: '0.78rem',
                    color: 'var(--text-soft)',
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                    <Avatar name={d.student_name} size={18} />
                    <span>{d.student_name}</span>
                    <span>•</span>
                    <span>{fmtDate(d.created_at)}</span>
                  </div>

                  <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                      <Icon name="comment" size={13} />
                      <strong>{d.reply_count}</strong> {d.reply_count === 1 ? 'reply' : 'replies'}
                    </span>

                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation()
                        window.open(d.whatsapp_share_url, '_blank')
                      }}
                      style={{
                        border: 'none',
                        background: 'transparent',
                        color: '#16a34a',
                        cursor: 'pointer',
                        padding: '2px 4px',
                        display: 'inline-flex',
                        alignItems: 'center',
                      }}
                      title="Share to WhatsApp"
                    >
                      <Icon name="whatsapp" size={15} />
                    </button>
                  </div>
                </div>
              </div>
            )
          })}
        </div>
      )}

      {/* Ask Doubt Modal */}
      {showAskModal && (
        <AskDoubtModal
          batches={batches}
          chapters={allChapters}
          defaultBatchId={selectedBatchId !== 'all' ? Number(selectedBatchId) : undefined}
          onClose={() => setShowAskModal(false)}
          onCreated={(newDoubt) => {
            doubtsReq.reload()
            setActiveDoubt(newDoubt)
          }}
        />
      )}

      {/* Doubt Detail Modal */}
      {activeDoubt && (
        <DoubtDetailModal
          doubt={activeDoubt}
          onClose={() => setActiveDoubt(null)}
          onUpdated={() => doubtsReq.reload()}
        />
      )}
    </>
  )
}
