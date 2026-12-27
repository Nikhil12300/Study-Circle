import { useState, useMemo } from 'react'
import { api } from '../api.js'
import { fmtDate, Icon, Loading, useAsync } from '../ui.jsx'

const CATEGORY_ICONS = {
  academic: 'book',
  homework: 'edit',
  test_prep: 'award',
  attendance: 'clock',
  behavioral: 'user',
  wellness: 'checkCircle',
}

const CATEGORY_LABELS = {
  academic: 'Academic Strategy',
  homework: 'NCERT / DPP Work',
  test_prep: 'Test Preparation',
  attendance: 'Roll Call Compliance',
  behavioral: 'Classroom Habits',
  wellness: 'Routine & Sleep',
}

export default function PTMActionItemsTracker({
  studentId = null,
  isStudentPortal = false,
  onOpenSlot = null,
}) {
  const [statusFilter, setStatusFilter] = useState('all') // 'all', 'pending', 'completed', 'overdue'
  const [assigneeFilter, setAssigneeFilter] = useState('all') // 'all', 'student', 'parent', 'faculty'
  const [priorityFilter, setPriorityFilter] = useState('all') // 'all', 'high', 'medium', 'low'
  const [searchQuery, setSearchQuery] = useState('')
  const [completingItemId, setCompletingItemId] = useState(null)
  const [completionRemark, setCompletionRemark] = useState('')
  const [submittingRemark, setSubmittingRemark] = useState(false)

  // Fetch items
  const { data: items, loading, error, reload } = useAsync(async () => {
    if (isStudentPortal) {
      return (await api.get('/ptm/my-action-items')) || []
    }
    const params = {}
    if (studentId) params.student_id = studentId
    return (await api.get('/ptm/action-items', params)) || []
  }, [studentId, isStudentPortal])

  // Filter items
  const filteredItems = useMemo(() => {
    return (items || []).filter((item) => {
      if (statusFilter === 'pending' && item.status !== 'pending' && item.status !== 'in_progress') return false
      if (statusFilter === 'completed' && item.status !== 'completed') return false
      if (statusFilter === 'overdue' && (!item.is_overdue || item.status === 'completed')) return false

      if (assigneeFilter !== 'all' && item.assigned_to !== assigneeFilter) return false
      if (priorityFilter !== 'all' && item.priority !== priorityFilter) return false

      if (searchQuery) {
        const q = searchQuery.toLowerCase()
        const matchTitle = item.title.toLowerCase().includes(q)
        const matchStudent = item.student_name.toLowerCase().includes(q)
        const matchAdm = item.admission_no.toLowerCase().includes(q)
        const matchDesc = item.description?.toLowerCase().includes(q)
        if (!matchTitle && !matchStudent && !matchAdm && !matchDesc) return false
      }

      return true
    })
  }, [items, statusFilter, assigneeFilter, priorityFilter, searchQuery])

  // KPI Calculations
  const totalCount = items?.length || 0
  const pendingCount = items?.filter((it) => it.status === 'pending' || it.status === 'in_progress').length || 0
  const completedCount = items?.filter((it) => it.status === 'completed').length || 0
  const overdueCount = items?.filter((it) => it.is_overdue && it.status !== 'completed').length || 0

  const handleToggleStatus = async (item) => {
    if (item.status !== 'completed') {
      // Opening completion remarks prompt
      setCompletingItemId(item.id)
      setCompletionRemark('')
    } else {
      // Revert to pending
      try {
        await api.patch(`/ptm/action-items/${item.id}`, {
          status: 'pending',
          completion_remarks: null,
        })
        await reload()
      } catch (err) {
        alert(err?.message || 'Failed to update action item')
      }
    }
  }

  const handleConfirmCompletion = async (e) => {
    e.preventDefault()
    if (!completingItemId) return
    setSubmittingRemark(true)
    try {
      await api.patch(`/ptm/action-items/${completingItemId}`, {
        status: 'completed',
        completion_remarks: completionRemark.trim() || 'Verified completed',
      })
      setCompletingItemId(null)
      await reload()
    } catch (err) {
      alert(err?.message || 'Failed to complete action item')
    } finally {
      setSubmittingRemark(false)
    }
  }

  const handleDeleteItem = async (itemId) => {
    if (!confirm('Are you sure you want to delete this action item?')) return
    try {
      await api.delete(`/ptm/action-items/${itemId}`)
      await reload()
    } catch (err) {
      alert(err?.message || 'Failed to delete action item')
    }
  }

  return (
    <div style={{ display: 'grid', gap: '16px' }}>
      {/* KPI Cards */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(140px, 1fr))', gap: '12px' }}>
        <div style={{ background: 'var(--panel)', border: '1px solid var(--border)', borderRadius: 'var(--radius)', padding: '12px 16px' }}>
          <div className="muted" style={{ fontSize: '12px', fontWeight: 600 }}>Total Action Items</div>
          <div style={{ fontSize: '22px', fontWeight: 800, marginTop: '2px', color: '#1e293b' }}>{totalCount}</div>
        </div>
        <div style={{ background: 'var(--panel)', border: '1px solid var(--border)', borderRadius: 'var(--radius)', padding: '12px 16px' }}>
          <div className="muted" style={{ fontSize: '12px', fontWeight: 600 }}>In Progress / Pending</div>
          <div style={{ fontSize: '22px', fontWeight: 800, marginTop: '2px', color: '#2563eb' }}>{pendingCount}</div>
        </div>
        <div style={{ background: 'var(--panel)', border: '1px solid var(--border)', borderRadius: 'var(--radius)', padding: '12px 16px' }}>
          <div className="muted" style={{ fontSize: '12px', fontWeight: 600 }}>Completed</div>
          <div style={{ fontSize: '22px', fontWeight: 800, marginTop: '2px', color: '#16a34a' }}>{completedCount}</div>
        </div>
        <div style={{ background: 'var(--panel)', border: '1px solid var(--border)', borderRadius: 'var(--radius)', padding: '12px 16px' }}>
          <div className="muted" style={{ fontSize: '12px', fontWeight: 600 }}>Overdue Targets</div>
          <div style={{ fontSize: '22px', fontWeight: 800, marginTop: '2px', color: overdueCount > 0 ? '#dc2626' : '#64748b' }}>
            {overdueCount}
          </div>
        </div>
      </div>

      {/* Filter and Search Bar */}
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
            className={`btn ${statusFilter === 'all' ? 'btn-primary' : 'btn-secondary'}`}
            style={{ fontSize: '12px', padding: '5px 10px' }}
            onClick={() => setStatusFilter('all')}
          >
            All ({totalCount})
          </button>
          <button
            type="button"
            className={`btn ${statusFilter === 'pending' ? 'btn-primary' : 'btn-secondary'}`}
            style={{ fontSize: '12px', padding: '5px 10px' }}
            onClick={() => setStatusFilter('pending')}
          >
            Active Pending ({pendingCount})
          </button>
          <button
            type="button"
            className={`btn ${statusFilter === 'completed' ? 'btn-primary' : 'btn-secondary'}`}
            style={{ fontSize: '12px', padding: '5px 10px' }}
            onClick={() => setStatusFilter('completed')}
          >
            Completed ({completedCount})
          </button>
          {overdueCount > 0 && (
            <button
              type="button"
              className={`btn ${statusFilter === 'overdue' ? 'btn-primary' : 'btn-secondary'}`}
              style={{ fontSize: '12px', padding: '5px 10px', color: statusFilter === 'overdue' ? '#ffffff' : '#dc2626' }}
              onClick={() => setStatusFilter('overdue')}
            >
              ⚠️ Overdue ({overdueCount})
            </button>
          )}
        </div>

        <div style={{ display: 'flex', gap: '8px', alignItems: 'center', flexWrap: 'wrap' }}>
          <select
            value={assigneeFilter}
            onChange={(e) => setAssigneeFilter(e.target.value)}
            style={{ fontSize: '12px', padding: '5px 8px', borderRadius: '6px' }}
          >
            <option value="all">All Assignees</option>
            <option value="student">🎓 Student Tasks</option>
            <option value="parent">👨‍👩‍👧 Parent Commitments</option>
            <option value="faculty">👨‍🏫 Faculty Follow-ups</option>
          </select>

          <select
            value={priorityFilter}
            onChange={(e) => setPriorityFilter(e.target.value)}
            style={{ fontSize: '12px', padding: '5px 8px', borderRadius: '6px' }}
          >
            <option value="all">All Priorities</option>
            <option value="high">🔴 High Priority</option>
            <option value="medium">🟡 Medium Priority</option>
            <option value="low">🟢 Low Priority</option>
          </select>

          {!isStudentPortal && (
            <input
              type="text"
              placeholder="Search student, adm no, or task..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              style={{ fontSize: '12px', padding: '5px 10px', width: '210px', borderRadius: '6px' }}
            />
          )}
        </div>
      </div>

      {loading && <Loading label="Loading PTM Action Items..." />}
      {error && <div className="banner banner-error">{error?.message || 'Failed to load action items'}</div>}

      {/* Action Items List */}
      {!loading && filteredItems.length === 0 ? (
        <div style={{ background: 'var(--panel)', padding: '36px', textAlign: 'center', borderRadius: 'var(--radius)', border: '1px solid var(--border)' }}>
          <Icon name="checkCircle" size={32} style={{ color: '#10b981', margin: '0 auto 8px' }} />
          <h4 style={{ margin: '0 0 4px', fontSize: '15px' }}>No Action Items Found</h4>
          <p className="muted" style={{ margin: 0, fontSize: '13px' }}>
            {statusFilter === 'pending'
              ? 'All consultation action targets are completed and verified!'
              : 'Action items assigned during PTM meetings will appear here.'}
          </p>
        </div>
      ) : (
        <div style={{ display: 'grid', gap: '10px' }}>
          {filteredItems.map((item) => {
            const isDone = item.status === 'completed'
            const isOverdue = item.is_overdue

            return (
              <div
                key={item.id}
                style={{
                  background: isDone ? 'rgba(16, 185, 129, 0.04)' : isOverdue ? 'rgba(239, 68, 68, 0.03)' : 'var(--panel)',
                  border: `1.5px solid ${isDone ? 'rgba(16, 185, 129, 0.35)' : isOverdue ? 'rgba(239, 68, 68, 0.35)' : 'var(--border)'}`,
                  borderRadius: 'var(--radius)',
                  padding: '14px 18px',
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  flexWrap: 'wrap',
                  gap: '12px',
                }}
              >
                <div style={{ display: 'flex', alignItems: 'flex-start', gap: '12px', flex: 1, minWidth: '280px' }}>
                  <input
                    type="checkbox"
                    checked={isDone}
                    onChange={() => handleToggleStatus(item)}
                    style={{ width: '19px', height: '19px', cursor: 'pointer', marginTop: '3px' }}
                    title={isDone ? 'Click to mark pending' : 'Click to mark completed'}
                  />

                  <div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                      <span
                        style={{
                          fontSize: '14px',
                          fontWeight: 700,
                          color: isDone ? '#166534' : 'var(--text)',
                          textDecoration: isDone ? 'line-through' : 'none',
                        }}
                      >
                        {item.title}
                      </span>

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

                      <span
                        className="badge badge-neutral"
                        style={{ fontSize: '11px', textTransform: 'capitalize' }}
                      >
                        👤 {item.assigned_to}
                      </span>

                      <span className="badge badge-neutral" style={{ fontSize: '11px' }}>
                        {CATEGORY_LABELS[item.category] || item.category}
                      </span>
                    </div>

                    {item.description && (
                      <p style={{ margin: '4px 0 0', fontSize: '12.5px', color: '#475569' }}>
                        {item.description}
                      </p>
                    )}

                    <div style={{ display: 'flex', gap: '12px', alignItems: 'center', marginTop: '6px', fontSize: '11.5px', color: '#64748b', flexWrap: 'wrap' }}>
                      {!isStudentPortal && (
                        <span>
                          Student: <strong>{item.student_name}</strong> ({item.admission_no})
                        </span>
                      )}
                      <span>Faculty: <strong>{item.faculty_name}</strong></span>
                      {item.due_date && (
                        <span>
                          Target: <strong>{fmtDate(item.due_date)}</strong>
                        </span>
                      )}
                      {isOverdue && !isDone && (
                        <span style={{ color: '#ef4444', fontWeight: 750 }}>⚠️ Overdue Target</span>
                      )}
                      {isDone && item.completion_remarks && (
                        <span style={{ color: '#15803d', fontStyle: 'italic' }}>
                          ✓ “{item.completion_remarks}”
                        </span>
                      )}
                    </div>
                  </div>
                </div>

                <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                  {onOpenSlot && item.slot_id && (
                    <button
                      type="button"
                      className="btn btn-secondary"
                      onClick={() => onOpenSlot(item.slot_id)}
                      style={{ fontSize: '11.5px', padding: '4px 10px' }}
                    >
                      View PTM Sheet
                    </button>
                  )}

                  {!isStudentPortal && (
                    <button
                      type="button"
                      onClick={() => handleDeleteItem(item.id)}
                      style={{ background: 'none', border: 'none', color: '#94a3b8', cursor: 'pointer', fontSize: '16px' }}
                      title="Delete action item"
                    >
                      &times;
                    </button>
                  )}
                </div>
              </div>
            )
          })}
        </div>
      )}

      {/* Modal for adding completion remark */}
      {completingItemId && (
        <div className="modal-backdrop" onClick={() => setCompletingItemId(null)}>
          <div
            className="modal-card"
            style={{ maxWidth: '440px', width: '90%' }}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="modal-header">
              <h3 style={{ margin: 0, fontSize: '16px' }}>Mark Action Item Completed</h3>
              <button className="icon-btn" onClick={() => setCompletingItemId(null)}>&times;</button>
            </div>

            <form onSubmit={handleConfirmCompletion} style={{ padding: '16px 20px 20px' }}>
              <p style={{ margin: '0 0 12px', fontSize: '13px', color: '#475569' }}>
                Add verification notes or student progress remarks:
              </p>
              <textarea
                rows={3}
                placeholder="e.g. Solved all 20 questions in physics homework notebook and verified by faculty."
                value={completionRemark}
                onChange={(e) => setCompletionRemark(e.target.value)}
                style={{ width: '100%', fontSize: '13px', padding: '8px', borderRadius: '6px', marginBottom: '14px' }}
              />

              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px' }}>
                <button
                  type="button"
                  className="btn btn-secondary"
                  onClick={() => setCompletingItemId(null)}
                  disabled={submittingRemark}
                >
                  Cancel
                </button>
                <button type="submit" className="btn btn-primary" disabled={submittingRemark}>
                  {submittingRemark ? 'Saving...' : '✓ Confirm Completed'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  )
}
