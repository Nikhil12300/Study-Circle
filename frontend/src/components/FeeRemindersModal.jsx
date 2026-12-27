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
  inr,
  useAsync,
} from '../ui.jsx'

export default function FeeRemindersModal({ branchId, onClose, onSuccess }) {
  const [filterType, setFilterType] = useState('all_unpaid') // 'all_unpaid', 'overdue', 'upcoming_7d'
  const [search, setSearch] = useState('')
  const [copiedIdx, setCopiedIdx] = useState(null)
  const [copiedAll, setCopiedAll] = useState(false)
  const [broadcasting, setBroadcasting] = useState(false)
  const [broadcastResult, setBroadcastResult] = useState(null)
  const [previewId, setPreviewId] = useState(null)
  const [activeStatementStudentId, setActiveStatementStudentId] = useState(null)

  // Fetch Fee Reminders
  const { data: reminders, loading, error, reload } = useAsync(async () => {
    let url = `/fees/reminders?filter_type=${filterType}`
    if (branchId) url += `&branch_id=${branchId}`
    return (await api.get(url)) || []
  }, [branchId, filterType])

  // Fetch Summary
  const { data: summary, reload: reloadSummary } = useAsync(async () => {
    let url = '/fees/reminders/summary'
    if (branchId) url += `?branch_id=${branchId}`
    return await api.get(url)
  }, [branchId])

  // Student statement modal state
  const { data: statementData, loading: statementLoading } = useAsync(async () => {
    if (!activeStatementStudentId) return null
    return await api.get(`/fees/students/${activeStatementStudentId}/balance-summary`)
  }, [activeStatementStudentId])

  const reminderList = reminders || []

  // Filtered by search
  const filtered = useMemo(() => {
    if (!search.trim()) return reminderList
    const q = search.toLowerCase()
    return reminderList.filter((r) => {
      return (
        r.student_name?.toLowerCase().includes(q) ||
        r.admission_no?.toLowerCase().includes(q) ||
        r.guardian_name?.toLowerCase().includes(q) ||
        r.guardian_phone?.includes(q) ||
        r.invoice_title?.toLowerCase().includes(q) ||
        r.batch_name?.toLowerCase().includes(q)
      )
    })
  }, [reminderList, search])

  // Single reminder dispatch
  const handleSingleSent = async (r, channel = 'whatsapp') => {
    const destUrl = channel === 'whatsapp' ? r.whatsapp_url : r.sms_url
    window.open(destUrl, '_blank', 'noopener,noreferrer')
    try {
      await api.post(`/fees/invoices/${r.invoice_id}/send-reminder?channel=${channel}`)
      await reload()
      await reloadSummary()
      if (onSuccess) onSuccess()
    } catch (err) {
      console.error('Failed to log reminder dispatch:', err)
    }
  }

  // Bulk broadcast
  const handleBroadcast = async (channel = 'whatsapp', forceAll = false) => {
    const targetLabel = filterType === 'overdue' ? 'Overdue Installments' : filterType === 'upcoming_7d' ? 'Upcoming Due (7 Days)' : 'Unpaid Invoices'
    if (!window.confirm(`Broadcast ${channel.toUpperCase()} fee reminders for ${targetLabel}?`)) {
      return
    }

    setBroadcasting(true)
    setBroadcastResult(null)
    try {
      const res = await api.post('/fees/reminders/broadcast', {
        branch_id: branchId || null,
        filter_type: filterType,
        channel,
        force_all: forceAll,
      })
      setBroadcastResult(`✓ Dispatched ${res.reminders_dispatched} ${channel.toUpperCase()} reminder(s) successfully!`)
      await reload()
      await reloadSummary()
      if (onSuccess) onSuccess()
    } catch (err) {
      alert(err?.message || 'Failed to broadcast fee reminders')
    } finally {
      setBroadcasting(false)
    }
  }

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
          `=== [FEE REMINDER #${i + 1}] ${r.guardian_name} (${r.guardian_phone || 'No phone'}) ===\n` +
          `Student: ${r.student_name} (${r.admission_no}) | Due: ${r.due_date} | Bal: ₹${r.balance_amount}\n\n` +
          r.whatsapp_message
      )
      .join('\n\n' + '='.repeat(45) + '\n\n')
    navigator.clipboard.writeText(text)
    setCopiedAll(true)
    setTimeout(() => setCopiedAll(false), 2500)
  }

  return (
    <Modal title="Automated WhatsApp & SMS Fee Installment Gateway" onClose={onClose}>
      <div style={{ display: 'flex', flexDirection: 'column', gap: '14px', maxWidth: '780px' }}>
        <ErrorNote error={error} onRetry={reload} />

        {/* High-level KPI Summary Bar */}
        {summary && (
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(160px, 1fr))', gap: '10px' }}>
            <div style={{ padding: '12px', background: '#fef2f2', border: '1px solid #fecaca', borderRadius: '8px', textAlign: 'center' }}>
              <div style={{ fontSize: '11px', color: '#991b1b', fontWeight: 600, textTransform: 'uppercase' }}>
                Total Outstanding
              </div>
              <div style={{ fontSize: '22px', fontWeight: 700, color: '#dc2626', marginTop: '2px' }}>
                ₹{summary.total_outstanding_amount.toLocaleString('en-IN')}
              </div>
              <div style={{ fontSize: '11px', color: '#7f1d1d' }}>Across all unpaid</div>
            </div>

            <div style={{ padding: '12px', background: '#fff1f2', border: '1px solid #ffe4e6', borderRadius: '8px', textAlign: 'center' }}>
              <div style={{ fontSize: '11px', color: '#9f1239', fontWeight: 600, textTransform: 'uppercase' }}>
                Overdue Installments
              </div>
              <div style={{ fontSize: '22px', fontWeight: 700, color: '#e11d48', marginTop: '2px' }}>
                {summary.total_overdue_invoices}
              </div>
              <div style={{ fontSize: '11px', color: '#881337' }}>Action Required</div>
            </div>

            <div style={{ padding: '12px', background: '#fffbeb', border: '1px solid #fef3c7', borderRadius: '8px', textAlign: 'center' }}>
              <div style={{ fontSize: '11px', color: '#92400e', fontWeight: 600, textTransform: 'uppercase' }}>
                Due in Next 7 Days
              </div>
              <div style={{ fontSize: '22px', fontWeight: 700, color: '#d97706', marginTop: '2px' }}>
                {summary.total_upcoming_invoices}
              </div>
              <div style={{ fontSize: '11px', color: '#78350f' }}>Advance Reminders</div>
            </div>

            <div style={{ padding: '12px', background: '#f0fdf4', border: '1px solid #bbf7d0', borderRadius: '8px', textAlign: 'center' }}>
              <div style={{ fontSize: '11px', color: '#166534', fontWeight: 600, textTransform: 'uppercase' }}>
                Notified Today
              </div>
              <div style={{ fontSize: '22px', fontWeight: 700, color: '#16a34a', marginTop: '2px' }}>
                {summary.reminders_sent_today}
              </div>
              <div style={{ fontSize: '11px', color: '#14532d' }}>Logged Alerts</div>
            </div>
          </div>
        )}

        {/* Broadcast Action Header */}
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
            <div style={{ fontWeight: 700, fontSize: '13px', color: '#0f172a' }}>
              ⚡ Automated Installment Reminders Dispatch
            </div>
            <div style={{ fontSize: '12px', color: '#64748b' }}>
              Sends fee item details, outstanding balance, and campus payment desk contact.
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
              disabled={broadcasting || filtered.length === 0}
              onClick={() => handleBroadcast('whatsapp', false)}
            >
              <Icon name="whatsapp" size={16} />
              <span>{broadcasting ? 'Broadcasting…' : `Broadcast WhatsApp (${filtered.length})`}</span>
            </button>

            <button
              type="button"
              className="btn btn-secondary"
              style={{ fontSize: '12px', padding: '6px 12px' }}
              disabled={broadcasting || filtered.length === 0}
              onClick={() => handleBroadcast('sms', false)}
            >
              📱 Broadcast SMS
            </button>
          </div>
        </div>

        {broadcastResult && (
          <div style={{ padding: '8px 12px', background: '#ecfdf5', border: '1px solid #a7f3d0', borderRadius: '6px', color: '#065f46', fontSize: '12px' }}>
            {broadcastResult}
          </div>
        )}

        {/* Filter Pills, Search & Copy All */}
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '10px' }}>
          <div style={{ display: 'flex', gap: '6px' }}>
            <button
              type="button"
              className={`pill ${filterType === 'all_unpaid' ? 'pill-blue' : ''}`}
              style={{ cursor: 'pointer', border: filterType === 'all_unpaid' ? 'none' : '1px solid #cbd5e1', background: filterType === 'all_unpaid' ? undefined : '#fff', color: filterType === 'all_unpaid' ? undefined : '#475569' }}
              onClick={() => setFilterType('all_unpaid')}
            >
              All Unpaid ({summary?.total_unpaid_invoices ?? '...'})
            </button>
            <button
              type="button"
              className={`pill ${filterType === 'overdue' ? 'pill-red' : ''}`}
              style={{ cursor: 'pointer', border: filterType === 'overdue' ? 'none' : '1px solid #cbd5e1', background: filterType === 'overdue' ? undefined : '#fff', color: filterType === 'overdue' ? undefined : '#475569' }}
              onClick={() => setFilterType('overdue')}
            >
              Overdue ({summary?.total_overdue_invoices ?? '...'})
            </button>
            <button
              type="button"
              className={`pill ${filterType === 'upcoming_7d' ? 'pill-amber' : ''}`}
              style={{ cursor: 'pointer', border: filterType === 'upcoming_7d' ? 'none' : '1px solid #cbd5e1', background: filterType === 'upcoming_7d' ? undefined : '#fff', color: filterType === 'upcoming_7d' ? undefined : '#475569' }}
              onClick={() => setFilterType('upcoming_7d')}
            >
              Due in 7 Days ({summary?.total_upcoming_invoices ?? '...'})
            </button>
          </div>

          <div style={{ display: 'flex', gap: '8px', flex: 1, minWidth: '220px', justifyContent: 'flex-end' }}>
            <input
              type="text"
              placeholder="Search student, parent, roll no, invoice…"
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

        {loading && <Loading label="Calculating fee installments and pending balance schedules..." />}

        {!loading && filtered.length === 0 && (
          <Empty title="No fee installments match this filter">
            {reminderList.length === 0
              ? 'All fee installments are fully cleared! No pending reminders found.'
              : 'No fee records match the selected filter or search terms.'}
          </Empty>
        )}

        {/* Reminders List */}
        {filtered.length > 0 && (
          <div style={{ maxHeight: '420px', overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: '10px' }}>
            {filtered.map((r, idx) => {
              const isOverdue = r.days_until_due < 0
              const isDueToday = r.days_until_due === 0
              const isSent = Boolean(r.reminder_sent_at)
              const isPreviewing = previewId === r.invoice_id

              return (
                <div
                  key={r.invoice_id}
                  style={{
                    padding: '12px 14px',
                    background: isOverdue ? '#fffdfd' : '#ffffff',
                    border: isOverdue ? '1px solid #fca5a5' : isDueToday ? '1px solid #fed7aa' : '1px solid #e2e8f0',
                    borderRadius: '8px',
                    boxShadow: '0 1px 3px rgba(0,0,0,0.03)',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: '8px',
                  }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '8px' }}>
                    <div>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                        <span style={{ fontWeight: 700, fontSize: '14px', color: '#0f172a' }}>{r.student_name}</span>
                        <span style={{ fontSize: '12px', color: '#64748b' }}>
                          (Adm: {r.admission_no} &bull; Class {r.class_level})
                        </span>
                        <span
                          className={`pill ${isOverdue ? 'pill-red' : isDueToday ? 'pill-amber' : 'pill-blue'}`}
                          style={{ fontSize: '11px', fontWeight: 700 }}
                        >
                          {isOverdue
                            ? `🚨 ${Math.abs(r.days_until_due)}d Overdue`
                            : isDueToday
                            ? '📅 Due Today'
                            : `🔔 Due in ${r.days_until_due}d`}
                        </span>
                        {isSent ? (
                          <span className="pill pill-green" style={{ fontSize: '11px' }}>
                            ✓ Sent ({new Date(r.reminder_sent_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })})
                          </span>
                        ) : (
                          <span className="pill pill-amber" style={{ fontSize: '11px' }}>
                            ⏳ Pending
                          </span>
                        )}
                      </div>

                      <div style={{ fontSize: '13px', color: '#0f172a', marginTop: '3px' }}>
                        <strong>{r.invoice_title}</strong> {r.batch_name ? `• ${r.batch_name}` : ''} &bull; Due: <strong>{fmtDate(r.due_date)}</strong>
                      </div>

                      <div style={{ fontSize: '12px', color: '#475569', marginTop: '2px' }}>
                        Total: <strong>₹{r.total_amount.toLocaleString('en-IN')}</strong> &bull; Paid: ₹{r.paid_amount.toLocaleString('en-IN')} &bull;{' '}
                        Balance Due: <strong style={{ color: '#dc2626' }}>₹{r.balance_amount.toLocaleString('en-IN')}</strong> &bull;{' '}
                        Parent: <strong>{r.guardian_name || 'Guardian'}</strong> (📞 +{r.guardian_phone || 'N/A'})
                      </div>
                    </div>

                    {/* Action buttons */}
                    <div style={{ display: 'flex', gap: '6px', alignItems: 'center' }}>
                      <button
                        type="button"
                        className="btn btn-secondary"
                        onClick={() => setActiveStatementStudentId(r.student_id)}
                        style={{ fontSize: '11px', padding: '4px 8px' }}
                        title="View consolidated fee account statement"
                      >
                        Statement
                      </button>

                      <button
                        type="button"
                        className="btn btn-secondary"
                        onClick={() => setPreviewId(isPreviewing ? null : r.invoice_id)}
                        style={{ fontSize: '11px', padding: '4px 8px' }}
                      >
                        {isPreviewing ? 'Hide Text' : 'Preview'}
                      </button>

                      <button
                        type="button"
                        className="btn btn-secondary"
                        onClick={() => handleCopySingle(r.whatsapp_message, idx)}
                        style={{ fontSize: '11px', padding: '4px 8px' }}
                      >
                        {copiedIdx === idx ? '✓' : 'Copy'}
                      </button>

                      <button
                        type="button"
                        className="btn btn-secondary"
                        onClick={() => handleSingleSent(r, 'sms')}
                        style={{ fontSize: '11px', padding: '4px 10px' }}
                      >
                        📱 SMS
                      </button>

                      <button
                        type="button"
                        className="btn btn-primary"
                        onClick={() => handleSingleSent(r, 'whatsapp')}
                        style={{
                          padding: '4px 12px',
                          fontSize: '11px',
                          background: '#16a34a',
                          borderColor: '#15803d',
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: '4px',
                        }}
                      >
                        <Icon name="whatsapp" size={14} />
                        <span>Send WA</span>
                      </button>
                    </div>
                  </div>

                  {/* Message Preview Accordion */}
                  {isPreviewing && (
                    <div style={{ padding: '10px 12px', background: '#f8fafc', borderRadius: '6px', fontSize: '12px', fontFamily: 'monospace', whiteSpace: 'pre-wrap', color: '#1e293b', borderLeft: '3px solid #16a34a' }}>
                      {r.whatsapp_message}
                    </div>
                  )}
                </div>
              )
            })}
          </div>
        )}

        {/* Statement of Account Modal Sub-layer */}
        {activeStatementStudentId && statementData && (
          <div
            style={{
              padding: '14px',
              background: '#f8fafc',
              border: '1px solid #cbd5e1',
              borderRadius: '8px',
              marginTop: '10px',
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px' }}>
              <div style={{ fontWeight: 700, fontSize: '13px' }}>
                📊 Consolidated Account Statement: {statementData.student_name}
              </div>
              <button
                type="button"
                className="btn btn-secondary"
                style={{ fontSize: '11px', padding: '2px 8px' }}
                onClick={() => setActiveStatementStudentId(null)}
              >
                Close Statement
              </button>
            </div>

            <div style={{ display: 'flex', gap: '16px', fontSize: '12px', marginBottom: '8px' }}>
              <span>Total Billed: <strong>₹{statementData.total_billed.toLocaleString('en-IN')}</strong></span>
              <span>Total Paid: <strong>₹{statementData.total_paid.toLocaleString('en-IN')}</strong></span>
              <span>Outstanding: <strong style={{ color: '#dc2626' }}>₹{statementData.total_balance.toLocaleString('en-IN')}</strong></span>
              <span>Unpaid Items: <strong>{statementData.unpaid_invoices_count}</strong></span>
            </div>

            <div style={{ display: 'flex', gap: '8px' }}>
              <a
                href={statementData.whatsapp_url}
                target="_blank"
                rel="noreferrer"
                className="btn btn-primary"
                style={{
                  background: '#16a34a',
                  borderColor: '#15803d',
                  fontSize: '11px',
                  padding: '4px 12px',
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '6px',
                }}
              >
                <Icon name="whatsapp" size={14} />
                <span>Send Complete Statement to Parent</span>
              </a>
            </div>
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
