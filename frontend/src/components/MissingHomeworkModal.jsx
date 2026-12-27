import { useState } from 'react'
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

export function MissingHomeworkModal({ assignmentId, assignmentTitle, onClose }) {
  const [copiedAll, setCopiedAll] = useState(false)
  const [copiedIdx, setCopiedIdx] = useState(null)

  const alertsReq = useAsync(
    () => api.get(`/assignments/${assignmentId}/alerts`),
    [assignmentId]
  )

  const alerts = alertsReq.data || []

  const handleCopyAll = () => {
    if (!alerts.length) return
    const text = alerts
      .map((a, i) => `=== MISSING HOMEWORK #${i + 1} (${a.guardian_phone || 'No phone'}) ===\n${a.formatted_message}`)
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
    <Modal title={`Missing Homework Alerts: ${assignmentTitle || 'Assignment'}`} onClose={onClose}>
      <div style={{ display: 'flex', flexDirection: 'column', gap: '14px', maxWidth: '640px' }}>
        <ErrorNote error={alertsReq.error} onRetry={alertsReq.reload} />

        {alerts.length > 0 && (
          <div
            style={{
              padding: '12px 16px',
              background: '#fff1f2',
              border: '1px solid #fecdd3',
              borderRadius: 'var(--radius)',
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              flexWrap: 'wrap',
              gap: '8px',
            }}
          >
            <div>
              <div style={{ fontWeight: 700, fontSize: '0.95rem', color: '#9f1239' }}>
                ⚠️ {alerts.length} {alerts.length === 1 ? 'Student' : 'Students'} Pending Submission
              </div>
              <div className="muted" style={{ fontSize: '0.8rem', marginTop: '2px' }}>
                Due was <strong>{fmtDate(alerts[0].due_date)}</strong> • Send individual WhatsApp notices to parents.
              </div>
            </div>

            <button
              type="button"
              className="btn btn-secondary"
              onClick={handleCopyAll}
              style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', fontSize: '0.82rem' }}
            >
              <Icon name="copy" size={15} />
              <span>{copiedAll ? '✓ Copied All!' : 'Copy All Broadcasts'}</span>
            </button>
          </div>
        )}

        {alertsReq.loading && !alerts.length && (
          <Loading label="Checking pending student submissions" />
        )}

        {!alertsReq.loading && alerts.length === 0 && (
          <Empty title="Great job! No missing homework">
            All enrolled batch students have turned in this assignment.
          </Empty>
        )}

        {/* List of Missing Students */}
        {alerts.length > 0 && (
          <div
            style={{
              maxHeight: '360px',
              overflowY: 'auto',
              display: 'flex',
              flexDirection: 'column',
              gap: '10px',
              paddingRight: '4px',
            }}
          >
            {alerts.map((al, idx) => (
              <div
                key={al.student_id}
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
                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                    <span style={{ fontWeight: 650, fontSize: '0.92rem' }}>{al.student_name}</span>
                    <span className="muted" style={{ fontSize: '0.78rem' }}>
                      Adm: {al.admission_no}
                    </span>
                  </div>

                  <div className="muted" style={{ fontSize: '0.8rem', marginTop: '3px' }}>
                    Guardian: <strong>{al.guardian_name}</strong>{' '}
                    {al.guardian_phone && `(${al.guardian_phone})`}
                  </div>

                  <div
                    style={{
                      marginTop: '6px',
                      padding: '6px 10px',
                      background: 'var(--surface)',
                      borderRadius: 'var(--radius)',
                      fontSize: '0.74rem',
                      fontFamily: 'monospace',
                      whiteSpace: 'nowrap',
                      overflow: 'hidden',
                      textOverflow: 'ellipsis',
                      border: '1px dashed var(--line)',
                    }}
                    title={al.formatted_message}
                  >
                    {al.formatted_message.replace(/\n+/g, ' ')}
                  </div>
                </div>

                <div style={{ display: 'flex', flexDirection: 'column', gap: '6px', alignItems: 'flex-end', flex: 'none' }}>
                  <a
                    href={al.whatsapp_url}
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
                    onClick={() => handleCopySingle(al.formatted_message, idx)}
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
