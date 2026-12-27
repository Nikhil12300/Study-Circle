import { useState, useMemo } from 'react'
import { api } from '../api.js'
import { fmtDate, inr, Icon, Loading, useAsync } from '../ui.jsx'

export default function InstallmentPlanModal({ branchId, onClose, onSuccess }) {
  const [studentId, setStudentId] = useState('')
  const [batchId, setBatchId] = useState('')
  const [planType, setPlanType] = useState('3_term') // 'full', '2_term', '3_term', 'quarterly', 'custom'
  const [planName, setPlanName] = useState('CBSE Academic Fee Plan 2026–27')
  const [totalAmount, setTotalAmount] = useState('60000')
  const [firstDueDate, setFirstDueDate] = useState(new Date().toISOString().slice(0, 10))
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')

  // Load students & batches
  const studentsReq = useAsync(() => api.get('/students', { branch_id: branchId, limit: 500 }), [branchId])
  const batchesReq = useAsync(() => api.get('/batches', { branch_id: branchId }), [branchId])

  const students = studentsReq.data || []
  const batches = batchesReq.data || []

  // If student selected, auto-fill student name or default plan name
  const selectedStudent = useMemo(() => {
    return students.find((s) => s.id === Number(studentId))
  }, [students, studentId])

  // Calculate live preview of installments
  const previewInstallments = useMemo(() => {
    const tot = Number(totalAmount) || 0
    if (tot <= 0) return []
    const firstDateObj = new Date(firstDueDate || new Date())

    const addDays = (d, days) => {
      const res = new Date(d)
      res.setDate(res.getDate() + days)
      return res.toISOString().slice(0, 10)
    }

    if (planType === 'full') {
      return [{ installment_no: 1, title: `${planName} - Full Payment`, amount: tot, due_date: firstDueDate }]
    } else if (planType === '2_term') {
      const a1 = Math.floor(tot / 2)
      const a2 = tot - a1
      return [
        { installment_no: 1, title: `${planName} - Term 1 (50%)`, amount: a1, due_date: firstDueDate },
        { installment_no: 2, title: `${planName} - Term 2 (50%)`, amount: a2, due_date: addDays(firstDateObj, 120) },
      ]
    } else if (planType === '3_term') {
      const a1 = Math.floor(tot * 0.40)
      const a2 = Math.floor(tot * 0.30)
      const a3 = tot - a1 - a2
      return [
        { installment_no: 1, title: `${planName} - Term 1 (40%)`, amount: a1, due_date: firstDueDate },
        { installment_no: 2, title: `${planName} - Term 2 (30%)`, amount: a2, due_date: addDays(firstDateObj, 90) },
        { installment_no: 3, title: `${planName} - Term 3 (30%)`, amount: a3, due_date: addDays(firstDateObj, 180) },
      ]
    } else if (planType === 'quarterly') {
      const base = Math.floor(tot / 4)
      const rem = tot - base * 4
      return [
        { installment_no: 1, title: `${planName} - Q1 (25%)`, amount: base, due_date: firstDueDate },
        { installment_no: 2, title: `${planName} - Q2 (25%)`, amount: base, due_date: addDays(firstDateObj, 75) },
        { installment_no: 3, title: `${planName} - Q3 (25%)`, amount: base, due_date: addDays(firstDateObj, 150) },
        { installment_no: 4, title: `${planName} - Q4 (25%)`, amount: base + rem, due_date: addDays(firstDateObj, 225) },
      ]
    }
    return []
  }, [totalAmount, planType, planName, firstDueDate])

  const handleGenerate = async (e) => {
    e.preventDefault()
    if (!studentId) {
      setError('Please select a student')
      return
    }
    const tot = Number(totalAmount)
    if (!tot || tot <= 0) {
      setError('Please enter a valid total amount')
      return
    }

    setSaving(true)
    setError('')

    try {
      await api.post('/fees/installments/generate', {
        student_id: Number(studentId),
        batch_id: batchId ? Number(batchId) : null,
        plan_name: planName.trim(),
        total_amount: tot,
        plan_type: planType,
        first_due_date: firstDueDate,
      })
      onSuccess?.()
      onClose()
    } catch (err) {
      setError(err?.message || 'Failed to generate installment schedule')
      setSaving(false)
    }
  }

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div
        className="modal-card"
        style={{ maxWidth: '640px', width: '95%' }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="modal-header">
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              <span className="pill pill-green">Smart Fee Scheduler</span>
              <span className="pill pill-blue">Surat CBSE Tuition</span>
            </div>
            <h3 style={{ margin: '6px 0 2px' }}>Generate Multi-Installment Plan</h3>
            <p style={{ margin: 0, fontSize: '13px', color: '#64748b' }}>
              Automatically split annual course fees into Term 1/2/3 or quarterly installments.
            </p>
          </div>
          <button className="icon-btn" onClick={onClose}>&times;</button>
        </div>

        {error && <div className="banner banner-error" style={{ margin: '14px 20px 0' }}>{error}</div>}

        <form onSubmit={handleGenerate} style={{ padding: '16px 20px 20px' }}>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px', marginBottom: '14px' }}>
            {/* Student Picker */}
            <div>
              <label style={{ display: 'block', fontSize: '12.5px', fontWeight: 650, color: '#334155', marginBottom: '4px' }}>
                Student *
              </label>
              <select
                required
                value={studentId}
                onChange={(e) => {
                  setStudentId(e.target.value)
                  const st = students.find((s) => s.id === Number(e.target.value))
                  if (st) {
                    setPlanName(`Class ${st.class_level || '10'} CBSE Fee Plan 2026–27`)
                  }
                }}
                style={{ width: '100%', fontSize: '13px', padding: '7px 10px', borderRadius: '6px' }}
              >
                <option value="">Choose a student</option>
                {students.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.full_name} ({s.admission_no} • Class {s.class_level})
                  </option>
                ))}
              </select>
            </div>

            {/* Batch Picker */}
            <div>
              <label style={{ display: 'block', fontSize: '12.5px', fontWeight: 650, color: '#334155', marginBottom: '4px' }}>
                Enrolled Batch (Optional)
              </label>
              <select
                value={batchId}
                onChange={(e) => setBatchId(e.target.value)}
                style={{ width: '100%', fontSize: '13px', padding: '7px 10px', borderRadius: '6px' }}
              >
                <option value="">General Coaching / All Subjects</option>
                {batches.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.name} ({b.subject} • Class {b.class_level})
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: '1.4fr 1fr', gap: '12px', marginBottom: '14px' }}>
            <div>
              <label style={{ display: 'block', fontSize: '12.5px', fontWeight: 650, color: '#334155', marginBottom: '4px' }}>
                Plan Name / Academic Session *
              </label>
              <input
                type="text"
                required
                value={planName}
                onChange={(e) => setPlanName(e.target.value)}
                placeholder="e.g. Class 10 CBSE 3-Term Plan 2026-27"
                style={{ width: '100%', fontSize: '13px', padding: '7px 10px', borderRadius: '6px' }}
              />
            </div>

            <div>
              <label style={{ display: 'block', fontSize: '12.5px', fontWeight: 650, color: '#334155', marginBottom: '4px' }}>
                Total Annual Amount (₹) *
              </label>
              <input
                type="number"
                min="1000"
                step="500"
                required
                value={totalAmount}
                onChange={(e) => setTotalAmount(e.target.value)}
                style={{ width: '100%', fontSize: '13px', padding: '7px 10px', borderRadius: '6px', fontWeight: 700 }}
              />
            </div>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px', marginBottom: '16px' }}>
            {/* Installment Structure Presets */}
            <div>
              <label style={{ display: 'block', fontSize: '12.5px', fontWeight: 650, color: '#334155', marginBottom: '4px' }}>
                Installment Structure Preset *
              </label>
              <select
                value={planType}
                onChange={(e) => setPlanType(e.target.value)}
                style={{ width: '100%', fontSize: '13px', padding: '7px 10px', borderRadius: '6px', fontWeight: 600 }}
              >
                <option value="3_term">3-Term Trimester Plan (40% - 30% - 30%)</option>
                <option value="2_term">2-Term Semester Plan (50% - 50%)</option>
                <option value="quarterly">Quarterly Plan (4 x 25% installments)</option>
                <option value="full">Single Full Upfront Payment (100%)</option>
              </select>
            </div>

            {/* First Due Date */}
            <div>
              <label style={{ display: 'block', fontSize: '12.5px', fontWeight: 650, color: '#334155', marginBottom: '4px' }}>
                First Installment Due Date *
              </label>
              <input
                type="date"
                required
                value={firstDueDate}
                onChange={(e) => setFirstDueDate(e.target.value)}
                style={{ width: '100%', fontSize: '13px', padding: '7px 10px', borderRadius: '6px' }}
              />
            </div>
          </div>

          {/* Live Installment Schedule Preview */}
          <div
            style={{
              background: '#f8fafc',
              border: '1.5px solid #e2e8f0',
              borderRadius: '8px',
              padding: '12px 14px',
              marginBottom: '18px',
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px' }}>
              <span style={{ fontSize: '12px', fontWeight: 700, color: '#1e293b', textTransform: 'uppercase' }}>
                Installment Breakdown Preview ({previewInstallments.length} Invoices)
              </span>
              <span style={{ fontSize: '13px', fontWeight: 750, color: '#2563eb' }}>
                Total: {inr(Number(totalAmount) || 0)}
              </span>
            </div>

            <div style={{ display: 'grid', gap: '6px' }}>
              {previewInstallments.map((inst, idx) => (
                <div
                  key={idx}
                  style={{
                    background: '#ffffff',
                    border: '1px solid #cbd5e1',
                    borderRadius: '6px',
                    padding: '8px 12px',
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                  }}
                >
                  <div>
                    <div style={{ fontWeight: 650, fontSize: '12.5px', color: '#1e293b' }}>
                      {inst.title}
                    </div>
                    <div className="muted" style={{ fontSize: '11px', marginTop: '2px' }}>
                      Due Date: <strong>{fmtDate(inst.due_date)}</strong>
                    </div>
                  </div>
                  <div style={{ textAlign: 'right' }}>
                    <span style={{ fontSize: '14px', fontWeight: 750, color: '#0f172a' }}>
                      {inr(inst.amount)}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Actions */}
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px' }}>
            <button type="button" className="btn btn-secondary" onClick={onClose} disabled={saving}>
              Cancel
            </button>
            <button type="submit" className="btn btn-primary" disabled={saving}>
              {saving ? 'Generating Invoices...' : `⚡ Generate ${previewInstallments.length}-Part Installment Plan`}
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}
