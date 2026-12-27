import { useState } from 'react'
import { api } from '../api.js'
import { useAuth } from '../auth.jsx'
import { Avatar, Badge, Button, Empty, ErrorNote, Field, Icon, Loading, Modal, PageHead, ProgressBar, fmtDate, inr, todayISO, useAsync, useSubmit } from '../ui.jsx'
import { FeeReceiptModal, WhatsAppReminderModal } from '../components/FeeReceipt.jsx'
import FeeRemindersModal from '../components/FeeRemindersModal.jsx'
import InstallmentPlanModal from '../components/InstallmentPlanModal.jsx'
import PDCLedgerView from '../components/PDCLedgerView.jsx'

const FILTERS = [['', 'All'], ['unpaid', 'Unpaid'], ['overdue', 'Overdue'], ['partial', 'Part paid'], ['paid', 'Paid']]
const METHODS = [['upi', 'UPI'], ['cash', 'Cash'], ['card', 'Card'], ['bank_transfer', 'Bank transfer'], ['cheque', 'Cheque']]

function PaymentForm({ invoice, onDone, onClose, onViewReceipt }) {
  const [f, setF] = useState({ amount: String(invoice.balance), method: 'upi', reference: '', paid_on: todayISO() })
  const { busy, error, submit } = useSubmit(async () => {
    const res = await api.post('/fees/payments', { invoice_id: invoice.id, amount: Number(f.amount), method: f.method, reference: f.reference, paid_on: f.paid_on })
    const latestPayment = res.payments?.[res.payments.length - 1]
    onDone(latestPayment?.id)
  })
  return (
    <form className="form-grid" onSubmit={submit}>
      <p className="muted">{invoice.student_name}, {invoice.title}. Balance {inr(invoice.balance)}.</p>
      <div className="form-grid two">
        <Field label="Amount (₹)"><input type="number" min="1" max={invoice.balance} required value={f.amount} onChange={(e) => setF({ ...f, amount: e.target.value })} /></Field>
        <Field label="Received on"><input type="date" max={todayISO()} required value={f.paid_on} onChange={(e) => setF({ ...f, paid_on: e.target.value })} /></Field>
        <Field label="Method">
          <select value={f.method} onChange={(e) => setF({ ...f, method: e.target.value })}>
            {METHODS.map(([k, l]) => <option key={k} value={k}>{l}</option>)}
          </select>
        </Field>
        <Field label="Reference" hint="UPI Ref / Cheque No / Cash voucher"><input value={f.reference} onChange={(e) => setF({ ...f, reference: e.target.value })} /></Field>
      </div>
      <ErrorNote error={error} />
      <div className="modal-actions">
        <Button type="button" variant="secondary" onClick={onClose}>Cancel</Button>
        <Button type="submit" busy={busy}>Record Payment & Generate Receipt</Button>
      </div>
    </form>
  )
}

function InvoiceForm({ onDone, onClose }) {
  const { scope } = useAuth()
  const students = useAsync(() => api.get('/students', { branch_id: scope, limit: 500 }), [scope])
  const [f, setF] = useState({ student_id: '', title: '', amount: '', due_date: '' })
  const { busy, error, submit } = useSubmit(async () => {
    await api.post('/fees/invoices', { student_id: Number(f.student_id), title: f.title, amount: Number(f.amount), due_date: f.due_date })
    onDone()
  })
  return (
    <form className="form-grid" onSubmit={submit}>
      <Field label="Student">
        <select required value={f.student_id} onChange={(e) => setF({ ...f, student_id: e.target.value })}>
          <option value="">Choose a student</option>
          {(students.data || []).filter((s) => s.is_active).map((s) => <option key={s.id} value={s.id}>{s.full_name} ({s.admission_no})</option>)}
        </select>
      </Field>
      <Field label="Title"><input required placeholder="Admission fee" value={f.title} onChange={(e) => setF({ ...f, title: e.target.value })} /></Field>
      <div className="form-grid two">
        <Field label="Amount (₹)"><input type="number" min="1" required value={f.amount} onChange={(e) => setF({ ...f, amount: e.target.value })} /></Field>
        <Field label="Due date"><input type="date" required value={f.due_date} onChange={(e) => setF({ ...f, due_date: e.target.value })} /></Field>
      </div>
      <ErrorNote error={error} />
      <div className="modal-actions">
        <Button type="button" variant="secondary" onClick={onClose}>Cancel</Button>
        <Button type="submit" busy={busy}>Create invoice</Button>
      </div>
    </form>
  )
}

export default function Fees() {
  const { scope } = useAuth()
  const [activeTab, setActiveTab] = useState('invoices') // 'invoices' | 'pdc'
  const [filter, setFilter] = useState('unpaid')
  const [paying, setPaying] = useState(null)
  const [creating, setCreating] = useState(false)
  const [showInstallmentModal, setShowInstallmentModal] = useState(false)
  const [viewingReceiptId, setViewingReceiptId] = useState(null)
  const [remindingInvoice, setRemindingInvoice] = useState(null)
  const [showRemindersGateway, setShowRemindersGateway] = useState(false)

  const { data, error, loading, reload } = useAsync(
    () => api.get('/fees/invoices', { branch_id: scope, status: filter, limit: 500 }), [scope, filter])

  return (
    <>
      <PageHead
        title="Fees & Accounts Management"
        sub="Smart installment plans, post-dated cheques vault, official receipts and automated WhatsApp alerts."
        actions={
          <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
            <button
              type="button"
              className="btn btn-secondary"
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '6px',
                background: '#eff6ff',
                borderColor: '#bfdbfe',
                color: '#1d4ed8',
                fontWeight: 650,
              }}
              onClick={() => setShowInstallmentModal(true)}
            >
              <Icon name="calendar" size={16} />
              <span>Smart Installment Plan</span>
            </button>
            <button
              type="button"
              className="btn btn-secondary"
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '6px',
                background: '#f0fdf4',
                borderColor: '#bbf7d0',
                color: '#166534',
                fontWeight: 650,
              }}
              onClick={() => setShowRemindersGateway(true)}
            >
              <Icon name="whatsapp" size={16} />
              <span>Installment Reminders Gateway</span>
            </button>
            <Button onClick={() => setCreating(true)}>New invoice</Button>
          </div>
        }
      />

      {/* Primary Category Switcher */}
      <div
        style={{
          display: 'flex',
          gap: '8px',
          borderBottom: '1px solid var(--border)',
          paddingBottom: '12px',
          marginBottom: '20px',
        }}
      >
        <button
          type="button"
          className={`btn ${activeTab === 'invoices' ? 'btn-primary' : 'btn-secondary'}`}
          style={{ fontSize: '0.86rem', display: 'inline-flex', alignItems: 'center', gap: '6px' }}
          onClick={() => setActiveTab('invoices')}
        >
          <span>📋 Fee Invoices & Receipts Ledger</span>
        </button>
        <button
          type="button"
          className={`btn ${activeTab === 'pdc' ? 'btn-primary' : 'btn-secondary'}`}
          style={{ fontSize: '0.86rem', display: 'inline-flex', alignItems: 'center', gap: '6px' }}
          onClick={() => setActiveTab('pdc')}
        >
          <span>🏦 Post-Dated Cheque (PDC) Vault & Clearing</span>
        </button>
      </div>

      {activeTab === 'pdc' ? (
        <PDCLedgerView branchId={scope} />
      ) : (
        <>
          <div className="chips" role="group" aria-label="Filter invoices">
            {FILTERS.map(([k, l]) => <button key={k} className="chip" aria-pressed={filter === k} onClick={() => setFilter(k)}>{l}</button>)}
          </div>
          <ErrorNote error={error} onRetry={reload} />
          {loading && !data && <Loading label="Loading fee invoices" />}
          {data && data.length === 0 && <Empty title="No invoices here">Nothing matches this filter.</Empty>}
          {data && data.length > 0 && (
            <ul className="rows">
              {data.map((i) => (
                <li key={i.id}>
                  <Avatar name={i.student_name} size={42} />
                  <div className="row-main">
                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                      <span className="row-title">{i.student_name}</span>
                      <Badge kind={i.status} />
                      {i.admission_no && (
                        <span className="badge badge-neutral" style={{ fontSize: '0.74rem' }}>
                          {i.admission_no}
                        </span>
                      )}
                      {i.installment_no && (
                        <span
                          style={{
                            fontSize: '0.72rem',
                            fontWeight: 700,
                            padding: '1px 8px',
                            borderRadius: '4px',
                            background: '#eff6ff',
                            color: '#1d4ed8',
                            border: '1px solid #bfdbfe',
                          }}
                        >
                          Inst #{i.installment_no} of {i.total_installments}
                        </span>
                      )}
                      {i.is_pdc_backed && (
                        <span
                          style={{
                            fontSize: '0.72rem',
                            fontWeight: 700,
                            padding: '1px 8px',
                            borderRadius: '4px',
                            background: '#fdf4ff',
                            color: '#86198f',
                            border: '1px solid #f0abfc',
                          }}
                        >
                          🏦 PDC Backed {i.pdc_cheque_no ? `(#${i.pdc_cheque_no})` : ''} {i.pdc_status ? `• ${i.pdc_status.toUpperCase()}` : ''}
                        </span>
                      )}
                    </div>
                    <span className="row-sub">
                      <span style={{ fontWeight: 650, color: 'var(--text-secondary)' }}>{i.title}</span>
                      <span>•</span>
                      <span>Due {fmtDate(i.due_date)}</span>
                      {i.guardian_phone && (
                        <>
                          <span>•</span>
                          <span>Parent: {i.guardian_name || 'Guardian'} ({i.guardian_phone})</span>
                        </>
                      )}
                    </span>
                    {i.amount > 0 && (
                      <div style={{ maxWidth: '280px', marginTop: '4px' }}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.78rem', color: 'var(--muted)' }}>
                          <span>Paid: {inr(i.paid)}</span>
                          <span>Total: {inr(i.amount)}</span>
                        </div>
                        <ProgressBar value={(i.paid / i.amount) * 100} color={i.status === 'paid' ? 'green' : 'blue'} />
                      </div>
                    )}
                    {i.payments && i.payments.length > 0 && (
                      <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap', marginTop: '6px' }}>
                        {i.payments.map((p) => (
                          <button
                            key={p.id}
                            type="button"
                            className="chip"
                            onClick={() => setViewingReceiptId(p.id)}
                            style={{
                              fontSize: '0.74rem',
                              padding: '2px 8px',
                              borderColor: 'var(--ok-border)',
                              background: 'var(--ok-bg)',
                              color: 'var(--ok)',
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: '4px',
                              cursor: 'pointer'
                            }}
                          >
                            <Icon name="printer" size={13} />
                            <span>Receipt #{p.id} ({inr(p.amount)})</span>
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                  <div className="row-side">
                    <span className="amount" style={{ color: i.balance > 0 ? 'var(--bad)' : 'var(--ok)' }}>
                      {inr(i.status === 'paid' ? i.amount : i.balance)}
                    </span>
                    <span className="row-sub" style={{ fontSize: '0.78rem' }}>
                      {i.balance > 0 ? 'Balance Due' : 'Fully Paid'}
                    </span>
                    {i.reminder_sent_at && (
                      <span className="badge badge-ok" style={{ fontSize: '0.68rem', marginTop: '2px' }}>
                        ✓ WA Reminded ({fmtDate(i.reminder_sent_at)})
                      </span>
                    )}
                    <div style={{ display: 'flex', gap: '6px', marginTop: '4px' }}>
                      {i.balance > 0 && (
                        <button
                          type="button"
                          className="btn btn-secondary"
                          style={{ padding: '4px 8px', minHeight: '30px', fontSize: '0.78rem', color: '#10b981', borderColor: '#10b981' }}
                          title="Send WhatsApp Payment Reminder"
                          onClick={() => setRemindingInvoice(i)}
                        >
                          <Icon name="whatsapp" size={14} />
                          <span>Reminder</span>
                        </button>
                      )}
                      {i.balance > 0 && (
                        <button className="btn btn-primary" style={{ padding: '4px 10px', minHeight: '30px', fontSize: '0.8rem' }} onClick={() => setPaying(i)}>
                          Collect ₹
                        </button>
                      )}
                    </div>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </>
      )}

      {paying && (
        <Modal title="Record payment" onClose={() => setPaying(null)}>
          <PaymentForm
            invoice={paying}
            onClose={() => setPaying(null)}
            onDone={(newPaymentId) => {
              setPaying(null)
              reload()
              if (newPaymentId) setViewingReceiptId(newPaymentId)
            }}
          />
        </Modal>
      )}

      {creating && (
        <Modal title="New invoice" onClose={() => setCreating(false)}>
          <InvoiceForm onClose={() => setCreating(false)} onDone={() => { setCreating(false); reload() }} />
        </Modal>
      )}

      {showInstallmentModal && (
        <InstallmentPlanModal
          branchId={scope}
          onClose={() => setShowInstallmentModal(false)}
          onSuccess={() => reload()}
        />
      )}

      {viewingReceiptId && (
        <FeeReceiptModal
          paymentId={viewingReceiptId}
          onClose={() => setViewingReceiptId(null)}
        />
      )}

      {remindingInvoice && (
        <WhatsAppReminderModal
          invoice={remindingInvoice}
          onClose={() => setRemindingInvoice(null)}
        />
      )}

      {showRemindersGateway && (
        <FeeRemindersModal
          branchId={scope}
          onClose={() => setShowRemindersGateway(false)}
          onSuccess={() => reload()}
        />
      )}
    </>
  )
}
