import { useState } from 'react'
import { api } from '../api.js'
import { Button, ErrorNote, Icon, Loading, Modal, fmtDate, inr, useAsync } from '../ui.jsx'

export function cleanPhone(phone) {
  if (!phone) return ''
  const digits = String(phone).replace(/\D/g, '')
  if (digits.length === 10) return `91${digits}`
  if (digits.length === 12 && digits.startsWith('91')) return digits
  return digits
}

export function numberToWordsINR(num) {
  if (!num || num === 0) return 'Rupees Zero Only'
  const a = [
    '', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine', 'Ten',
    'Eleven', 'Twelve', 'Thirteen', 'Fourteen', 'Fifteen', 'Sixteen', 'Seventeen', 'Eighteen', 'Nineteen'
  ]
  const b = ['', '', 'Twenty', 'Thirty', 'Forty', 'Fifty', 'Sixty', 'Seventy', 'Eighty', 'Ninety']

  const inWords = (n) => {
    if (n < 20) return a[n]
    if (n < 100) return b[Math.floor(n / 10)] + (n % 10 !== 0 ? ' ' + a[n % 10] : '')
    if (n < 1000) return a[Math.floor(n / 100)] + ' Hundred' + (n % 100 !== 0 ? ' and ' + inWords(n % 100) : '')
    if (n < 100000) return inWords(Math.floor(n / 1000)) + ' Thousand' + (n % 1000 !== 0 ? ' ' + inWords(n % 1000) : '')
    if (n < 10000000) return inWords(Math.floor(n / 100000)) + ' Lakh' + (n % 100000 !== 0 ? ' ' + inWords(n % 100000) : '')
    return inWords(Math.floor(n / 10000000)) + ' Crore' + (n % 10000000 !== 0 ? ' ' + inWords(n % 10000000) : '')
  }
  return `Rupees ${inWords(Math.floor(num))} Only`
}

export function FeeReceiptModal({ paymentId, onClose }) {
  const { data: rec, loading, error } = useAsync(() => api.get(`/fees/payments/${paymentId}/receipt`), [paymentId])

  const handlePrint = () => {
    window.print()
  }

  const handleShareWhatsApp = () => {
    if (!rec) return
    const text = `*Study Circle Fee Receipt*\n\n` +
      `Receipt No: *${rec.receipt_no}*\n` +
      `Student: *${rec.student_name}* (${rec.admission_no})\n` +
      `Branch: ${rec.branch_name}\n` +
      `Particular: ${rec.invoice_title}\n` +
      `Amount Paid: *₹${rec.amount.toLocaleString('en-IN')}* (${rec.method.toUpperCase()})\n` +
      `Date: ${fmtDate(rec.paid_on)}\n` +
      `Remaining Due: ₹${rec.remaining_balance.toLocaleString('en-IN')}\n\n` +
      `Thank you for your payment!\n- Study Circle Management`

    const phone = cleanPhone(rec.guardian_phone)
    const url = phone
      ? `https://api.whatsapp.com/send?phone=${phone}&text=${encodeURIComponent(text)}`
      : `https://api.whatsapp.com/send?text=${encodeURIComponent(text)}`
    window.open(url, '_blank')
  }

  return (
    <Modal title={rec ? `Fee Receipt • ${rec.receipt_no}` : 'Official Fee Receipt'} onClose={onClose}>
      {loading && <Loading label="Generating official receipt..." />}
      <ErrorNote error={error} />

      {rec && (
        <div className="receipt-container">
          {/* Action Toolbar on Screen */}
          <div className="no-print" style={{ display: 'flex', gap: '8px', justifyContent: 'flex-end', marginBottom: '16px' }}>
            <Button variant="secondary" onClick={handleShareWhatsApp}>
              <Icon name="whatsapp" size={16} />
              <span>Share WhatsApp</span>
            </Button>
            <Button variant="primary" onClick={handlePrint}>
              <Icon name="printer" size={16} />
              <span>Print / Save PDF</span>
            </Button>
          </div>

          {/* Printable Official Receipt Sheet */}
          <div className="printable-receipt-card" style={{
            background: '#ffffff',
            color: '#0f172a',
            border: '2px solid #cbd5e1',
            borderRadius: '8px',
            padding: '24px 28px',
            fontFamily: 'system-ui, -apple-system, sans-serif',
            boxShadow: '0 4px 12px rgba(0,0,0,0.06)'
          }}>
            {/* Header with Study Circle branding */}
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', borderBottom: '2px solid #0f172a', paddingBottom: '14px', marginBottom: '16px' }}>
              <div>
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                  <span style={{ fontSize: '1.45rem', fontWeight: 800, letterSpacing: '-0.02em', color: '#0f172a' }}>
                    STUDY CIRCLE
                  </span>
                  <span style={{ fontSize: '0.75rem', fontWeight: 700, background: '#10b981', color: '#ffffff', padding: '2px 8px', borderRadius: '4px', textTransform: 'uppercase' }}>
                    CBSE Institute
                  </span>
                </div>
                <div style={{ fontSize: '0.92rem', fontWeight: 650, color: '#334155', marginTop: '2px' }}>
                  {rec.branch_name}
                </div>
                <div style={{ fontSize: '0.78rem', color: '#64748b' }}>
                  {rec.branch_address} • Phone: {rec.branch_phone}
                </div>
              </div>

              <div style={{ textAlign: 'right' }}>
                <span style={{
                  display: 'inline-block',
                  background: '#f1f5f9',
                  border: '1px solid #cbd5e1',
                  color: '#0f172a',
                  fontWeight: 800,
                  fontSize: '0.85rem',
                  padding: '4px 12px',
                  borderRadius: '4px',
                  letterSpacing: '0.05em'
                }}>
                  FEE PAYMENT RECEIPT
                </span>
                <div style={{ fontSize: '0.82rem', fontWeight: 700, marginTop: '6px', color: '#0f172a' }}>
                  {rec.receipt_no}
                </div>
                <div style={{ fontSize: '0.78rem', color: '#64748b' }}>
                  Date: <strong>{fmtDate(rec.paid_on)}</strong>
                </div>
              </div>
            </div>

            {/* Student & Guardian Info Grid */}
            <div style={{
              display: 'grid',
              gridTemplateColumns: '1fr 1fr',
              gap: '12px',
              background: '#f8fafc',
              border: '1px solid #e2e8f0',
              borderRadius: '6px',
              padding: '12px 16px',
              marginBottom: '16px',
              fontSize: '0.85rem'
            }}>
              <div>
                <div style={{ color: '#64748b', fontSize: '0.75rem', textTransform: 'uppercase', fontWeight: 700 }}>Student Information</div>
                <div style={{ fontWeight: 750, fontSize: '0.95rem', color: '#0f172a', marginTop: '2px' }}>{rec.student_name}</div>
                <div style={{ color: '#334155' }}>Admission No: <strong>{rec.admission_no}</strong></div>
                <div style={{ color: '#334155' }}>Class: <strong>Class {rec.class_level}</strong> {rec.batch_name ? `(${rec.batch_name})` : ''}</div>
              </div>

              <div>
                <div style={{ color: '#64748b', fontSize: '0.75rem', textTransform: 'uppercase', fontWeight: 700 }}>Parent / Guardian</div>
                <div style={{ fontWeight: 750, fontSize: '0.95rem', color: '#0f172a', marginTop: '2px' }}>{rec.guardian_name || 'Parent'}</div>
                <div style={{ color: '#334155' }}>Contact Phone: <strong>{rec.guardian_phone || '—'}</strong></div>
                <div style={{ color: '#334155' }}>Academic Year: <strong>2026–2027</strong></div>
              </div>
            </div>

            {/* Fee Particulars Table */}
            <table style={{ width: '100%', borderCollapse: 'collapse', marginBottom: '16px', fontSize: '0.85rem' }}>
              <thead>
                <tr style={{ background: '#0f172a', color: '#ffffff', textAlign: 'left' }}>
                  <th style={{ padding: '8px 12px', borderRadius: '4px 0 0 0' }}>Fee Particular</th>
                  <th style={{ padding: '8px 12px', textAlign: 'right' }}>Total Invoiced</th>
                  <th style={{ padding: '8px 12px', textAlign: 'right' }}>Previously Paid</th>
                  <th style={{ padding: '8px 12px', textAlign: 'right', background: '#059669', color: '#ffffff' }}>Amount Paid (₹)</th>
                  <th style={{ padding: '8px 12px', textAlign: 'right', borderRadius: '0 4px 0 0' }}>Balance Due</th>
                </tr>
              </thead>
              <tbody>
                <tr style={{ borderBottom: '1px solid #e2e8f0' }}>
                  <td style={{ padding: '10px 12px', fontWeight: 650, color: '#0f172a' }}>
                    {rec.invoice_title}
                  </td>
                  <td style={{ padding: '10px 12px', textAlign: 'right', color: '#475569' }}>
                    {inr(rec.invoice_amount)}
                  </td>
                  <td style={{ padding: '10px 12px', textAlign: 'right', color: '#475569' }}>
                    {inr(Math.max(rec.total_paid - rec.amount, 0))}
                  </td>
                  <td style={{ padding: '10px 12px', textAlign: 'right', fontWeight: 800, color: '#059669', background: '#ecfdf5', fontSize: '0.95rem' }}>
                    {inr(rec.amount)}
                  </td>
                  <td style={{ padding: '10px 12px', textAlign: 'right', fontWeight: 700, color: rec.remaining_balance > 0 ? '#b91c1c' : '#059669' }}>
                    {inr(rec.remaining_balance)}
                  </td>
                </tr>
              </tbody>
            </table>

            {/* Amount In Words & Payment Mode Box */}
            <div style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              background: '#f1f5f9',
              border: '1px solid #cbd5e1',
              borderRadius: '6px',
              padding: '10px 14px',
              marginBottom: '20px',
              fontSize: '0.82rem'
            }}>
              <div>
                <span style={{ color: '#64748b', fontWeight: 650 }}>Amount in Words: </span>
                <span style={{ fontWeight: 750, color: '#0f172a' }}>{numberToWordsINR(rec.amount)}</span>
              </div>
              <div>
                <span style={{ color: '#64748b', fontWeight: 650 }}>Payment Mode: </span>
                <span style={{
                  fontWeight: 750,
                  textTransform: 'uppercase',
                  background: '#ffffff',
                  border: '1px solid #cbd5e1',
                  padding: '2px 8px',
                  borderRadius: '4px',
                  color: '#0f172a'
                }}>
                  {rec.method}
                </span>
                {rec.reference && rec.reference !== '—' && (
                  <span style={{ marginLeft: '6px', color: '#475569' }}>(Ref: {rec.reference})</span>
                )}
              </div>
            </div>

            {/* Footer with verification stamp & signature */}
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end', paddingTop: '10px' }}>
              <div style={{ fontSize: '0.72rem', color: '#64748b', maxWidth: '320px', lineHeight: 1.4 }}>
                <div>• Fees once paid are non-refundable and non-transferable.</div>
                <div>• This is an electronically generated official receipt.</div>
                <div>• Received by: <strong>{rec.received_by_name}</strong></div>
              </div>

              <div style={{ textAlign: 'center' }}>
                <div style={{
                  width: '180px',
                  borderBottom: '1px dashed #64748b',
                  marginBottom: '6px'
                }}></div>
                <div style={{ fontSize: '0.78rem', fontWeight: 750, color: '#0f172a' }}>
                  Authorized Signatory
                </div>
                <div style={{ fontSize: '0.70rem', color: '#64748b' }}>
                  Study Circle Surat
                </div>
              </div>
            </div>
          </div>

          <div className="modal-actions no-print" style={{ marginTop: '16px' }}>
            <Button variant="secondary" onClick={onClose}>
              Close
            </Button>
          </div>
        </div>
      )}
    </Modal>
  )
}

export function WhatsAppReminderModal({ invoice, onClose }) {
  const [copied, setCopied] = useState(false)
  const phone = cleanPhone(invoice.guardian_phone)

  const defaultMessage =
    `Dear ${invoice.guardian_name || 'Parent'},\n\n` +
    `Greetings from Study Circle (${invoice.branch_name || 'Surat Campus'})!\n` +
    `This is a gentle reminder regarding the pending coaching fees for your ward:\n\n` +
    `• Student: *${invoice.student_name}* (${invoice.admission_no || 'Study Circle'})\n` +
    `• Fee Particular: *${invoice.title}*\n` +
    `• Outstanding Balance: *₹${invoice.balance.toLocaleString('en-IN')}*\n` +
    `• Due Date: *${fmtDate(invoice.due_date)}*\n\n` +
    `Kindly clear the dues at your earliest convenience via UPI or at the branch desk.\n` +
    `For any assistance, contact our desk at ${invoice.branch_phone || '+91 98250 11001'}.\n\n` +
    `Thank you,\n` +
    `Study Circle Accounts Desk`

  const [message, setMessage] = useState(defaultMessage)

  const handleCopy = () => {
    navigator.clipboard.writeText(message)
    setCopied(true)
    setTimeout(() => setCopied(false), 2500)
  }

  const handleOpenWhatsApp = () => {
    const url = phone
      ? `https://api.whatsapp.com/send?phone=${phone}&text=${encodeURIComponent(message)}`
      : `https://api.whatsapp.com/send?text=${encodeURIComponent(message)}`
    window.open(url, '_blank')
  }

  return (
    <Modal title={`WhatsApp Payment Reminder • ${invoice.student_name}`} onClose={onClose}>
      <div className="form-grid">
        <div style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          background: 'var(--panel-subtle)',
          padding: '10px 14px',
          border: '1px solid var(--border)',
          borderRadius: 'var(--radius)',
        }}>
          <div>
            <div style={{ fontWeight: 700, fontSize: '0.9rem' }}>{invoice.guardian_name || 'Parent of ' + invoice.student_name}</div>
            <div className="muted" style={{ fontSize: '0.8rem' }}>
              Parent Contact: <strong>{invoice.guardian_phone || 'Not registered'}</strong>
            </div>
          </div>

          <div style={{ textAlign: 'right' }}>
            <span className="badge badge-bad" style={{ fontWeight: 750 }}>
              Balance Due: {inr(invoice.balance)}
            </span>
          </div>
        </div>

        <div>
          <label className="field-label" style={{ marginBottom: '6px', display: 'block' }}>
            Personalized WhatsApp Reminder Message:
          </label>
          <textarea
            rows={10}
            value={message}
            onChange={(e) => setMessage(e.target.value)}
            style={{
              width: '100%',
              padding: '10px 12px',
              fontFamily: 'monospace',
              fontSize: '0.84rem',
              lineHeight: 1.45,
              borderRadius: 'var(--radius)',
              border: '1px solid var(--border)',
              background: 'var(--panel)'
            }}
          />
        </div>

        <div className="modal-actions" style={{ marginTop: '8px' }}>
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button variant="secondary" onClick={handleCopy}>
            <Icon name="copy" size={16} />
            <span>{copied ? 'Copied to Clipboard!' : 'Copy Text'}</span>
          </Button>
          <Button
            variant="primary"
            onClick={handleOpenWhatsApp}
            style={{ background: '#10b981', borderColor: '#059669', color: '#ffffff' }}
          >
            <Icon name="whatsapp" size={16} />
            <span>Open in WhatsApp</span>
          </Button>
        </div>
      </div>
    </Modal>
  )
}
