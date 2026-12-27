import { useState, useEffect } from 'react'
import { api } from '../api.js'
import { fmtDate, Icon, Loading } from '../ui.jsx'

export default function PTMDiscussionModal({ slot, onClose, onSuccess }) {
  const [activeTab, setActiveTab] = useState('minutes') // 'minutes' | 'actions' | 'whatsapp'
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [successNote, setSuccessNote] = useState('')

  // Form Fields
  const [statusVal, setStatusVal] = useState(slot?.status || 'completed')
  const [facultyRemarks, setFacultyRemarks] = useState(slot?.faculty_remarks || '')
  const [strengths, setStrengths] = useState('')
  const [areasOfImprovement, setAreasOfImprovement] = useState('')
  const [parentCommitments, setParentCommitments] = useState('')
  const [followUpDate, setFollowUpDate] = useState('')
  const [alignmentRating, setAlignmentRating] = useState(4)
  const [actionItems, setActionItems] = useState([])

  // New Action Item Draft State
  const [newTitle, setNewTitle] = useState('')
  const [newCategory, setNewCategory] = useState('academic')
  const [newAssignee, setNewAssignee] = useState('student')
  const [newPriority, setNewPriority] = useState('high')
  const [newDueDate, setNewDueDate] = useState('')
  const [addingAction, setAddingAction] = useState(false)

  // WhatsApp Summary State
  const [summaryData, setSummaryData] = useState(null)
  const [loadingSummary, setLoadingSummary] = useState(false)

  // Load existing consultation record on mount
  useEffect(() => {
    let isMounted = true
    async function loadConsultation() {
      if (!slot?.id) return
      try {
        setLoading(true)
        const res = await api.get(`/ptm/slots/${slot.id}/consultation`)
        if (isMounted && res) {
          setStatusVal(res.status || 'completed')
          setFacultyRemarks(res.faculty_remarks || '')
          setStrengths(res.strengths || '')
          setAreasOfImprovement(res.areas_of_improvement || '')
          setParentCommitments(res.parent_commitments || '')
          setFollowUpDate(res.follow_up_date || '')
          setAlignmentRating(res.alignment_rating || 4)
          setActionItems(res.action_items || [])
        }
      } catch (err) {
        if (isMounted) setError(err?.message || 'Failed to load consultation record')
      } finally {
        if (isMounted) setLoading(false)
      }
    }
    loadConsultation()
    return () => { isMounted = false }
  }, [slot?.id])

  // Fetch WhatsApp summary preview when switching to WhatsApp tab
  useEffect(() => {
    if (activeTab === 'whatsapp' && slot?.id) {
      setLoadingSummary(true)
      api.get(`/ptm/slots/${slot.id}/summary-dispatch`)
        .then((res) => setSummaryData(res))
        .catch(() => setSummaryData(null))
        .finally(() => setLoadingSummary(false))
    }
  }, [activeTab, slot?.id])

  const handleSaveConsultation = async (e) => {
    e?.preventDefault()
    setSaving(true)
    setError('')
    setSuccessNote('')

    try {
      const payload = {
        faculty_remarks: facultyRemarks.trim(),
        strengths: strengths.trim(),
        areas_of_improvement: areasOfImprovement.trim(),
        parent_commitments: parentCommitments.trim(),
        follow_up_date: followUpDate || null,
        alignment_rating: alignmentRating,
        status: statusVal,
      }
      const updated = await api.put(`/ptm/slots/${slot.id}/consultation`, payload)
      setActionItems(updated.action_items || [])
      setSuccessNote('Consultation minutes & action plan saved successfully!')
      onSuccess?.()
    } catch (err) {
      setError(err?.message || 'Failed to save consultation minutes')
    } finally {
      setSaving(false)
    }
  }

  const handleAddActionItem = async (e) => {
    e.preventDefault()
    if (!newTitle.trim()) return
    setAddingAction(true)
    setError('')

    try {
      const created = await api.post(`/ptm/slots/${slot.id}/action-items`, {
        title: newTitle.trim(),
        category: newCategory,
        assigned_to: newAssignee,
        priority: newPriority,
        due_date: newDueDate || null,
      })
      setActionItems((prev) => [...prev, created])
      setNewTitle('')
      setNewDueDate('')
      onSuccess?.()
    } catch (err) {
      setError(err?.message || 'Failed to add action item')
    } finally {
      setAddingAction(false)
    }
  }

  const handleToggleActionStatus = async (item) => {
    const nextStatus = item.status === 'completed' ? 'pending' : 'completed'
    try {
      const updated = await api.patch(`/ptm/action-items/${item.id}`, {
        status: nextStatus,
        completion_remarks: nextStatus === 'completed' ? 'Verified by faculty during PTM follow-up' : null,
      })
      setActionItems((prev) => prev.map((it) => (it.id === item.id ? updated : it)))
      onSuccess?.()
    } catch (err) {
      alert(err?.message || 'Failed to update action item status')
    }
  }

  const handleDeleteAction = async (itemId) => {
    if (!confirm('Remove this action item?')) return
    try {
      await api.delete(`/ptm/action-items/${itemId}`)
      setActionItems((prev) => prev.filter((it) => it.id !== itemId))
      onSuccess?.()
    } catch (err) {
      alert(err?.message || 'Failed to remove action item')
    }
  }

  const handleMarkSummarySent = async () => {
    try {
      await api.post(`/ptm/slots/${slot.id}/send-summary`)
      setSummaryData((prev) => prev ? { ...prev, summary_sent_at: new Date().toISOString() } : null)
      setSuccessNote('Marked consultation summary as dispatched to parent!')
      onSuccess?.()
    } catch (err) {
      alert(err?.message || 'Failed to mark summary sent')
    }
  }

  const handlePrint = () => {
    window.print()
  }

  if (!slot) return null

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div
        className="modal-card"
        style={{ maxWidth: '780px', width: '96%', maxHeight: '90vh', display: 'flex', flexDirection: 'column' }}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="modal-header" style={{ padding: '16px 20px', borderBottom: '1px solid var(--border)' }}>
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              <span className="pill pill-green">PTM Consultation & Action Plan</span>
              <span className="pill pill-blue">{slot.room_name}</span>
              {slot.summary_sent_at && <span className="pill pill-ok">WhatsApp Sent</span>}
            </div>
            <h3 style={{ margin: '6px 0 2px', fontSize: '1.2rem' }}>{slot.student_name || 'Student Consultation'}</h3>
            <p style={{ margin: 0, fontSize: '12px', color: '#64748b' }}>
              Adm: <strong>{slot.admission_no}</strong> &bull; Class {slot.class_level || 'CBSE'} &bull; Time: <strong>{slot.start_time} — {slot.end_time}</strong> ({fmtDate(slot.slot_date)})
            </p>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <button
              type="button"
              className="btn btn-secondary"
              onClick={handlePrint}
              style={{ fontSize: '12px', padding: '5px 10px', display: 'inline-flex', alignItems: 'center', gap: '5px' }}
              title="Print official consultation sheet"
            >
              <Icon name="printer" size={14} />
              <span>Print Sheet</span>
            </button>
            <button className="icon-btn" onClick={onClose} style={{ fontSize: '20px' }}>&times;</button>
          </div>
        </div>

        {/* Tab Navigation */}
        <div style={{ display: 'flex', borderBottom: '1px solid var(--border)', background: 'var(--surface-alt)', padding: '0 20px' }}>
          <button
            type="button"
            className={`tab-btn ${activeTab === 'minutes' ? 'active' : ''}`}
            onClick={() => setActiveTab('minutes')}
            style={{
              padding: '12px 16px',
              border: 'none',
              borderBottom: activeTab === 'minutes' ? '2px solid #2563eb' : '2px solid transparent',
              background: 'transparent',
              color: activeTab === 'minutes' ? '#2563eb' : '#64748b',
              fontWeight: 700,
              fontSize: '13px',
              cursor: 'pointer',
            }}
          >
            📝 Consultation Minutes & Notes
          </button>
          <button
            type="button"
            className={`tab-btn ${activeTab === 'actions' ? 'active' : ''}`}
            onClick={() => setActiveTab('actions')}
            style={{
              padding: '12px 16px',
              border: 'none',
              borderBottom: activeTab === 'actions' ? '2px solid #2563eb' : '2px solid transparent',
              background: 'transparent',
              color: activeTab === 'actions' ? '#2563eb' : '#64748b',
              fontWeight: 700,
              fontSize: '13px',
              cursor: 'pointer',
              display: 'inline-flex',
              alignItems: 'center',
              gap: '6px',
            }}
          >
            <span>🎯 Action Plan & Follow-ups</span>
            <span
              style={{
                background: actionItems.length > 0 ? '#4f46e5' : '#94a3b8',
                color: '#ffffff',
                fontSize: '10px',
                padding: '1px 6px',
                borderRadius: '10px',
              }}
            >
              {actionItems.length}
            </span>
          </button>
          <button
            type="button"
            className={`tab-btn ${activeTab === 'whatsapp' ? 'active' : ''}`}
            onClick={() => setActiveTab('whatsapp')}
            style={{
              padding: '12px 16px',
              border: 'none',
              borderBottom: activeTab === 'whatsapp' ? '2px solid #16a34a' : '2px solid transparent',
              background: 'transparent',
              color: activeTab === 'whatsapp' ? '#16a34a' : '#64748b',
              fontWeight: 700,
              fontSize: '13px',
              cursor: 'pointer',
              display: 'inline-flex',
              alignItems: 'center',
              gap: '6px',
            }}
          >
            <Icon name="whatsapp" size={14} />
            <span>WhatsApp Summary Dispatch</span>
          </button>
        </div>

        {/* Modal Body */}
        <div style={{ padding: '18px 20px', overflowY: 'auto', flex: 1 }}>
          {error && <div className="banner banner-error" style={{ marginBottom: '14px' }}>{error}</div>}
          {successNote && <div className="banner banner-success" style={{ marginBottom: '14px', color: '#15803d' }}>✓ {successNote}</div>}
          {loading && <Loading label="Loading consultation minutes and action plan..." />}

          {!loading && (
            <>
              {/* Parent Info Strip */}
              <div
                style={{
                  background: '#f8fafc',
                  border: '1px solid #e2e8f0',
                  borderRadius: '8px',
                  padding: '10px 14px',
                  marginBottom: '16px',
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  flexWrap: 'wrap',
                  gap: '8px',
                }}
              >
                <div>
                  <span style={{ fontSize: '13px', fontWeight: 650, color: '#1e293b' }}>
                    Parent: {slot.parent_name || 'Registered Guardian'}
                  </span>
                  <span style={{ fontSize: '12px', color: '#64748b', marginLeft: '10px' }}>
                    📞 {slot.parent_phone || 'N/A'}
                  </span>
                </div>
                {slot.parent_notes && (
                  <div style={{ fontSize: '12px', color: '#0369a1', fontStyle: 'italic', maxWidth: '400px' }}>
                    Agenda: &ldquo;{slot.parent_notes}&rdquo;
                  </div>
                )}
              </div>

              {/* TAB 1: CONSULTATION MINUTES */}
              {activeTab === 'minutes' && (
                <form onSubmit={handleSaveConsultation} style={{ display: 'grid', gap: '14px' }}>
                  {/* Status & Alignment Rating */}
                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '14px' }}>
                    <div>
                      <label style={{ display: 'block', fontSize: '12px', fontWeight: 700, color: '#334155', marginBottom: '4px' }}>
                        Meeting Status
                      </label>
                      <select
                        value={statusVal}
                        onChange={(e) => setStatusVal(e.target.value)}
                        style={{ width: '100%', fontSize: '13px', padding: '7px 10px', borderRadius: '6px' }}
                      >
                        <option value="completed">✓ Completed (Consultation Concluded)</option>
                        <option value="booked">🕒 In Progress / Follow-up Needed</option>
                        <option value="cancelled">✕ Cancelled / Absent</option>
                      </select>
                    </div>

                    <div>
                      <label style={{ display: 'block', fontSize: '12px', fontWeight: 700, color: '#334155', marginBottom: '4px' }}>
                        Parent-Teacher Alignment Rating (1 to 5)
                      </label>
                      <div style={{ display: 'flex', gap: '6px', alignItems: 'center', marginTop: '4px' }}>
                        {[1, 2, 3, 4, 5].map((star) => (
                          <button
                            key={star}
                            type="button"
                            onClick={() => setAlignmentRating(star)}
                            style={{
                              background: star <= alignmentRating ? '#fef3c7' : '#f1f5f9',
                              border: `1px solid ${star <= alignmentRating ? '#f59e0b' : '#cbd5e1'}`,
                              color: star <= alignmentRating ? '#b45309' : '#94a3b8',
                              padding: '4px 10px',
                              borderRadius: '4px',
                              fontSize: '13px',
                              fontWeight: 750,
                              cursor: 'pointer',
                            }}
                          >
                            ★ {star}
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>

                  {/* Strengths & Focus Areas */}
                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '14px' }}>
                    <div>
                      <label style={{ display: 'block', fontSize: '12px', fontWeight: 700, color: '#166534', marginBottom: '4px' }}>
                        🌟 Key Strengths Observed
                      </label>
                      <textarea
                        rows={3}
                        value={strengths}
                        onChange={(e) => setStrengths(e.target.value)}
                        placeholder="e.g. Conceptually strong in kinematics derivations; neat diagram work..."
                        style={{ width: '100%', fontSize: '13px', padding: '8px', borderRadius: '6px', resize: 'vertical' }}
                      />
                    </div>

                    <div>
                      <label style={{ display: 'block', fontSize: '12px', fontWeight: 700, color: '#991b1b', marginBottom: '4px' }}>
                        🎯 Areas for Improvement / Focus
                      </label>
                      <textarea
                        rows={3}
                        value={areasOfImprovement}
                        onChange={(e) => setAreasOfImprovement(e.target.value)}
                        placeholder="e.g. Calculation speed in 3-mark questions; periodic test time management..."
                        style={{ width: '100%', fontSize: '13px', padding: '8px', borderRadius: '6px', resize: 'vertical' }}
                      />
                    </div>
                  </div>

                  {/* Faculty Remarks & Guidance */}
                  <div>
                    <label style={{ display: 'block', fontSize: '12px', fontWeight: 700, color: '#1e3a8a', marginBottom: '4px' }}>
                      📝 Faculty Discussion Guidance & Academic Strategy
                    </label>
                    <textarea
                      rows={3}
                      value={facultyRemarks}
                      onChange={(e) => setFacultyRemarks(e.target.value)}
                      placeholder="e.g. Advised student to solve 5 NCERT numericals daily and attend Saturday doubt clinics..."
                      style={{ width: '100%', fontSize: '13px', padding: '8px', borderRadius: '6px', resize: 'vertical' }}
                    />
                  </div>

                  {/* Parent Commitments & Follow-up Date */}
                  <div style={{ display: 'grid', gridTemplateColumns: '1.4fr 1fr', gap: '14px' }}>
                    <div>
                      <label style={{ display: 'block', fontSize: '12px', fontWeight: 700, color: '#334155', marginBottom: '4px' }}>
                        🤝 Home Support Commitments by Parent
                      </label>
                      <textarea
                        rows={2}
                        value={parentCommitments}
                        onChange={(e) => setParentCommitments(e.target.value)}
                        placeholder="e.g. Monitor 2-hour daily study slot; ensure cell phone curfew after 10 PM..."
                        style={{ width: '100%', fontSize: '13px', padding: '8px', borderRadius: '6px', resize: 'vertical' }}
                      />
                    </div>

                    <div>
                      <label style={{ display: 'block', fontSize: '12px', fontWeight: 700, color: '#334155', marginBottom: '4px' }}>
                        🗓️ Next Follow-Up Review Date
                      </label>
                      <input
                        type="date"
                        value={followUpDate}
                        onChange={(e) => setFollowUpDate(e.target.value)}
                        style={{ width: '100%', fontSize: '13px', padding: '8px', borderRadius: '6px' }}
                      />
                      <span style={{ fontSize: '11px', color: '#64748b', display: 'block', marginTop: '4px' }}>
                        Recommended date for checking action plan progress before Pre-Boards.
                      </span>
                    </div>
                  </div>

                  {/* Save Button */}
                  <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px', marginTop: '6px' }}>
                    <button type="button" className="btn btn-secondary" onClick={onClose} disabled={saving}>
                      Close
                    </button>
                    <button type="submit" className="btn btn-primary" disabled={saving}>
                      {saving ? 'Saving Record...' : 'Save Consultation Minutes'}
                    </button>
                  </div>
                </form>
              )}

              {/* TAB 2: ACTION PLAN & TASKS */}
              {activeTab === 'actions' && (
                <div style={{ display: 'grid', gap: '18px' }}>
                  {/* Inline Add Action Item Form */}
                  <form
                    onSubmit={handleAddActionItem}
                    style={{
                      background: 'rgba(79, 70, 229, 0.04)',
                      border: '1.5px dashed rgba(79, 70, 229, 0.4)',
                      borderRadius: '8px',
                      padding: '14px 16px',
                    }}
                  >
                    <div style={{ fontWeight: 700, fontSize: '13px', color: '#3730a3', marginBottom: '8px' }}>
                      + Assign New Action Item & Target
                    </div>
                    <div style={{ display: 'grid', gridTemplateColumns: '2fr 1fr 1fr 1fr auto', gap: '8px', alignItems: 'flex-end' }}>
                      <div>
                        <label style={{ fontSize: '11px', fontWeight: 600, color: '#475569', display: 'block', marginBottom: '2px' }}>
                          Target / Action Description *
                        </label>
                        <input
                          type="text"
                          placeholder="e.g. Solve 20 NCERT Ray Optics questions"
                          value={newTitle}
                          onChange={(e) => setNewTitle(e.target.value)}
                          required
                          style={{ width: '100%', fontSize: '12px', padding: '6px 8px' }}
                        />
                      </div>

                      <div>
                        <label style={{ fontSize: '11px', fontWeight: 600, color: '#475569', display: 'block', marginBottom: '2px' }}>
                          Assigned To
                        </label>
                        <select
                          value={newAssignee}
                          onChange={(e) => setNewAssignee(e.target.value)}
                          style={{ width: '100%', fontSize: '12px', padding: '6px 8px' }}
                        >
                          <option value="student">🎓 Student</option>
                          <option value="parent">👨‍👩‍👧 Parent</option>
                          <option value="faculty">👨‍🏫 Faculty</option>
                        </select>
                      </div>

                      <div>
                        <label style={{ fontSize: '11px', fontWeight: 600, color: '#475569', display: 'block', marginBottom: '2px' }}>
                          Priority
                        </label>
                        <select
                          value={newPriority}
                          onChange={(e) => setNewPriority(e.target.value)}
                          style={{ width: '100%', fontSize: '12px', padding: '6px 8px' }}
                        >
                          <option value="high">🔴 High</option>
                          <option value="medium">🟡 Medium</option>
                          <option value="low">🟢 Low</option>
                        </select>
                      </div>

                      <div>
                        <label style={{ fontSize: '11px', fontWeight: 600, color: '#475569', display: 'block', marginBottom: '2px' }}>
                          Due Date
                        </label>
                        <input
                          type="date"
                          value={newDueDate}
                          onChange={(e) => setNewDueDate(e.target.value)}
                          style={{ width: '100%', fontSize: '12px', padding: '6px 8px' }}
                        />
                      </div>

                      <button type="submit" className="btn btn-primary" disabled={addingAction} style={{ fontSize: '12px', padding: '7px 12px' }}>
                        {addingAction ? 'Adding...' : 'Add Item'}
                      </button>
                    </div>
                  </form>

                  {/* Action Items List */}
                  <div>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '10px' }}>
                      <span style={{ fontWeight: 700, fontSize: '13px', color: '#1e293b' }}>
                        Agreed Action Items ({actionItems.length})
                      </span>
                      <span className="muted" style={{ fontSize: '11px' }}>
                        Click checkbox to mark completed
                      </span>
                    </div>

                    {actionItems.length === 0 ? (
                      <div style={{ padding: '24px', textAlign: 'center', background: '#f8fafc', borderRadius: '8px', color: '#64748b', fontSize: '13px' }}>
                        No specific action items assigned yet. Add one above!
                      </div>
                    ) : (
                      <div style={{ display: 'grid', gap: '8px' }}>
                        {actionItems.map((item) => {
                          const isDone = item.status === 'completed'
                          const isOverdue = item.is_overdue

                          return (
                            <div
                              key={item.id}
                              style={{
                                background: isDone ? '#f0fdf4' : isOverdue ? '#fef2f2' : '#ffffff',
                                border: `1px solid ${isDone ? '#bbf7d0' : isOverdue ? '#fecaca' : '#e2e8f0'}`,
                                borderRadius: '8px',
                                padding: '10px 14px',
                                display: 'flex',
                                justifyContent: 'space-between',
                                alignItems: 'center',
                                gap: '12px',
                              }}
                            >
                              <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flex: 1 }}>
                                <input
                                  type="checkbox"
                                  checked={isDone}
                                  onChange={() => handleToggleActionStatus(item)}
                                  style={{ width: '17px', height: '17px', cursor: 'pointer' }}
                                />
                                <div>
                                  <div
                                    style={{
                                      fontSize: '13px',
                                      fontWeight: 650,
                                      color: isDone ? '#166534' : '#1e293b',
                                      textDecoration: isDone ? 'line-through' : 'none',
                                    }}
                                  >
                                    {item.title}
                                  </div>
                                  <div style={{ display: 'flex', gap: '8px', alignItems: 'center', marginTop: '3px', fontSize: '11px', color: '#64748b' }}>
                                    <span style={{ textTransform: 'capitalize' }}>👤 {item.assigned_to}</span>
                                    {item.due_date && <span>📅 Target: {fmtDate(item.due_date)}</span>}
                                    {isOverdue && <span style={{ color: '#ef4444', fontWeight: 700 }}>⚠️ Overdue</span>}
                                    {item.completion_remarks && (
                                      <span style={{ color: '#15803d', fontStyle: 'italic' }}>
                                        &ldquo;{item.completion_remarks}&rdquo;
                                      </span>
                                    )}
                                  </div>
                                </div>
                              </div>

                              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                                <span
                                  style={{
                                    fontSize: '10px',
                                    fontWeight: 750,
                                    padding: '2px 6px',
                                    borderRadius: '4px',
                                    background: item.priority === 'high' ? '#fee2e2' : item.priority === 'medium' ? '#fef3c7' : '#f0fdf4',
                                    color: item.priority === 'high' ? '#b91c1c' : item.priority === 'medium' ? '#b45309' : '#15803d',
                                  }}
                                >
                                  {item.priority.toUpperCase()}
                                </span>
                                <button
                                  type="button"
                                  onClick={() => handleDeleteAction(item.id)}
                                  style={{ background: 'none', border: 'none', color: '#94a3b8', cursor: 'pointer', fontSize: '14px' }}
                                  title="Delete item"
                                >
                                  &times;
                                </button>
                              </div>
                            </div>
                          )
                        })}
                      </div>
                    )}
                  </div>
                </div>
              )}

              {/* TAB 3: WHATSAPP SUMMARY DISPATCH */}
              {activeTab === 'whatsapp' && (
                <div style={{ display: 'grid', gap: '14px' }}>
                  {loadingSummary && <Loading label="Generating official WhatsApp consultation minutes..." />}

                  {summaryData && (
                    <>
                      <div
                        style={{
                          background: '#f0fdf4',
                          border: '1px solid #bbf7d0',
                          borderRadius: '8px',
                          padding: '12px 14px',
                          display: 'flex',
                          justifyContent: 'space-between',
                          alignItems: 'center',
                        }}
                      >
                        <div>
                          <div style={{ fontWeight: 700, fontSize: '13px', color: '#166534' }}>
                            Send Consultation Summary via WhatsApp
                          </div>
                          <div style={{ fontSize: '12px', color: '#15803d', marginTop: '2px' }}>
                            Target Parent: <strong>{summaryData.parent_name}</strong> ({summaryData.parent_phone || 'No phone'})
                          </div>
                        </div>

                        <div style={{ display: 'flex', gap: '8px' }}>
                          <a
                            href={summaryData.whatsapp_url}
                            target="_blank"
                            rel="noreferrer"
                            className="btn btn-primary"
                            onClick={handleMarkSummarySent}
                            style={{
                              background: '#16a34a',
                              borderColor: '#15803d',
                              fontSize: '12px',
                              padding: '6px 14px',
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: '6px',
                            }}
                          >
                            <Icon name="whatsapp" size={15} />
                            <span>Dispatch via WhatsApp</span>
                          </a>

                          <button
                            type="button"
                            className="btn btn-secondary"
                            onClick={handleMarkSummarySent}
                            style={{ fontSize: '12px', padding: '6px 12px' }}
                          >
                            Mark Sent
                          </button>
                        </div>
                      </div>

                      <div>
                        <label style={{ display: 'block', fontSize: '12px', fontWeight: 700, color: '#334155', marginBottom: '4px' }}>
                          Message Body Preview:
                        </label>
                        <pre
                          style={{
                            background: '#0f172a',
                            color: '#f8fafc',
                            padding: '14px',
                            borderRadius: '8px',
                            fontSize: '12px',
                            whiteSpace: 'pre-wrap',
                            fontFamily: 'monospace',
                            lineHeight: 1.5,
                            maxHeight: '300px',
                            overflowY: 'auto',
                          }}
                        >
                          {summaryData.message_text}
                        </pre>
                      </div>
                    </>
                  )}
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  )
}
