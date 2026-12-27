import { useState, useMemo } from 'react'
import { api } from '../api.js'
import { fmtDate, inr, Icon, Loading, useAsync } from '../ui.jsx'

const STATUS_CONFIG = {
  in_hand: { label: 'In Branch Vault', color: '#2563eb', bg: '#eff6ff', border: '#bfdbfe' },
  deposited: { label: 'In Bank Clearing', color: '#d97706', bg: '#fffbeb', border: '#fde68a' },
  cleared: { label: 'Cleared & Realized', color: '#16a34a', bg: '#f0fdf4', border: '#bbf7d0' },
  bounced: { label: 'Dishonored (Bounced)', color: '#dc2626', bg: '#fef2f2', border: '#fecaca' },
  returned: { label: 'Returned to Parent', color: '#64748b', bg: '#f8fafc', border: '#e2e8f0' },
  cancelled: { label: 'Cancelled', color: '#64748b', bg: '#f8fafc', border: '#e2e8f0' },
}

export function RecordPDCModal({ branchId, onClose, onSuccess }) {
  const [studentId, setStudentId] = useState('')
  const [invoiceId, setInvoiceId] = useState('')
  const [chequeNumber, setChequeNumber] = useState('')
  const [bankName, setBankName] = useState('HDFC Bank')
  const [bankBranch, setBankBranch] = useState('Surat')
  const [chequeDate, setChequeDate] = useState('')
  const [amount, setAmount] = useState('')
  const [accountHolder, setAccountHolder] = useState('')
  const [notes, setNotes] = useState('')
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')

  const studentsReq = useAsync(() => api.get('/students', { branch_id: branchId, limit: 500 }), [branchId])
  const invoicesReq = useAsync(() => (studentId ? api.get('/fees/invoices', { student_id: Number(studentId), status: 'unpaid' }) : Promise.resolve([])), [studentId])

  const students = studentsReq.data || []
  const unpaidInvoices = invoicesReq.data || []

  const handleSave = async (e) => {
    e.preventDefault()
    if (!studentId || !chequeNumber || !bankName || !chequeDate || !amount) {
      setError('Please fill in all mandatory cheque fields')
      return
    }

    setSaving(true)
    setError('')

    try {
      await api.post('/fees/pdc', {
        student_id: Number(studentId),
        invoice_id: invoiceId ? Number(invoiceId) : null,
        cheque_number: chequeNumber.trim(),
        bank_name: bankName.trim(),
        bank_branch: bankBranch.trim() || 'Surat',
        cheque_date: chequeDate,
        amount: Number(amount),
        account_holder: accountHolder.trim() || 'Parent',
        notes: notes.trim(),
      })
      onSuccess?.()
      onClose()
    } catch (err) {
      setError(err?.message || 'Failed to record post-dated cheque')
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-card" style={{ maxWidth: '580px', width: '95%' }} onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              <span className="pill pill-green">PDC Vault</span>
              <span className="pill pill-blue">Physical Cheque Deposit</span>
            </div>
            <h3 style={{ margin: '6px 0 2px' }}>Deposit Post-Dated Cheque (PDC)</h3>
            <p style={{ margin: 0, fontSize: '13px', color: '#64748b' }}>
              Record physical cheque securely stored in branch vault for future installments.
            </p>
          </div>
          <button className="icon-btn" onClick={onClose}>&times;</button>
        </div>

        {error && <div className="banner banner-error" style={{ margin: '14px 20px 0' }}>{error}</div>}

        <form onSubmit={handleSave} style={{ padding: '16px 20px 20px' }}>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px', marginBottom: '12px' }}>
            <div>
              <label style={{ display: 'block', fontSize: '12px', fontWeight: 650, color: '#334155', marginBottom: '4px' }}>
                Student *
              </label>
              <select
                required
                value={studentId}
                onChange={(e) => {
                  setStudentId(e.target.value)
                  const st = students.find((s) => s.id === Number(e.target.value))
                  if (st) {
                    setAccountHolder(st.guardian_name || 'Parent')
                  }
                }}
                style={{ width: '100%', fontSize: '13px', padding: '7px 10px', borderRadius: '6px' }}
              >
                <option value="">Choose student</option>
                {students.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.full_name} ({s.admission_no} • Class {s.class_level})
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label style={{ display: 'block', fontSize: '12px', fontWeight: 650, color: '#334155', marginBottom: '4px' }}>
                Link to Unpaid Fee Invoice
              </label>
              <select
                value={invoiceId}
                onChange={(e) => {
                  setInvoiceId(e.target.value)
                  const inv = unpaidInvoices.find((i) => i.id === Number(e.target.value))
                  if (inv) {
                    setAmount(String(inv.balance))
                    setChequeDate(inv.due_date)
                  }
                }}
                style={{ width: '100%', fontSize: '13px', padding: '7px 10px', borderRadius: '6px' }}
              >
                <option value="">None / General Advance</option>
                {unpaidInvoices.map((inv) => (
                  <option key={inv.id} value={inv.id}>
                    {inv.title} (Bal: {inr(inv.balance)} • Due: {fmtDate(inv.due_date)})
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: '1.2fr 1fr 1fr', gap: '12px', marginBottom: '12px' }}>
            <div>
              <label style={{ display: 'block', fontSize: '12px', fontWeight: 650, color: '#334155', marginBottom: '4px' }}>
                Cheque Number *
              </label>
              <input
                type="text"
                required
                placeholder="e.g. 000492"
                value={chequeNumber}
                onChange={(e) => setChequeNumber(e.target.value)}
                style={{ width: '100%', fontSize: '13px', padding: '7px 10px', borderRadius: '6px', fontWeight: 700 }}
              />
            </div>

            <div>
              <label style={{ display: 'block', fontSize: '12px', fontWeight: 650, color: '#334155', marginBottom: '4px' }}>
                Cheque Date (PDC) *
              </label>
              <input
                type="date"
                required
                value={chequeDate}
                onChange={(e) => setChequeDate(e.target.value)}
                style={{ width: '100%', fontSize: '13px', padding: '7px 10px', borderRadius: '6px' }}
              />
            </div>

            <div>
              <label style={{ display: 'block', fontSize: '12px', fontWeight: 650, color: '#334155', marginBottom: '4px' }}>
                Cheque Amount (₹) *
              </label>
              <input
                type="number"
                min="500"
                required
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                style={{ width: '100%', fontSize: '13px', padding: '7px 10px', borderRadius: '6px', fontWeight: 700 }}
              />
            </div>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: '1.2fr 1fr', gap: '12px', marginBottom: '12px' }}>
            <div>
              <label style={{ display: 'block', fontSize: '12px', fontWeight: 650, color: '#334155', marginBottom: '4px' }}>
                Bank Name *
              </label>
              <select
                value={bankName}
                onChange={(e) => setBankName(e.target.value)}
                style={{ width: '100%', fontSize: '13px', padding: '7px 10px', borderRadius: '6px' }}
              >
                <option value="HDFC Bank">HDFC Bank</option>
                <option value="State Bank of India">State Bank of India</option>
                <option value="ICICI Bank">ICICI Bank</option>
                <option value="Axis Bank">Axis Bank</option>
                <option value="Bank of Baroda">Bank of Baroda</option>
                <option value="Kotak Mahindra Bank">Kotak Mahindra Bank</option>
                <option value="Surat District Co-op Bank">Surat District Co-op Bank</option>
                <option value="Surat Peoples Co-op Bank">Surat Peoples Co-op Bank</option>
                <option value="Other Bank">Other Bank</option>
              </select>
            </div>

            <div>
              <label style={{ display: 'block', fontSize: '12px', fontWeight: 650, color: '#334155', marginBottom: '4px' }}>
                Bank Branch City / Location
              </label>
              <input
                type="text"
                placeholder="Ghod Dod Road / Athwagate"
                value={bankBranch}
                onChange={(e) => setBankBranch(e.target.value)}
                style={{ width: '100%', fontSize: '13px', padding: '7px 10px', borderRadius: '6px' }}
              />
            </div>
          </div>

          <div style={{ marginBottom: '14px' }}>
            <label style={{ display: 'block', fontSize: '12px', fontWeight: 650, color: '#334155', marginBottom: '4px' }}>
              Account Holder / Payer Name (Parent) *
            </label>
            <input
              type="text"
              required
              placeholder="e.g. Ramesh Patel"
              value={accountHolder}
              onChange={(e) => setAccountHolder(e.target.value)}
              style={{ width: '100%', fontSize: '13px', padding: '7px 10px', borderRadius: '6px' }}
            />
          </div>

          <div style={{ marginBottom: '16px' }}>
            <label style={{ display: 'block', fontSize: '12px', fontWeight: 650, color: '#334155', marginBottom: '4px' }}>
              Vault Notes / Memo
            </label>
            <input
              type="text"
              placeholder="e.g. Cheque envelope in Vault Drawer 2B"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              style={{ width: '100%', fontSize: '13px', padding: '7px 10px', borderRadius: '6px' }}
            />
          </div>

          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px' }}>
            <button type="button" className="btn btn-secondary" onClick={onClose} disabled={saving}>
              Cancel
            </button>
            <button type="submit" className="btn btn-primary" disabled={saving}>
              {saving ? 'Depositing to Vault...' : '🏦 Register PDC in Vault'}
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}

export function PDCBounceModal({ pdc, onClose, onSuccess }) {
  const [reason, setReason] = useState('Insufficient Funds')
  const [charge, setCharge] = useState('500')
  const [saving, setSaving] = useState(false)
  const [noticeData, setNoticeData] = useState(null)
  const [error, setError] = useState('')

  const handleRecordBounce = async (e) => {
    e.preventDefault()
    setSaving(true)
    setError('')

    try {
      const res = await api.post(
        `/fees/pdc/${pdc.id}/bounce?bounce_reason=${encodeURIComponent(reason.trim())}&bounce_charge=${Number(charge)}`
      )
      setNoticeData(res)
      onSuccess?.()
    } catch (err) {
      setError(err?.message || 'Failed to record cheque bounce')
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-card" style={{ maxWidth: '540px', width: '95%' }} onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <div>
            <span className="pill pill-red">Cheque Dishonor & Bounce Alert</span>
            <h3 style={{ margin: '6px 0 2px' }}>Record Bounced Cheque #{pdc.cheque_number}</h3>
            <p style={{ margin: 0, fontSize: '13px', color: '#64748b' }}>
              Student: {pdc.student_name} &bull; Amount: {inr(pdc.amount)} ({pdc.bank_name})
            </p>
          </div>
          <button className="icon-btn" onClick={onClose}>&times;</button>
        </div>

        {error && <div className="banner banner-error" style={{ margin: '14px 20px 0' }}>{error}</div>}

        {!noticeData ? (
          <form onSubmit={handleRecordBounce} style={{ padding: '16px 20px 20px' }}>
            <div style={{ marginBottom: '12px' }}>
              <label style={{ display: 'block', fontSize: '12px', fontWeight: 650, color: '#334155', marginBottom: '4px' }}>
                Bank Return Reason *
              </label>
              <select
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                style={{ width: '100%', fontSize: '13px', padding: '7px 10px', borderRadius: '6px' }}
              >
                <option value="Insufficient Funds">Funds Insufficient (Code 01)</option>
                <option value="Signature Differs">Drawer Signature Differs</option>
                <option value="Stop Payment">Payment Stopped by Drawer</option>
                <option value="Account Blocked">Account Dormant / Frozen</option>
                <option value="Date Expired / Stale">Stale Cheque (Over 3 Months)</option>
              </select>
            </div>

            <div style={{ marginBottom: '16px' }}>
              <label style={{ display: 'block', fontSize: '12px', fontWeight: 650, color: '#334155', marginBottom: '4px' }}>
                Bank Bounce Processing Charge (₹)
              </label>
              <input
                type="number"
                min="0"
                step="50"
                value={charge}
                onChange={(e) => setCharge(e.target.value)}
                style={{ width: '100%', fontSize: '13px', padding: '7px 10px', borderRadius: '6px' }}
              />
              <span style={{ fontSize: '11px', color: '#64748b', display: 'block', marginTop: '3px' }}>
                Standard bank fee charged to student ledger (default: ₹500).
              </span>
            </div>

            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px' }}>
              <button type="button" className="btn btn-secondary" onClick={onClose} disabled={saving}>
                Cancel
              </button>
              <button type="submit" className="btn btn-primary" style={{ background: '#dc2626', borderColor: '#b91c1c' }} disabled={saving}>
                {saving ? 'Processing...' : '🚨 Record Bounce & Generate Notice'}
              </button>
            </div>
          </form>
        ) : (
          <div style={{ padding: '16px 20px 20px' }}>
            <div className="banner banner-success" style={{ marginBottom: '14px', color: '#15803d' }}>
              ✓ Cheque #{noticeData.cheque_number} marked as Bounced. Total payable: {inr(noticeData.total_payable)}.
            </div>

            <div style={{ marginBottom: '14px' }}>
              <label style={{ display: 'block', fontSize: '12px', fontWeight: 700, color: '#334155', marginBottom: '4px' }}>
                Pre-formatted WhatsApp Bounce Notice:
              </label>
              <pre
                style={{
                  background: '#0f172a',
                  color: '#f8fafc',
                  padding: '12px',
                  borderRadius: '6px',
                  fontSize: '11.5px',
                  whiteSpace: 'pre-wrap',
                  maxHeight: '220px',
                  overflowY: 'auto',
                }}
              >
                {noticeData.whatsapp_message}
              </pre>
            </div>

            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px' }}>
              <button type="button" className="btn btn-secondary" onClick={onClose}>
                Done
              </button>
              <a
                href={noticeData.whatsapp_url}
                target="_blank"
                rel="noreferrer"
                className="btn btn-primary"
                style={{ background: '#16a34a', borderColor: '#15803d', display: 'inline-flex', alignItems: 'center', gap: '6px' }}
              >
                <Icon name="whatsapp" size={16} />
                <span>Send WhatsApp Notice to Parent</span>
              </a>
            </div>
          </div>
        )}
      </div>
    </div>
  )
}

export default function PDCLedgerView({ branchId }) {
  const [filterTab, setFilterTab] = useState('all') // 'all', 'maturing_7', 'in_hand', 'deposited', 'cleared', 'bounced'
  const [searchQuery, setSearchQuery] = useState('')
  const [showRecordModal, setShowRecordModal] = useState(false)
  const [bouncingPDC, setBouncingPDC] = useState(null)
  const [processingId, setProcessingId] = useState(null)

  // Fetch KPIs
  const { data: kpis, reload: reloadKpis } = useAsync(() => api.get('/fees/pdc/kpis', { branch_id: branchId }), [branchId])

  // Fetch list
  const { data: pdcList, loading, error, reload } = useAsync(async () => {
    const params = { branch_id: branchId, limit: 500 }
    if (filterTab === 'maturing_7') {
      params.maturing_within_days = 7
    } else if (filterTab !== 'all') {
      params.status = filterTab
    }
    return (await api.get('/fees/pdc', params)) || []
  }, [branchId, filterTab])

  const filteredPDCs = useMemo(() => {
    return (pdcList || []).filter((p) => {
      if (!searchQuery) return true
      const q = searchQuery.toLowerCase()
      return (
        p.cheque_number.toLowerCase().includes(q) ||
        p.bank_name.toLowerCase().includes(q) ||
        p.student_name.toLowerCase().includes(q) ||
        p.admission_no.toLowerCase().includes(q) ||
        p.account_holder.toLowerCase().includes(q)
      )
    })
  }, [pdcList, searchQuery])

  const handleDeposit = async (pdc) => {
    if (!confirm(`Deposit Cheque #${pdc.cheque_number} (${inr(pdc.amount)}) in bank for clearing?`)) return
    setProcessingId(pdc.id)
    try {
      await api.post(`/fees/pdc/${pdc.id}/deposit`)
      await reload()
      await reloadKpis()
    } catch (err) {
      alert(err?.message || 'Failed to deposit cheque')
    } finally {
      setProcessingId(null)
    }
  }

  const handleClear = async (pdc) => {
    if (!confirm(`Confirm clearance of Cheque #${pdc.cheque_number} (${inr(pdc.amount)})? This will automatically credit payment to the student fee ledger.`)) return
    setProcessingId(pdc.id)
    try {
      await api.post(`/fees/pdc/${pdc.id}/clear`)
      await reload()
      await reloadKpis()
    } catch (err) {
      alert(err?.message || 'Failed to clear cheque')
    } finally {
      setProcessingId(null)
    }
  }

  const handleDelete = async (pdc) => {
    if (!confirm(`Return/Delete Cheque #${pdc.cheque_number}?`)) return
    try {
      await api.delete(`/fees/pdc/${pdc.id}`)
      await reload()
      await reloadKpis()
    } catch (err) {
      alert(err?.message || 'Failed to delete cheque')
    }
  }

  return (
    <div style={{ display: 'grid', gap: '18px' }}>
      {/* KPI Bar */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(170px, 1fr))', gap: '12px' }}>
        <div style={{ background: 'var(--panel)', border: '1px solid var(--border)', borderRadius: 'var(--radius)', padding: '12px 16px' }}>
          <div className="muted" style={{ fontSize: '11px', fontWeight: 700, textTransform: 'uppercase' }}>In Vault (Safe)</div>
          <div style={{ fontSize: '20px', fontWeight: 800, color: '#2563eb', marginTop: '2px' }}>
            {inr(kpis?.in_hand_amount || 0)}
          </div>
          <div className="muted" style={{ fontSize: '11.5px', marginTop: '2px' }}>
            {kpis?.in_hand_count || 0} Cheques in Hand
          </div>
        </div>

        <div style={{ background: '#fffbeb', border: '1.5px solid #fde68a', borderRadius: 'var(--radius)', padding: '12px 16px' }}>
          <div style={{ color: '#b45309', fontSize: '11px', fontWeight: 700, textTransform: 'uppercase' }}>
            ⏰ Maturing Next 7 Days
          </div>
          <div style={{ fontSize: '20px', fontWeight: 800, color: '#d97706', marginTop: '2px' }}>
            {inr(kpis?.maturing_next_7_days_amount || 0)}
          </div>
          <div style={{ color: '#b45309', fontSize: '11.5px', marginTop: '2px' }}>
            {kpis?.maturing_next_7_days_count || 0} Cheques Due for Deposit
          </div>
        </div>

        <div style={{ background: 'var(--panel)', border: '1px solid var(--border)', borderRadius: 'var(--radius)', padding: '12px 16px' }}>
          <div className="muted" style={{ fontSize: '11px', fontWeight: 700, textTransform: 'uppercase' }}>In Bank Clearing</div>
          <div style={{ fontSize: '20px', fontWeight: 800, color: '#0891b2', marginTop: '2px' }}>
            {inr(kpis?.deposited_amount || 0)}
          </div>
          <div className="muted" style={{ fontSize: '11.5px', marginTop: '2px' }}>
            {kpis?.deposited_count || 0} Awaiting Clearance
          </div>
        </div>

        <div style={{ background: 'var(--panel)', border: '1px solid var(--border)', borderRadius: 'var(--radius)', padding: '12px 16px' }}>
          <div className="muted" style={{ fontSize: '11px', fontWeight: 700, textTransform: 'uppercase' }}>Cleared & Credited</div>
          <div style={{ fontSize: '20px', fontWeight: 800, color: '#16a34a', marginTop: '2px' }}>
            {inr(kpis?.cleared_amount || 0)}
          </div>
          <div className="muted" style={{ fontSize: '11.5px', marginTop: '2px' }}>
            {kpis?.cleared_count || 0} Realized Payments
          </div>
        </div>

        {kpis?.bounced_count > 0 && (
          <div style={{ background: '#fef2f2', border: '1.5px solid #fecaca', borderRadius: 'var(--radius)', padding: '12px 16px' }}>
            <div style={{ color: '#b91c1c', fontSize: '11px', fontWeight: 700, textTransform: 'uppercase' }}>
              🚨 Bounced Cheques
            </div>
            <div style={{ fontSize: '20px', fontWeight: 800, color: '#dc2626', marginTop: '2px' }}>
              {inr(kpis?.bounced_amount || 0)}
            </div>
            <div style={{ color: '#b91c1c', fontSize: '11.5px', marginTop: '2px' }}>
              {kpis?.bounced_count || 0} Dishonored Cheques
            </div>
          </div>
        )}
      </div>

      {/* Control Bar: Filters, Search & Record Button */}
      <div
        style={{
          background: 'var(--panel)',
          border: '1px solid var(--border)',
          borderRadius: 'var(--radius)',
          padding: '12px 16px',
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          flexWrap: 'wrap',
          gap: '10px',
        }}
      >
        <div style={{ display: 'flex', gap: '6px', alignItems: 'center', flexWrap: 'wrap' }}>
          <button
            type="button"
            className={`btn ${filterTab === 'all' ? 'btn-primary' : 'btn-secondary'}`}
            style={{ fontSize: '12px', padding: '5px 10px' }}
            onClick={() => setFilterTab('all')}
          >
            All PDCs ({kpis?.total_pdcs || 0})
          </button>
          <button
            type="button"
            className={`btn ${filterTab === 'maturing_7' ? 'btn-primary' : 'btn-secondary'}`}
            style={{
              fontSize: '12px',
              padding: '5px 10px',
              color: filterTab === 'maturing_7' ? '#ffffff' : '#d97706',
              borderColor: '#fde68a',
            }}
            onClick={() => setFilterTab('maturing_7')}
          >
            ⏰ Maturing Soon ({kpis?.maturing_next_7_days_count || 0})
          </button>
          <button
            type="button"
            className={`btn ${filterTab === 'in_hand' ? 'btn-primary' : 'btn-secondary'}`}
            style={{ fontSize: '12px', padding: '5px 10px' }}
            onClick={() => setFilterTab('in_hand')}
          >
            In Vault ({kpis?.in_hand_count || 0})
          </button>
          <button
            type="button"
            className={`btn ${filterTab === 'deposited' ? 'btn-primary' : 'btn-secondary'}`}
            style={{ fontSize: '12px', padding: '5px 10px' }}
            onClick={() => setFilterTab('deposited')}
          >
            In Bank Clearing ({kpis?.deposited_count || 0})
          </button>
          <button
            type="button"
            className={`btn ${filterTab === 'cleared' ? 'btn-primary' : 'btn-secondary'}`}
            style={{ fontSize: '12px', padding: '5px 10px' }}
            onClick={() => setFilterTab('cleared')}
          >
            Cleared ({kpis?.cleared_count || 0})
          </button>
          {kpis?.bounced_count > 0 && (
            <button
              type="button"
              className={`btn ${filterTab === 'bounced' ? 'btn-primary' : 'btn-secondary'}`}
              style={{ fontSize: '12px', padding: '5px 10px', color: filterTab === 'bounced' ? '#ffffff' : '#dc2626' }}
              onClick={() => setFilterTab('bounced')}
            >
              🚨 Bounced ({kpis?.bounced_count || 0})
            </button>
          )}
        </div>

        <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
          <input
            type="text"
            placeholder="Search cheque #, bank, student..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            style={{ fontSize: '12px', padding: '5px 10px', width: '220px', borderRadius: '6px' }}
          />

          <button
            type="button"
            className="btn btn-primary"
            onClick={() => setShowRecordModal(true)}
            style={{ fontSize: '12px', padding: '6px 12px', display: 'inline-flex', alignItems: 'center', gap: '6px' }}
          >
            <Icon name="plus" size={14} />
            <span>Deposit PDC in Vault</span>
          </button>
        </div>
      </div>

      {loading && <Loading label="Loading post-dated cheques vault..." />}
      {error && <div className="banner banner-error">{error?.message || 'Failed to load cheques'}</div>}

      {/* Cheques Table */}
      {!loading && filteredPDCs.length === 0 ? (
        <div style={{ background: 'var(--panel)', padding: '36px', textAlign: 'center', borderRadius: 'var(--radius)', border: '1px solid var(--border)' }}>
          <Icon name="checkCircle" size={32} style={{ color: '#10b981', margin: '0 auto 8px' }} />
          <h4 style={{ margin: '0 0 4px', fontSize: '15px' }}>No Post-Dated Cheques in this View</h4>
          <p className="muted" style={{ margin: 0, fontSize: '13px' }}>
            Cheques received from parents for tuition fees and installments will be tracked here.
          </p>
        </div>
      ) : (
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Cheque Details</th>
                <th>Student & Account Holder</th>
                <th>Maturity Date</th>
                <th>Amount</th>
                <th>Status</th>
                <th>Linked Invoice</th>
                <th style={{ textAlign: 'right' }}>Actions</th>
              </tr>
            </thead>
            <tbody>
              {filteredPDCs.map((pdc) => {
                const cfg = STATUS_CONFIG[pdc.status] || STATUS_CONFIG.in_hand
                const isDueSoon = pdc.status in { in_hand: 1, deposited: 1 } && pdc.days_until_maturity <= 7
                const isBusy = processingId === pdc.id

                return (
                  <tr key={pdc.id}>
                    <td>
                      <div style={{ fontWeight: 750, fontSize: '13px', color: '#1e293b' }}>
                        Cheque #{pdc.cheque_number}
                      </div>
                      <div className="muted" style={{ fontSize: '11px', marginTop: '1px' }}>
                        {pdc.bank_name} &bull; {pdc.bank_branch}
                      </div>
                    </td>

                    <td>
                      <div style={{ fontWeight: 650, fontSize: '12.5px' }}>{pdc.student_name}</div>
                      <div className="muted" style={{ fontSize: '11px' }}>
                        {pdc.admission_no} &bull; Payer: <strong>{pdc.account_holder}</strong>
                      </div>
                    </td>

                    <td>
                      <div style={{ fontWeight: 650, fontSize: '12.5px' }}>
                        {fmtDate(pdc.cheque_date)}
                      </div>
                      <div style={{ fontSize: '11px', marginTop: '1px' }}>
                        {pdc.status === 'cleared' ? (
                          <span style={{ color: '#16a34a' }}>Cleared on {fmtDate(pdc.cleared_on)}</span>
                        ) : pdc.status === 'bounced' ? (
                          <span style={{ color: '#dc2626' }}>Bounced on {fmtDate(pdc.bounced_on)}</span>
                        ) : pdc.days_until_maturity === 0 ? (
                          <span style={{ color: '#d97706', fontWeight: 700 }}>📅 Due Today</span>
                        ) : pdc.days_until_maturity < 0 ? (
                          <span style={{ color: '#dc2626', fontWeight: 700 }}>Matured ({Math.abs(pdc.days_until_maturity)}d ago)</span>
                        ) : isDueSoon ? (
                          <span style={{ color: '#d97706', fontWeight: 700 }}>Due in {pdc.days_until_maturity} day(s)</span>
                        ) : (
                          <span className="muted">In {pdc.days_until_maturity} days</span>
                        )}
                      </div>
                    </td>

                    <td>
                      <span style={{ fontWeight: 800, fontSize: '14px', color: pdc.status === 'bounced' ? '#dc2626' : 'var(--text)' }}>
                        {inr(pdc.amount)}
                      </span>
                    </td>

                    <td>
                      <span
                        style={{
                          fontSize: '11px',
                          fontWeight: 700,
                          padding: '2px 8px',
                          borderRadius: '4px',
                          background: cfg.bg,
                          color: cfg.color,
                          border: `1px solid ${cfg.border}`,
                          display: 'inline-block',
                        }}
                      >
                        {cfg.label}
                      </span>
                      {pdc.bounce_reason && (
                        <div style={{ fontSize: '10.5px', color: '#b91c1c', marginTop: '2px', maxWidth: '160px' }}>
                          Reason: {pdc.bounce_reason}
                        </div>
                      )}
                    </td>

                    <td>
                      {pdc.invoice_title ? (
                        <div>
                          <div style={{ fontSize: '11.5px', fontWeight: 600 }}>{pdc.invoice_title}</div>
                          <div className="muted" style={{ fontSize: '10.5px' }}>
                            Bal: {inr(pdc.invoice_balance || 0)}
                          </div>
                        </div>
                      ) : (
                        <span className="muted" style={{ fontSize: '11.5px' }}>Advance / None</span>
                      )}
                    </td>

                    <td style={{ textAlign: 'right' }}>
                      <div style={{ display: 'inline-flex', gap: '6px', alignItems: 'center' }}>
                        {pdc.status === 'in_hand' && (
                          <button
                            type="button"
                            className="btn btn-secondary"
                            style={{ fontSize: '11px', padding: '3px 8px', color: '#d97706' }}
                            onClick={() => handleDeposit(pdc)}
                            disabled={isBusy}
                          >
                            Deposit in Bank
                          </button>
                        )}

                        {pdc.status === 'deposited' && (
                          <button
                            type="button"
                            className="btn btn-secondary"
                            style={{ fontSize: '11px', padding: '3px 8px', color: '#16a34a', borderColor: '#bbf7d0' }}
                            onClick={() => handleClear(pdc)}
                            disabled={isBusy}
                          >
                            ✓ Clear Cheque
                          </button>
                        )}

                        {(pdc.status === 'deposited' || pdc.status === 'in_hand') && (
                          <button
                            type="button"
                            className="btn btn-secondary"
                            style={{ fontSize: '11px', padding: '3px 8px', color: '#dc2626' }}
                            onClick={() => setBouncingPDC(pdc)}
                            disabled={isBusy}
                          >
                            🚨 Bounce
                          </button>
                        )}

                        {pdc.status === 'bounced' && (
                          <button
                            type="button"
                            className="btn btn-secondary"
                            style={{ fontSize: '11px', padding: '3px 8px', color: '#16a34a' }}
                            onClick={() => setBouncingPDC(pdc)}
                          >
                            <Icon name="whatsapp" size={12} />
                            <span>WhatsApp Notice</span>
                          </button>
                        )}

                        {(pdc.status === 'in_hand' || pdc.status === 'bounced') && (
                          <button
                            type="button"
                            onClick={() => handleDelete(pdc)}
                            style={{ background: 'none', border: 'none', color: '#94a3b8', cursor: 'pointer', fontSize: '14px', padding: '2px 4px' }}
                            title="Return or delete cheque"
                          >
                            &times;
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      )}

      {/* Record Cheque Modal */}
      {showRecordModal && (
        <RecordPDCModal
          branchId={branchId}
          onClose={() => setShowRecordModal(false)}
          onSuccess={() => {
            reload()
            reloadKpis()
          }}
        />
      )}

      {/* Bounce Cheque Modal */}
      {bouncingPDC && (
        <PDCBounceModal
          pdc={bouncingPDC}
          onClose={() => setBouncingPDC(null)}
          onSuccess={() => {
            reload()
            reloadKpis()
          }}
        />
      )}
    </div>
  )
}
