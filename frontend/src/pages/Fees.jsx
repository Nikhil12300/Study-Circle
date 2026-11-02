import { useState } from 'react'
import { api } from '../api.js'
import { useAuth } from '../auth.jsx'
import { Badge, Button, Empty, ErrorNote, Field, Loading, Modal, PageHead, fmtDate, inr, todayISO, useAsync, useSubmit } from '../ui.jsx'

const FILTERS = [['', 'All'], ['unpaid', 'Unpaid'], ['overdue', 'Overdue'], ['partial', 'Part paid'], ['paid', 'Paid']]
const METHODS = [['upi', 'UPI'], ['cash', 'Cash'], ['card', 'Card'], ['bank_transfer', 'Bank transfer'], ['cheque', 'Cheque']]

function PaymentForm({ invoice, onDone, onClose }) {
  const [f, setF] = useState({ amount: String(invoice.balance), method: 'upi', reference: '', paid_on: todayISO() })
  const { busy, error, submit } = useSubmit(async () => {
    await api.post('/fees/payments', { invoice_id: invoice.id, amount: Number(f.amount), method: f.method, reference: f.reference, paid_on: f.paid_on })
    onDone()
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
        <Field label="Reference" hint="UPI ID, cheque number or receipt book number"><input value={f.reference} onChange={(e) => setF({ ...f, reference: e.target.value })} /></Field>
      </div>
      <ErrorNote error={error} />
      <div className="modal-actions">
        <Button type="button" variant="secondary" onClick={onClose}>Cancel</Button>
        <Button type="submit" busy={busy}>Record payment</Button>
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
  const [filter, setFilter] = useState('unpaid')
  const [paying, setPaying] = useState(null)
  const [creating, setCreating] = useState(false)
  const { data, error, loading, reload } = useAsync(
    () => api.get('/fees/invoices', { branch_id: scope, status: filter, limit: 500 }), [scope, filter])

  return (
    <>
      <PageHead title="Fees" sub="Invoices and payments. For a whole batch at once, use the Fees tab inside the batch."
                actions={<Button onClick={() => setCreating(true)}>New invoice</Button>} />
      <div className="chips" role="group" aria-label="Filter invoices">
        {FILTERS.map(([k, l]) => <button key={k} className="chip" aria-pressed={filter === k} onClick={() => setFilter(k)}>{l}</button>)}
      </div>
      <ErrorNote error={error} onRetry={reload} />
      {loading && !data && <Loading />}
      {data && data.length === 0 && <Empty title="No invoices here">Nothing matches this filter.</Empty>}
      {data && data.length > 0 && (
        <ul className="rows">
          {data.map((i) => (
            <li key={i.id}>
              <div className="row-main">
                <span className="row-title">{i.student_name}</span>
                <span className="row-sub">{i.title}, due {fmtDate(i.due_date)}</span>
                {i.paid > 0 && <span className="row-sub">Paid {inr(i.paid)} of {inr(i.amount)}</span>}
              </div>
              <div className="row-side">
                <span className="amount">{inr(i.status === 'paid' ? i.amount : i.balance)}</span>
                <Badge kind={i.status} />
                {i.balance > 0 && <button className="link" onClick={() => setPaying(i)}>Record payment</button>}
              </div>
            </li>
          ))}
        </ul>
      )}
      {paying && (
        <Modal title="Record payment" onClose={() => setPaying(null)}>
          <PaymentForm invoice={paying} onClose={() => setPaying(null)} onDone={() => { setPaying(null); reload() }} />
        </Modal>
      )}
      {creating && (
        <Modal title="New invoice" onClose={() => setCreating(false)}>
          <InvoiceForm onClose={() => setCreating(false)} onDone={() => { setCreating(false); reload() }} />
        </Modal>
      )}
    </>
  )
}
