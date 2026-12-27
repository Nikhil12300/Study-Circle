import { useMemo, useState } from 'react'
import { api } from '../api.js'
import {
  Avatar,
  Badge,
  Button,
  Empty,
  ErrorNote,
  Icon,
  Loading,
  Modal,
  fmtDate,
  useAsync,
} from '../ui.jsx'

export function SyllabusReminderModal({ milestoneId, branchId, onClose }) {
  const [copiedAll, setCopiedAll] = useState(false)
  const [copiedIdx, setCopiedIdx] = useState(null)
  const [search, setSearch] = useState('')
  const [selectedMilestoneId, setSelectedMilestoneId] = useState(milestoneId || '')

  // Fetch reminders
  const remindersReq = useAsync(async () => {
    if (selectedMilestoneId) {
      return api.get(`/syllabus/milestones/${selectedMilestoneId}/reminders`)
    }
    return api.get('/syllabus/reminders', { branch_id: branchId, days_ahead: 90 })
  }, [selectedMilestoneId, branchId])

  // Fetch all milestones for filter dropdown if not locked to single milestone
  const milestonesReq = useAsync(
    () => (milestoneId ? Promise.resolve([]) : api.get('/syllabus/milestones', { branch_id: branchId })),
    [milestoneId, branchId]
  )

  const reminders = remindersReq.data || []
  const availableMilestones = milestonesReq.data || []

  // Filtered by search
  const filtered = useMemo(() => {
    if (!search.trim()) return reminders
    const q = search.toLowerCase()
    return reminders.filter(
      (r) =>
        r.student_name.toLowerCase().includes(q) ||
        r.guardian_name.toLowerCase().includes(q) ||
        r.admission_no.toLowerCase().includes(q) ||
        r.class_level.toLowerCase().includes(q)
    )
  }, [reminders, search])

  const activeMilestone = useMemo(() => {
    if (!reminders.length) return null
    return {
      title: reminders[0].milestone_title,
      target_date: reminders[0].target_date,
      days_remaining: reminders[0].days_remaining,
      milestone_type: reminders[0].milestone_type,
    }
  }, [reminders])

  const handleCopyAll = () => {
    if (!filtered.length) return
    const text = filtered
      .map((r, i) => `=== REMINDER #${i + 1} (${r.guardian_phone || 'No phone'}) ===\n${r.formatted_message}`)
      .join('\n\n' + '='.repeat(40) + '\n\n')
    navigator.clipboard.writeText(text)
    setCopiedAll(true)
    setTimeout(() => setCopiedAll(false), 2500)
  }

  const handleCopySingle = (text, idx) => {
    navigator.clipboard.writeText(text)
    setCopiedIdx(idx)
    setTimeout(() => setCopiedIdx(null), 2000)
  }

  return (
    <Modal
      title={
        milestoneId
          ? `WhatsApp Alerts: ${activeMilestone?.title || 'Academic Milestone'}`
          : 'Automated WhatsApp Milestone Reminders'
      }
      onClose={onClose}
    >
      <div style={{ display: 'flex', flexDirection: 'column', gap: '14px', maxWidth: '680px' }}>
        <ErrorNote error={remindersReq.error} onRetry={remindersReq.reload} />

        {/* Milestone Selector if opened generally */}
        {!milestoneId && availableMilestones.length > 0 && (
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
            <span style={{ fontSize: '0.85rem', fontWeight: 600 }}>Select Milestone:</span>
            <select
              value={selectedMilestoneId}
              onChange={(e) => setSelectedMilestoneId(e.target.value ? Number(e.target.value) : '')}
              style={{ fontSize: '0.85rem', padding: '6px 10px', flex: 1 }}
            >
              <option value="">All Upcoming Milestones ({availableMilestones.length})</option>
              {availableMilestones.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.title} (Due {fmtDate(m.target_date)} • in {m.days_remaining}d)
                </option>
              ))}
            </select>
          </div>
        )}

        {/* Active Milestone Highlight Card */}
        {activeMilestone && (
          <div
            style={{
              padding: '12px 16px',
              background: 'linear-gradient(135deg, #eff6ff 0%, #f0fdf4 100%)',
              border: '1px solid #bfdbfe',
              borderRadius: 'var(--radius)',
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              flexWrap: 'wrap',
              gap: '8px',
            }}
          >
            <div>
              <div style={{ fontWeight: 700, fontSize: '0.98rem', color: '#1e3a8a' }}>
                {activeMilestone.title}
              </div>
              <div className="muted" style={{ fontSize: '0.8rem', marginTop: '2px' }}>
                Target Date: <strong>{fmtDate(activeMilestone.target_date)}</strong> • Category:{' '}
                {activeMilestone.milestone_type.replace('_', ' ').toUpperCase()}
              </div>
            </div>

            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              <span className="badge badge-ok" style={{ fontSize: '0.8rem' }}>
                {activeMilestone.days_remaining > 0
                  ? `In ${activeMilestone.days_remaining} Days`
                  : 'Due Soon'}
              </span>
              <span className="badge badge-neutral">
                {filtered.length} {filtered.length === 1 ? 'Parent' : 'Parents'} Targeted
              </span>
            </div>
          </div>
        )}

        {/* Toolbar: Search & Copy All Broadcast */}
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
          <input
            type="text"
            placeholder="Search student, parent, class or admission no…"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            style={{ fontSize: '0.84rem', padding: '6px 12px', flex: 1, minWidth: '200px' }}
          />

          <button
            type="button"
            className="btn btn-secondary"
            onClick={handleCopyAll}
            disabled={filtered.length === 0}
            style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', fontSize: '0.82rem' }}
          >
            <Icon name="copy" size={15} />
            <span>{copiedAll ? '✓ Copied All Messages!' : 'Copy All Broadcasts'}</span>
          </button>
        </div>

        {remindersReq.loading && !reminders.length && (
          <Loading label="Generating personalized WhatsApp milestone reminders" />
        )}

        {!remindersReq.loading && filtered.length === 0 && (
          <Empty title="No upcoming milestone reminders found">
            All students are up-to-date or no pending milestones match this selection.
          </Empty>
        )}

        {/* Reminders List */}
        {filtered.length > 0 && (
          <div
            style={{
              maxHeight: '380px',
              overflowY: 'auto',
              display: 'flex',
              flexDirection: 'column',
              gap: '10px',
              paddingRight: '4px',
            }}
          >
            {filtered.map((rem, idx) => (
              <div
                key={`${rem.milestone_id}-${rem.student_id}`}
                style={{
                  padding: '12px 14px',
                  background: 'var(--surface-alt)',
                  border: '1px solid var(--line)',
                  borderRadius: 'var(--radius)',
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  gap: '12px',
                }}
              >
                <div style={{ flex: 1 }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                    <span style={{ fontWeight: 650, fontSize: '0.92rem' }}>{rem.student_name}</span>
                    <span className="badge badge-neutral" style={{ fontSize: '0.72rem' }}>
                      Class {rem.class_level}
                    </span>
                    <span className="muted" style={{ fontSize: '0.76rem' }}>
                      Adm: {rem.admission_no}
                    </span>
                  </div>

                  <div className="muted" style={{ fontSize: '0.8rem', marginTop: '3px' }}>
                    Guardian: <strong>{rem.guardian_name}</strong>{' '}
                    {rem.guardian_phone && `(${rem.guardian_phone})`}
                  </div>

                  {/* Message snippet preview */}
                  <div
                    style={{
                      marginTop: '6px',
                      padding: '6px 10px',
                      background: 'var(--surface)',
                      borderRadius: 'var(--radius)',
                      fontSize: '0.75rem',
                      color: 'var(--text)',
                      fontFamily: 'monospace',
                      whiteSpace: 'nowrap',
                      overflow: 'hidden',
                      textOverflow: 'ellipsis',
                      border: '1px dashed var(--line)',
                    }}
                    title={rem.formatted_message}
                  >
                    {rem.formatted_message.replace(/\n+/g, ' ')}
                  </div>
                </div>

                <div style={{ display: 'flex', flexDirection: 'column', gap: '6px', alignItems: 'flex-end', flex: 'none' }}>
                  <a
                    href={rem.whatsapp_url}
                    target="_blank"
                    rel="noreferrer"
                    className="btn btn-primary"
                    style={{
                      background: '#16a34a',
                      borderColor: '#15803d',
                      fontSize: '0.78rem',
                      padding: '5px 12px',
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '6px',
                    }}
                  >
                    <Icon name="whatsapp" size={15} />
                    <span>Send WA</span>
                  </a>

                  <button
                    type="button"
                    className="link"
                    onClick={() => handleCopySingle(rem.formatted_message, idx)}
                    style={{ fontSize: '0.72rem', color: 'var(--muted)' }}
                  >
                    {copiedIdx === idx ? '✓ Copied' : 'Copy Text'}
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}

        <div className="modal-actions" style={{ marginTop: '8px' }}>
          <Button variant="secondary" onClick={onClose}>
            Close
          </Button>
        </div>
      </div>
    </Modal>
  )
}
