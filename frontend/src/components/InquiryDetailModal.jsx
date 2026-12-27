import React, { useState } from 'react'
import { api } from '../api.js'
import { Modal, Button, Icon, Field, ErrorNote, fmtDate } from '../ui.jsx'

export function cleanPhone(phone) {
  if (!phone) return ''
  const digits = String(phone).replace(/\D/g, '')
  if (digits.length === 10) return `91${digits}`
  if (digits.length === 12 && digits.startsWith('91')) return digits
  return digits
}

const LOSS_REASONS = [
  'Joined Another Institute (Allen / Aakash / Local)',
  'Coaching Fee Budget Issue',
  'Lecture Timing / Slot Clash with School',
  'Distance / Commute from Surat Area',
  'Decided for Self-Study / Home Tuition',
  'Relocated from Surat',
  'Not Answering Calls / Disconnected',
]

export function InquiryDetailModal({ inquiry, onClose, onUpdated, batches = [] }) {
  const [activeAction, setActiveAction] = useState(null) // 'followup' | 'demo' | 'admit' | 'lost' | null
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState(null)
  const [admissionSuccess, setAdmissionSuccess] = useState(null)
  const [demoInviteSuccess, setDemoInviteSuccess] = useState(null)

  // Follow-up form state
  const [interactionType, setInteractionType] = useState('phone_call')
  const [followupNotes, setFollowupNotes] = useState('')
  const [followupOutcome, setFollowupOutcome] = useState('Spoke with parent')
  const [nextDate, setNextDate] = useState('')
  const [updateStatus, setUpdateStatus] = useState('')

  // Demo scheduling form state
  const [demoBatchId, setDemoBatchId] = useState(batches[0]?.id || '')
  const [demoDate, setDemoDate] = useState(new Date().toISOString().slice(0, 10))
  const [demoNotes, setDemoNotes] = useState('')

  // Admission conversion form state
  const [admissionBatchId, setAdmissionBatchId] = useState(batches[0]?.id || '')
  const [admissionFee, setAdmissionFee] = useState(25000)
  const [initialPayment, setInitialPayment] = useState(10000)
  const [paymentMethod, setPaymentMethod] = useState('upi')

  // Loss reason state
  const [lossReason, setLossReason] = useState(LOSS_REASONS[0])

  const cleanP = cleanPhone(inquiry.phone)
  const waGreeting = encodeURIComponent(
    `Hello ${inquiry.guardian_name}, greetings from Study Circle Surat (${inquiry.branch_name}). We are following up regarding coaching for ${inquiry.student_name} (Class ${inquiry.class_level}th). When would be a good time to speak?`
  )
  const directWaUrl = `https://api.whatsapp.com/send?phone=${cleanP}&text=${waGreeting}`

  const handleAddFollowup = async (e) => {
    e.preventDefault()
    setLoading(true)
    setError(null)
    try {
      await api.post(`/inquiries/${inquiry.id}/followups`, {
        interaction_type: interactionType,
        notes: followupNotes.trim(),
        outcome: followupOutcome.trim(),
        next_followup_date: nextDate || undefined,
        update_status: updateStatus || undefined,
      })
      setActiveAction(null)
      setFollowupNotes('')
      if (onUpdated) onUpdated()
    } catch (err) {
      setError(err.message || 'Failed to log follow-up')
    } finally {
      setLoading(false)
    }
  }

  const handleScheduleDemo = async (e) => {
    e.preventDefault()
    setLoading(true)
    setError(null)
    try {
      const res = await api.post(`/inquiries/${inquiry.id}/schedule-demo`, {
        demo_batch_id: Number(demoBatchId),
        demo_date: demoDate,
        notes: demoNotes.trim() || undefined,
      })
      setDemoInviteSuccess(res)
      setActiveAction(null)
      if (onUpdated) onUpdated()
    } catch (err) {
      setError(err.message || 'Failed to schedule demo lecture')
    } finally {
      setLoading(false)
    }
  }

  const handleConvertAdmission = async (e) => {
    e.preventDefault()
    setLoading(true)
    setError(null)
    try {
      const res = await api.post(`/inquiries/${inquiry.id}/convert-admission`, {
        batch_id: Number(admissionBatchId),
        admission_fee: Number(admissionFee) || undefined,
        initial_payment: Number(initialPayment) || undefined,
        payment_method: paymentMethod,
      })
      setAdmissionSuccess(res)
      setActiveAction(null)
      if (onUpdated) onUpdated()
    } catch (err) {
      setError(err.message || 'Failed to convert admission')
    } finally {
      setLoading(false)
    }
  }

  const handleMarkLost = async (e) => {
    e.preventDefault()
    setLoading(true)
    setError(null)
    try {
      await api.patch(`/inquiries/${inquiry.id}`, {
        status: 'lost',
        loss_reason: lossReason,
      })
      setActiveAction(null)
      if (onUpdated) onUpdated()
    } catch (err) {
      setError(err.message || 'Failed to mark as lost')
    } finally {
      setLoading(false)
    }
  }

  return (
    <Modal title={`Prospective Student Lead • ${inquiry.student_name}`} onClose={onClose}>
      <ErrorNote error={error} />

      {/* Admission Success Callout */}
      {admissionSuccess && (
        <div
          style={{
            background: '#f0fdf4',
            border: '2px solid #86efac',
            borderRadius: '8px',
            padding: '16px',
            marginBottom: '16px',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', color: '#166534', fontWeight: 800, fontSize: '1rem' }}>
            <span>🎉 Admission Successfully Completed!</span>
          </div>
          <p style={{ margin: '6px 0 12px', fontSize: '0.86rem', color: '#14532d' }}>
            <strong>{inquiry.student_name}</strong> is now officially enrolled in <strong>{admissionSuccess.batch_name}</strong> with Admission No: <strong>{admissionSuccess.admission_no}</strong>.
          </p>
          <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
            <a
              href={admissionSuccess.whatsapp_url}
              target="_blank"
              rel="noreferrer"
              className="btn btn-primary"
              style={{ background: '#25d366', borderColor: '#25d366', fontSize: '0.84rem' }}
            >
              <span>💬 Send WhatsApp Confirmation to Parent</span>
            </a>
            <Button variant="secondary" onClick={() => setAdmissionSuccess(null)}>
              Dismiss
            </Button>
          </div>
        </div>
      )}

      {/* Demo Invite Success Callout */}
      {demoInviteSuccess && (
        <div
          style={{
            background: '#eff6ff',
            border: '2px solid #93c5fd',
            borderRadius: '8px',
            padding: '16px',
            marginBottom: '16px',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', color: '#1e40af', fontWeight: 800, fontSize: '1rem' }}>
            <span>📅 Demo Class Confirmed!</span>
          </div>
          <p style={{ margin: '6px 0 12px', fontSize: '0.86rem', color: '#1e3a8a' }}>
            Demo lecture scheduled in <strong>{demoInviteSuccess.demo_batch_name}</strong> on <strong>{fmtDate(demoInviteSuccess.demo_date)}</strong>.
          </p>
          <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
            <a
              href={demoInviteSuccess.whatsapp_url}
              target="_blank"
              rel="noreferrer"
              className="btn btn-primary"
              style={{ background: '#25d366', borderColor: '#25d366', fontSize: '0.84rem' }}
            >
              <span>💬 Send WhatsApp Demo Invite</span>
            </a>
            <Button variant="secondary" onClick={() => setDemoInviteSuccess(null)}>
              Dismiss
            </Button>
          </div>
        </div>
      )}

      {/* Lead Profile Dossier */}
      <div
        style={{
          background: 'var(--panel-subtle, #f8fafc)',
          border: '1px solid var(--border-color, #e2e8f0)',
          borderRadius: '8px',
          padding: '16px',
          marginBottom: '16px',
        }}
      >
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'flex-start',
            flexWrap: 'wrap',
            gap: '12px',
            borderBottom: '1px solid #e2e8f0',
            paddingBottom: '12px',
            marginBottom: '12px',
          }}
        >
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
              <h3 style={{ margin: 0, fontSize: '1.2rem', fontWeight: 800 }}>
                {inquiry.student_name}
              </h3>
              <span
                style={{
                  background: '#0f172a',
                  color: '#ffffff',
                  fontSize: '0.72rem',
                  fontWeight: 700,
                  padding: '2px 8px',
                  borderRadius: '4px',
                  textTransform: 'uppercase',
                }}
              >
                Class {inquiry.class_level}th
              </span>
              <span
                style={{
                  padding: '2px 8px',
                  borderRadius: '4px',
                  fontSize: '0.72rem',
                  fontWeight: 700,
                  textTransform: 'uppercase',
                  background:
                    inquiry.status === 'admitted'
                      ? '#dcfce7'
                      : inquiry.status === 'lost'
                      ? '#fee2e2'
                      : inquiry.status === 'demo_scheduled'
                      ? '#eff6ff'
                      : '#fef3c7',
                  color:
                    inquiry.status === 'admitted'
                      ? '#166534'
                      : inquiry.status === 'lost'
                      ? '#991b1b'
                      : inquiry.status === 'demo_scheduled'
                      ? '#1e40af'
                      : '#92400e',
                }}
              >
                {inquiry.status.replace('_', ' ')}
              </span>
            </div>
            <div className="muted" style={{ fontSize: '0.84rem', marginTop: '4px' }}>
              🎯 Target: <strong>{inquiry.target_stream}</strong>
              {inquiry.current_school && <span> • 🏫 {inquiry.current_school}</span>}
            </div>
          </div>

          <div style={{ textAlign: 'right' }}>
            <div style={{ fontSize: '0.78rem', color: '#64748b' }}>
              Lead Source: <strong>{inquiry.source.replace('_', ' ').toUpperCase()}</strong>
            </div>
            <div style={{ fontSize: '0.78rem', color: '#64748b', marginTop: '2px' }}>
              Campus: <strong>{inquiry.branch_name}</strong>
            </div>
          </div>
        </div>

        {/* Contact & Next Followup Grid */}
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '10px 16px', fontSize: '0.85rem' }}>
          <div>
            <span style={{ fontSize: '0.72rem', textTransform: 'uppercase', color: '#64748b', fontWeight: 650, display: 'block' }}>
              Guardian / Parent
            </span>
            <strong>{inquiry.guardian_name}</strong> ({inquiry.phone})
          </div>

          <div>
            <span style={{ fontSize: '0.72rem', textTransform: 'uppercase', color: '#64748b', fontWeight: 650, display: 'block' }}>
              Assigned Counselor
            </span>
            <strong>{inquiry.counselor_name || 'Unassigned'}</strong>
          </div>

          <div>
            <span style={{ fontSize: '0.72rem', textTransform: 'uppercase', color: '#64748b', fontWeight: 650, display: 'block' }}>
              Next Follow-up
            </span>
            {inquiry.next_followup_date ? (
              <span
                style={{
                  fontWeight: 700,
                  color: inquiry.is_followup_overdue ? '#dc2626' : inquiry.is_followup_due ? '#d97706' : '#16a34a',
                }}
              >
                {fmtDate(inquiry.next_followup_date)}
                {inquiry.is_followup_overdue && ' (Overdue!)'}
                {inquiry.is_followup_due && ' (Due Today!)'}
              </span>
            ) : (
              <span className="muted">None scheduled</span>
            )}
          </div>

          <div>
            <span style={{ fontSize: '0.72rem', textTransform: 'uppercase', color: '#64748b', fontWeight: 650, display: 'block' }}>
              Trial Demo Class
            </span>
            {inquiry.demo_batch_name ? (
              <strong>{inquiry.demo_batch_name} ({fmtDate(inquiry.demo_date)})</strong>
            ) : (
              <span className="muted">Not scheduled yet</span>
            )}
          </div>
        </div>

        {inquiry.notes && (
          <div style={{ marginTop: '12px', paddingTop: '10px', borderTop: '1px dashed #e2e8f0', fontSize: '0.82rem' }}>
            <span className="muted" style={{ fontWeight: 650 }}>Counselor Remarks: </span>
            <span>{inquiry.notes}</span>
          </div>
        )}
      </div>

      {/* Action Toolbar */}
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          flexWrap: 'wrap',
          gap: '8px',
          marginBottom: '16px',
        }}
      >
        <Button
          variant="secondary"
          onClick={() => setActiveAction(activeAction === 'followup' ? null : 'followup')}
        >
          <Icon name="phone" size={15} />
          <span>Log Follow-up Call / Visit</span>
        </Button>

        <Button
          variant="secondary"
          onClick={() => setActiveAction(activeAction === 'demo' ? null : 'demo')}
          style={{ borderColor: '#bfdbfe', background: '#eff6ff', color: '#1d4ed8' }}
        >
          <Icon name="calendar" size={15} />
          <span>Schedule Demo Class</span>
        </Button>

        {inquiry.status !== 'admitted' && (
          <Button
            variant="primary"
            onClick={() => setActiveAction(activeAction === 'admit' ? null : 'admit')}
            style={{ background: '#16a34a', borderColor: '#16a34a' }}
          >
            <Icon name="check" size={15} />
            <span>1-Click Convert to Admission</span>
          </Button>
        )}

        <a
          href={directWaUrl}
          target="_blank"
          rel="noreferrer"
          className="btn btn-secondary"
          style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', color: '#15803d' }}
        >
          <span>💬 WhatsApp Parent</span>
        </a>

        {inquiry.status !== 'lost' && inquiry.status !== 'admitted' && (
          <Button
            variant="secondary"
            onClick={() => setActiveAction(activeAction === 'lost' ? null : 'lost')}
            style={{ color: '#dc2626' }}
          >
            Mark Lost
          </Button>
        )}
      </div>

      {/* Sub-form: Log Follow-up */}
      {activeAction === 'followup' && (
        <form
          onSubmit={handleAddFollowup}
          style={{
            background: '#ffffff',
            border: '2px solid #cbd5e1',
            borderRadius: '8px',
            padding: '16px',
            marginBottom: '16px',
          }}
        >
          <div style={{ fontWeight: 700, fontSize: '0.94rem', marginBottom: '10px' }}>
            📞 Log Counselor Interaction & Set Next Reminder
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '10px' }}>
            <Field label="Interaction Mode">
              <select value={interactionType} onChange={(e) => setInteractionType(e.target.value)}>
                <option value="phone_call">Telephone Call</option>
                <option value="whatsapp">WhatsApp Discussion</option>
                <option value="walk_in_visit">Campus Walk-in Meeting</option>
                <option value="demo_feedback">Demo Class Post-Trial Feedback</option>
              </select>
            </Field>

            <Field label="Call Outcome / Decision">
              <input
                type="text"
                required
                placeholder="e.g. Keen on 2-term installment plan"
                value={followupOutcome}
                onChange={(e) => setFollowupOutcome(e.target.value)}
              />
            </Field>

            <Field label="Next Follow-up Reminder Date">
              <input
                type="date"
                value={nextDate}
                onChange={(e) => setNextDate(e.target.value)}
              />
            </Field>

            <Field label="Update Lead Stage (Optional)">
              <select value={updateStatus} onChange={(e) => setUpdateStatus(e.target.value)}>
                <option value="">Keep Current ({inquiry.status})</option>
                <option value="contacted">Contacted</option>
                <option value="demo_attended">Demo Attended</option>
                <option value="negotiation">Fee Negotiation</option>
              </select>
            </Field>
          </div>

          <div style={{ marginTop: '10px' }}>
            <Field label="Detailed Discussion Notes *">
              <textarea
                rows={2}
                required
                placeholder="Key remarks from conversation with student or parent..."
                value={followupNotes}
                onChange={(e) => setFollowupNotes(e.target.value)}
              />
            </Field>
          </div>

          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px', marginTop: '12px' }}>
            <Button type="button" variant="secondary" onClick={() => setActiveAction(null)}>
              Cancel
            </Button>
            <Button type="submit" variant="primary" disabled={loading}>
              Save Follow-up Entry
            </Button>
          </div>
        </form>
      )}

      {/* Sub-form: Schedule Demo Class */}
      {activeAction === 'demo' && (
        <form
          onSubmit={handleScheduleDemo}
          style={{
            background: '#ffffff',
            border: '2px solid #bfdbfe',
            borderRadius: '8px',
            padding: '16px',
            marginBottom: '16px',
          }}
        >
          <div style={{ fontWeight: 700, fontSize: '0.94rem', color: '#1e40af', marginBottom: '10px' }}>
            📅 Schedule CBSE Trial Demo Class
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '10px' }}>
            <Field label="Target Demo Batch *">
              <select
                required
                value={demoBatchId}
                onChange={(e) => setDemoBatchId(e.target.value)}
              >
                {batches.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.name} (Class {b.class_level} • {b.subject})
                  </option>
                ))}
              </select>
            </Field>

            <Field label="Demo Class Date *">
              <input
                type="date"
                required
                value={demoDate}
                onChange={(e) => setDemoDate(e.target.value)}
              />
            </Field>
          </div>

          <div style={{ marginTop: '10px' }}>
            <Field label="Instructions for Faculty / Desk">
              <input
                type="text"
                placeholder="Provide seat in front row; evaluate student's basic trigonometry concept"
                value={demoNotes}
                onChange={(e) => setDemoNotes(e.target.value)}
              />
            </Field>
          </div>

          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px', marginTop: '12px' }}>
            <Button type="button" variant="secondary" onClick={() => setActiveAction(null)}>
              Cancel
            </Button>
            <Button type="submit" variant="primary" disabled={loading}>
              Confirm Demo & Generate WhatsApp Invite
            </Button>
          </div>
        </form>
      )}

      {/* Sub-form: 1-Click Convert to Admission */}
      {activeAction === 'admit' && (
        <form
          onSubmit={handleConvertAdmission}
          style={{
            background: '#ffffff',
            border: '2px solid #86efac',
            borderRadius: '8px',
            padding: '16px',
            marginBottom: '16px',
          }}
        >
          <div style={{ fontWeight: 800, fontSize: '0.96rem', color: '#15803d', marginBottom: '10px' }}>
            🎓 1-Click Formal Admission Conversion
          </div>
          <p className="muted" style={{ fontSize: '0.8rem', marginTop: 0 }}>
            This will auto-create the official student profile, enroll in the chosen batch, generate portal credentials, and schedule the fee ledger.
          </p>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '10px' }}>
            <Field label="Official Batch Enrolled *">
              <select
                required
                value={admissionBatchId}
                onChange={(e) => setAdmissionBatchId(e.target.value)}
              >
                {batches.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.name} (Class {b.class_level} • {b.subject})
                  </option>
                ))}
              </select>
            </Field>

            <Field label="Total Course Fee (₹)">
              <input
                type="number"
                min="0"
                step="500"
                value={admissionFee}
                onChange={(e) => setAdmissionFee(e.target.value)}
              />
            </Field>

            <Field label="Initial Down Payment Received (₹)">
              <input
                type="number"
                min="0"
                step="500"
                value={initialPayment}
                onChange={(e) => setInitialPayment(e.target.value)}
              />
            </Field>

            <Field label="Payment Method">
              <select value={paymentMethod} onChange={(e) => setPaymentMethod(e.target.value)}>
                <option value="upi">UPI / QR Code</option>
                <option value="cash">Cash at Branch Desk</option>
                <option value="cheque">Cheque</option>
                <option value="bank_transfer">Direct Bank Transfer</option>
              </select>
            </Field>
          </div>

          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px', marginTop: '14px' }}>
            <Button type="button" variant="secondary" onClick={() => setActiveAction(null)}>
              Cancel
            </Button>
            <Button type="submit" variant="primary" style={{ background: '#16a34a', borderColor: '#16a34a' }} disabled={loading}>
              Complete Enrollment & Generate Confirmation
            </Button>
          </div>
        </form>
      )}

      {/* Sub-form: Mark Lost */}
      {activeAction === 'lost' && (
        <form
          onSubmit={handleMarkLost}
          style={{
            background: '#ffffff',
            border: '2px solid #fca5a5',
            borderRadius: '8px',
            padding: '16px',
            marginBottom: '16px',
          }}
        >
          <div style={{ fontWeight: 700, fontSize: '0.94rem', color: '#991b1b', marginBottom: '10px' }}>
            Mark Lead as Lost / Inactive
          </div>
          <Field label="Reason for Drop-out / Non-Enrollment *">
            <select value={lossReason} onChange={(e) => setLossReason(e.target.value)}>
              {LOSS_REASONS.map((r) => (
                <option key={r} value={r}>
                  {r}
                </option>
              ))}
            </select>
          </Field>
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px', marginTop: '12px' }}>
            <Button type="button" variant="secondary" onClick={() => setActiveAction(null)}>
              Cancel
            </Button>
            <Button type="submit" variant="primary" style={{ background: '#dc2626', borderColor: '#dc2626' }} disabled={loading}>
              Confirm Lead Lost
            </Button>
          </div>
        </form>
      )}

      {/* Follow-up Timeline */}
      <div>
        <div style={{ fontWeight: 750, fontSize: '0.92rem', color: '#334155', marginBottom: '10px' }}>
          🕒 Counseling Interaction History & Follow-up Log ({inquiry.followups_count})
        </div>

        {inquiry.followups.length === 0 ? (
          <div className="muted" style={{ fontSize: '0.82rem', padding: '12px', background: '#f8fafc', borderRadius: '6px' }}>
            No interactions logged yet. Click "Log Follow-up Call / Visit" above.
          </div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
            {inquiry.followups.map((f) => (
              <div
                key={f.id}
                style={{
                  background: '#ffffff',
                  border: '1px solid #e2e8f0',
                  borderRadius: '6px',
                  padding: '10px 12px',
                  fontSize: '0.82rem',
                }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '4px' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                    <span
                      style={{
                        padding: '1px 6px',
                        borderRadius: '3px',
                        fontSize: '0.7rem',
                        fontWeight: 700,
                        textTransform: 'uppercase',
                        background: '#f1f5f9',
                        color: '#475569',
                      }}
                    >
                      {f.interaction_type.replace('_', ' ')}
                    </span>
                    <strong style={{ color: '#0f172a' }}>{f.outcome}</strong>
                  </div>
                  <span className="muted" style={{ fontSize: '0.75rem' }}>
                    {fmtDate(f.created_at)} by {f.counselor_name}
                  </span>
                </div>
                <div style={{ color: '#334155', lineHeight: 1.4 }}>{f.notes}</div>
                {f.next_followup_date && (
                  <div className="muted" style={{ fontSize: '0.74rem', marginTop: '4px' }}>
                    Next planned follow-up: <strong>{fmtDate(f.next_followup_date)}</strong>
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </div>
    </Modal>
  )
}
