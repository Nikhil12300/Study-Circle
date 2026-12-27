import { useMemo, useState } from 'react'
import { api } from '../api.js'
import {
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

export default function PTMRemindersModal({ event, onClose, onSuccess }) {
  const [filterMode, setFilterMode] = useState('all') // 'all', 'pending', 'sent'
  const [search, setSearch] = useState('')
  const [copiedAll, setCopiedAll] = useState(false)
  const [copiedIdx, setCopiedIdx] = useState(null)
  const [dispatchingAll, setDispatchingAll] = useState(false)
  const [dispatchResult, setDispatchResult] = useState(null)
  const [previewSlotId, setPreviewSlotId] = useState(null)

  // Fetch reminders for the event
  const { data: reminders, loading, error, reload } = useAsync(async () => {
    if (!event?.id) return []
    return (await api.get(`/ptm/events/${event.id}/reminders`)) || []
  }, [event?.id])

  const reminderList = reminders || []

  // Stats
  const totalBooked = reminderList.length
  const dispatchedCount = reminderList.filter((r) => r.reminder_sent_at).length
  const pendingCount = totalBooked - dispatchedCount

  // Filtered list
  const filtered = useMemo(() => {
    return reminderList.filter((r) => {
      if (filterMode === 'pending' && r.reminder_sent_at) return false
      if (filterMode === 'sent' && !r.reminder_sent_at) return false

      if (search.trim()) {
        const q = search.toLowerCase()
        const match =
          r.student_name?.toLowerCase().includes(q) ||
          r.admission_no?.toLowerCase().includes(q) ||
          r.parent_name?.toLowerCase().includes(q) ||
          r.parent_phone?.includes(q) ||
          r.faculty_name?.toLowerCase().includes(q) ||
          r.faculty_subject?.toLowerCase().includes(q) ||
          r.room_name?.toLowerCase().includes(q)
        if (!match) return false
      }
      return true
    })
  }, [reminderList, filterMode, search])

  // Single reminder mark dispatched
  const handleSingleSent = async (slotId, waUrl) => {
    // Open WhatsApp Web
    window.open(waUrl, '_blank', 'noopener,noreferrer')
    try {
      await api.post(`/ptm/slots/${slotId}/send-reminder`)
      await reload()
      if (onSuccess) onSuccess()
    } catch (err) {
      console.error('Failed to log reminder dispatch:', err)
    }
  }

  // Batch broadcast
  const handleBroadcastAll = async (forceAll = false) => {
    if (!event?.id) return
    const countToDispatch = forceAll ? totalBooked : pendingCount
    if (
      !window.confirm(
        `Are you sure you want to mark ${countToDispatch} WhatsApp reminder(s) as dispatched for "${event.title}"?`
      )
    ) {
      return
    }

    setDispatchingAll(true)
    setDispatchResult(null)
    try {
      const res = await api.post(`/ptm/events/${event.id}/broadcast-reminders?force_all=${forceAll}`)
      setDispatchResult(`Successfully dispatched ${res.reminders_dispatched} reminder(s)!`)
      await reload()
      if (onSuccess) onSuccess()
    } catch (err) {
      alert(err?.message || 'Failed to broadcast reminders')
    } finally {
      setDispatchingAll(false)
    }
  }

  // Copy text handlers
  const handleCopySingle = (text, idx) => {
    navigator.clipboard.writeText(text)
    setCopiedIdx(idx)
    setTimeout(() => setCopiedIdx(null), 2000)
  }

  const handleCopyAll = () => {
    if (!filtered.length) return
    const text = filtered
      .map(
        (r, i) =>
          `=== [PTM REMINDER #${i + 1}] ${r.parent_name} (${r.parent_phone || 'No Phone'}) ===\n` +
          `Student: ${r.student_name} (${r.admission_no}) | Slot: ${r.start_time} - ${r.end_time}\n\n` +
          r.message_text
      )
      .join('\n\n' + '='.repeat(45) + '\n\n')
    navigator.clipboard.writeText(text)
    setCopiedAll(true)
    setTimeout(() => setCopiedAll(false), 2500)
  }

  return (
    <Modal
      title={`Automated WhatsApp Reminders: ${event?.title || 'PTM Meeting'}`}
      onClose={onClose}
    >
      <div style={{ display: 'flex', flexDirection: 'column', gap: '14px', maxWidth: '780px' }}>
        <ErrorNote error={error} onRetry={reload} />

        {/* Event Context Banner */}
        <div
          style={{
            padding: '14px 18px',
            background: 'linear-gradient(135deg, #0f172a 0%, #1e293b 100%)',
            color: '#f8fafc',
            borderRadius: '10px',
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            flexWrap: 'wrap',
            gap: '12px',
          }}
        >
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              <span className="pill pill-green" style={{ background: '#16a34a', color: '#ffffff', fontSize: '11px' }}>
                WhatsApp Dispatch Center
              </span>
              <span style={{ fontSize: '12px', color: '#94a3b8' }}>
                📍 {event?.branch_name} Campus
              </span>
            </div>
            <h4 style={{ margin: '6px 0 2px', fontSize: '16px', color: '#ffffff' }}>
              {event?.title}
            </h4>
            <div style={{ fontSize: '13px', color: '#cbd5e1' }}>
              📅 {fmtDate(event?.event_date)} &bull; ⏰ {event?.start_time} — {event?.end_time}
            </div>
          </div>

          {/* Quick Metrics */}
          <div style={{ display: 'flex', gap: '12px', textAlign: 'center' }}>
            <div
              style={{
                background: 'rgba(255,255,255,0.08)',
                padding: '8px 14px',
                borderRadius: '8px',
              }}
            >
              <div style={{ fontSize: '20px', fontWeight: 700, color: '#38bdf8' }}>
                {totalBooked}
              </div>
              <div style={{ fontSize: '11px', color: '#94a3b8' }}>Booked</div>
            </div>

            <div
              style={{
                background: 'rgba(255,255,255,0.08)',
                padding: '8px 14px',
                borderRadius: '8px',
              }}
            >
              <div style={{ fontSize: '20px', fontWeight: 700, color: '#f59e0b' }}>
                {pendingCount}
              </div>
              <div style={{ fontSize: '11px', color: '#94a3b8' }}>Pending</div>
            </div>

            <div
              style={{
                background: 'rgba(255,255,255,0.08)',
                padding: '8px 14px',
                borderRadius: '8px',
              }}
            >
              <div style={{ fontSize: '20px', fontWeight: 700, color: '#4ade80' }}>
                {dispatchedCount}
              </div>
              <div style={{ fontSize: '11px', color: '#94a3b8' }}>Sent</div>
            </div>
          </div>
        </div>

        {/* Broadcast Action Bar */}
        <div
          style={{
            background: '#f8fafc',
            border: '1px solid #e2e8f0',
            borderRadius: '8px',
            padding: '12px 16px',
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            flexWrap: 'wrap',
            gap: '10px',
          }}
        >
          <div>
            <div style={{ fontWeight: 650, fontSize: '13px', color: '#0f172a' }}>
              ⚡ Batch WhatsApp Notification Broadcast
            </div>
            <div style={{ fontSize: '12px', color: '#64748b' }}>
              Dispatches automated reminder messages with time slots, cabin desk & directions.
            </div>
          </div>

          <div style={{ display: 'flex', gap: '8px' }}>
            <button
              type="button"
              className="btn btn-primary"
              style={{
                background: '#16a34a',
                borderColor: '#15803d',
                fontSize: '12px',
                padding: '6px 14px',
                display: 'inline-flex',
                alignItems: 'center',
                gap: '6px',
              }}
              disabled={dispatchingAll || pendingCount === 0}
              onClick={() => handleBroadcastAll(false)}
            >
              <Icon name="whatsapp" size={16} />
              <span>
                {dispatchingAll
                  ? 'Dispatching…'
                  : `Dispatch ${pendingCount} Pending Reminders`}
              </span>
            </button>

            {dispatchedCount > 0 && (
              <button
                type="button"
                className="btn btn-secondary"
                style={{ fontSize: '12px', padding: '6px 12px' }}
                disabled={dispatchingAll}
                onClick={() => handleBroadcastAll(true)}
                title="Force re-send reminders to all booked parents"
              >
                Re-Dispatch All ({totalBooked})
              </button>
            )}
          </div>
        </div>

        {dispatchResult && (
          <div
            style={{
              padding: '10px 14px',
              background: '#ecfdf5',
              border: '1px solid #a7f3d0',
              borderRadius: '8px',
              color: '#065f46',
              fontSize: '13px',
              display: 'flex',
              alignItems: 'center',
              gap: '8px',
            }}
          >
            <span>✓</span>
            <span>{dispatchResult}</span>
          </div>
        )}

        {/* Toolbar: Filters, Search & Copy All */}
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            gap: '10px',
            flexWrap: 'wrap',
          }}
        >
          <div style={{ display: 'flex', gap: '6px' }}>
            <button
              type="button"
              className={`pill ${filterMode === 'all' ? 'pill-blue' : ''}`}
              style={{
                cursor: 'pointer',
                border: filterMode === 'all' ? 'none' : '1px solid #cbd5e1',
                background: filterMode === 'all' ? undefined : '#ffffff',
                color: filterMode === 'all' ? undefined : '#475569',
              }}
              onClick={() => setFilterMode('all')}
            >
              All Booked ({totalBooked})
            </button>
            <button
              type="button"
              className={`pill ${filterMode === 'pending' ? 'pill-amber' : ''}`}
              style={{
                cursor: 'pointer',
                border: filterMode === 'pending' ? 'none' : '1px solid #cbd5e1',
                background: filterMode === 'pending' ? undefined : '#ffffff',
                color: filterMode === 'pending' ? undefined : '#475569',
              }}
              onClick={() => setFilterMode('pending')}
            >
              Pending ({pendingCount})
            </button>
            <button
              type="button"
              className={`pill ${filterMode === 'sent' ? 'pill-green' : ''}`}
              style={{
                cursor: 'pointer',
                border: filterMode === 'sent' ? 'none' : '1px solid #cbd5e1',
                background: filterMode === 'sent' ? undefined : '#ffffff',
                color: filterMode === 'sent' ? undefined : '#475569',
              }}
              onClick={() => setFilterMode('sent')}
            >
              Dispatched ({dispatchedCount})
            </button>
          </div>

          <div style={{ display: 'flex', gap: '8px', flex: 1, minWidth: '240px', justifyContent: 'flex-end' }}>
            <input
              type="text"
              placeholder="Search student, parent, roll no, faculty…"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              style={{ fontSize: '12px', padding: '6px 10px', width: '220px' }}
            />
            <button
              type="button"
              className="btn btn-secondary"
              onClick={handleCopyAll}
              disabled={filtered.length === 0}
              style={{ fontSize: '12px', padding: '6px 10px', display: 'inline-flex', alignItems: 'center', gap: '4px' }}
            >
              <Icon name="copy" size={14} />
              <span>{copiedAll ? '✓ Copied All!' : 'Copy All'}</span>
            </button>
          </div>
        </div>

        {loading && <Loading label="Loading booked PTM appointments and WhatsApp payloads..." />}

        {!loading && filtered.length === 0 && (
          <Empty title="No appointments match this filter">
            {totalBooked === 0
              ? 'No parents have reserved consultation slots for this PTM event yet.'
              : 'No appointments match the selected filter or search terms.'}
          </Empty>
        )}

        {/* Reminders Cards List */}
        {filtered.length > 0 && (
          <div
            style={{
              maxHeight: '420px',
              overflowY: 'auto',
              display: 'flex',
              flexDirection: 'column',
              gap: '10px',
              paddingRight: '4px',
            }}
          >
            {filtered.map((rem, idx) => {
              const isSent = Boolean(rem.reminder_sent_at)
              const isPreviewing = previewSlotId === rem.slot_id

              return (
                <div
                  key={rem.slot_id}
                  style={{
                    padding: '12px 14px',
                    background: isSent ? '#f8fafc' : '#ffffff',
                    border: isSent ? '1px solid #e2e8f0' : '1px solid #bfdbfe',
                    borderRadius: '8px',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: '8px',
                    boxShadow: '0 1px 3px rgba(0,0,0,0.03)',
                  }}
                >
                  <div
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      flexWrap: 'wrap',
                      gap: '8px',
                    }}
                  >
                    <div>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                        <span style={{ fontWeight: 700, fontSize: '14px', color: '#0f172a' }}>
                          ⏰ {rem.start_time} — {rem.end_time}
                        </span>
                        <span className="pill pill-purple" style={{ fontSize: '11px' }}>
                          📍 {rem.room_name}
                        </span>
                        {isSent ? (
                          <span className="pill pill-green" style={{ fontSize: '11px' }}>
                            ✓ Sent ({new Date(rem.reminder_sent_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })})
                          </span>
                        ) : (
                          <span className="pill pill-amber" style={{ fontSize: '11px' }}>
                            ⏳ Pending Dispatch
                          </span>
                        )}
                      </div>

                      <div style={{ marginTop: '4px', fontSize: '13px' }}>
                        <strong>{rem.student_name}</strong>{' '}
                        <span style={{ color: '#64748b' }}>
                          (Adm: {rem.admission_no || 'N/A'}{rem.class_level ? ` &bull; Class ${rem.class_level}` : ''})
                        </span>
                        {' '}&bull; Teacher: <strong>{rem.faculty_name}</strong> ({rem.faculty_subject})
                      </div>

                      <div style={{ fontSize: '12px', color: '#475569', marginTop: '2px' }}>
                        Parent: <strong>{rem.parent_name || 'Guardian'}</strong>{' '}
                        {rem.parent_phone && `(📞 +${rem.parent_phone})`}
                      </div>

                      {rem.parent_notes && (
                        <div
                          style={{
                            marginTop: '4px',
                            fontSize: '11px',
                            color: '#0369a1',
                            fontStyle: 'italic',
                          }}
                        >
                          Agenda: “{rem.parent_notes}”
                        </div>
                      )}
                    </div>

                    {/* Action buttons */}
                    <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                      <button
                        type="button"
                        className="btn btn-secondary"
                        onClick={() => setPreviewSlotId(isPreviewing ? null : rem.slot_id)}
                        style={{ fontSize: '11px', padding: '5px 8px' }}
                      >
                        {isPreviewing ? 'Hide Text' : 'Preview Msg'}
                      </button>

                      <button
                        type="button"
                        className="btn btn-secondary"
                        onClick={() => handleCopySingle(rem.message_text, idx)}
                        style={{ fontSize: '11px', padding: '5px 8px' }}
                      >
                        {copiedIdx === idx ? '✓ Copied' : 'Copy'}
                      </button>

                      <button
                        type="button"
                        className="btn btn-primary"
                        style={{
                          background: '#16a34a',
                          borderColor: '#15803d',
                          fontSize: '11px',
                          padding: '5px 12px',
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: '6px',
                        }}
                        onClick={() => handleSingleSent(rem.slot_id, rem.whatsapp_url)}
                      >
                        <Icon name="whatsapp" size={14} />
                        <span>{isSent ? 'Re-Send WA' : 'Send WA'}</span>
                      </button>
                    </div>
                  </div>

                  {/* WhatsApp Message Preview Accordion */}
                  {isPreviewing && (
                    <div
                      style={{
                        padding: '10px 12px',
                        background: '#f1f5f9',
                        borderRadius: '6px',
                        fontSize: '12px',
                        fontFamily: 'monospace',
                        whiteSpace: 'pre-wrap',
                        color: '#1e293b',
                        borderLeft: '3px solid #16a34a',
                      }}
                    >
                      {rem.message_text}
                    </div>
                  )}
                </div>
              )
            })}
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
