import { useMemo, useState } from 'react'
import { api } from '../api.js'
import { useAuth } from '../auth.jsx'
import {
  Avatar,
  Badge,
  Button,
  Empty,
  ErrorNote,
  Field,
  Icon,
  Loading,
  Modal,
  PageHead,
  ProgressBar,
  StatCard,
  fmtDate,
  useAsync,
  useSubmit,
} from '../ui.jsx'
import { MissingHomeworkModal } from '../components/MissingHomeworkModal.jsx'
import { CheckAssignmentModal } from '../components/CheckAssignmentModal.jsx'

function CreateAssignmentModal({ batches, chapters, onClose, onCreated }) {
  const [batchId, setBatchId] = useState(batches[0]?.id || '')
  const [chapterId, setChapterId] = useState('')
  const [title, setTitle] = useState('')
  const [assignmentType, setAssignmentType] = useState('dpp')
  const [dueDate, setDueDate] = useState('')
  const [maxMarks, setMaxMarks] = useState('20')
  const [instructions, setInstructions] = useState('')

  const curBatch = batches.find((b) => b.id === Number(batchId))

  const filteredChapters = useMemo(() => {
    if (!batchId) return []
    return chapters.filter((c) => c.batch_id === Number(batchId))
  }, [chapters, batchId])

  const { busy, error, submit } = useSubmit(async () => {
    if (!title.trim()) throw new Error('Please enter assignment title')
    if (!dueDate) throw new Error('Please select due date')

    const payload = {
      batch_id: Number(batchId),
      chapter_id: chapterId ? Number(chapterId) : null,
      title: title.trim(),
      assignment_type: assignmentType,
      subject: curBatch?.subject || 'Science',
      due_date: dueDate,
      max_marks: Number(maxMarks),
      instructions: instructions.trim(),
    }

    const created = await api.post('/assignments', payload)
    onCreated?.(created)
    onClose()
  })

  return (
    <Modal title="Assign NCERT Homework / DPP Sheet" onClose={onClose}>
      <form onSubmit={submit} className="form-grid">
        <ErrorNote error={error} />

        <Field label="Target Batch">
          <select
            value={batchId}
            onChange={(e) => {
              setBatchId(e.target.value)
              setChapterId('')
            }}
            required
          >
            {batches.map((b) => (
              <option key={b.id} value={b.id}>
                {b.name} (Class {b.class_level} • {b.subject})
              </option>
            ))}
          </select>
        </Field>

        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px' }}>
          <Field label="Assignment Category">
            <select value={assignmentType} onChange={(e) => setAssignmentType(e.target.value)} required>
              <option value="dpp">DPP (Daily Practice Problems)</option>
              <option value="ncert_exercise">NCERT Textbook Exercise</option>
              <option value="pyq_sheet">CBSE Board PYQ Sheet</option>
              <option value="revision_worksheet">Revision Worksheet</option>
            </select>
          </Field>

          <Field label="Linked Syllabus Chapter (Optional)">
            <select value={chapterId} onChange={(e) => setChapterId(e.target.value)}>
              <option value="">No specific chapter link</option>
              {filteredChapters.map((ch) => (
                <option key={ch.id} value={ch.id}>
                  Ch {ch.chapter_number}: {ch.chapter_title}
                </option>
              ))}
            </select>
          </Field>
        </div>

        <Field label="Assignment Title">
          <input
            type="text"
            placeholder="e.g. DPP-03: Laws of Motion Numerical Set"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            required
          />
        </Field>

        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px' }}>
          <Field label="Due Submission Date">
            <input
              type="date"
              value={dueDate}
              onChange={(e) => setDueDate(e.target.value)}
              required
            />
          </Field>

          <Field label="Maximum Marks">
            <input
              type="number"
              min="5"
              max="100"
              value={maxMarks}
              onChange={(e) => setMaxMarks(e.target.value)}
              required
            />
          </Field>
        </div>

        <Field label="Teacher Instructions & Problem Set Guidelines">
          <textarea
            rows="3"
            value={instructions}
            onChange={(e) => setInstructions(e.target.value)}
            placeholder="e.g. Solve Q1 to Q15 in homework notebook; write final answers with units."
          />
        </Field>

        <div className="modal-actions" style={{ marginTop: '8px' }}>
          <Button variant="secondary" type="button" onClick={onClose}>
            Cancel
          </Button>
          <Button variant="primary" type="submit" busy={busy}>
            Assign Homework to Batch
          </Button>
        </div>
      </form>
    </Modal>
  )
}

export default function Assignments() {
  const { user, isAdmin, isSuper, scope, branches } = useAuth()
  const [selectedBatchId, setSelectedBatchId] = useState('all')
  const [selectedType, setSelectedType] = useState('all')
  const [search, setSearch] = useState('')
  const [showCreateModal, setShowCreateModal] = useState(false)
  const [checkingAssignment, setCheckingAssignment] = useState(null)
  const [alertAssignment, setAlertAssignment] = useState(null)
  const [deleteId, setDeleteId] = useState(null)

  // API Requests
  const assignmentsReq = useAsync(
    () => api.get('/assignments', { branch_id: scope }),
    [scope]
  )

  const batchesReq = useAsync(
    () => api.get('/batches', { branch_id: scope }),
    [scope]
  )

  const syllabusReq = useAsync(
    () => api.get('/syllabus/batches', { branch_id: scope }),
    [scope]
  )

  const assignments = assignmentsReq.data || []
  const batches = batchesReq.data || []
  const syllabusBatches = syllabusReq.data || []

  // Extract all chapters for chapter dropdown
  const allChapters = useMemo(() => {
    return syllabusBatches.flatMap((sb) => sb.chapters || [])
  }, [syllabusBatches])

  // KPIs
  const totalAssignments = assignments.length
  const totalSubmissions = assignments.reduce((acc, a) => acc + a.total_students, 0)
  const totalChecked = assignments.reduce((acc, a) => acc + a.checked_count, 0)
  const totalPending = assignments.reduce((acc, a) => acc + a.pending_count, 0)
  const overallCheckedPct =
    totalSubmissions > 0 ? Math.round((totalChecked / totalSubmissions) * 100) : 0
  const overdueAssignments = assignments.filter((a) => a.is_past_due).length

  // Filtered List
  const filteredAssignments = useMemo(() => {
    return assignments.filter((a) => {
      if (selectedBatchId !== 'all' && a.batch_id !== Number(selectedBatchId)) return false
      if (selectedType !== 'all' && a.assignment_type !== selectedType) return false
      if (search.trim()) {
        const q = search.toLowerCase()
        const matchTitle = a.title.toLowerCase().includes(q)
        const matchSubject = a.subject.toLowerCase().includes(q)
        const matchBatch = a.batch_name.toLowerCase().includes(q)
        if (!matchTitle && !matchSubject && !matchBatch) return false
      }
      return true
    })
  }, [assignments, selectedBatchId, selectedType, search])

  const handleDelete = async (aId) => {
    if (!window.confirm('Are you sure you want to delete this assignment and all submissions?')) return
    setDeleteId(aId)
    try {
      await api.del(`/assignments/${aId}`)
      assignmentsReq.reload()
    } catch (err) {
      alert(err.message || 'Failed to delete assignment')
    } finally {
      setDeleteId(null)
    }
  }

  const handleOpenCheckModal = async (asgn) => {
    try {
      const detail = await api.get(`/assignments/${asgn.id}`)
      setCheckingAssignment(detail)
    } catch (err) {
      alert(err.message || 'Failed to load assignment submissions')
    }
  }

  const currentBranchName = isSuper
    ? scope
      ? branches.find((b) => b.id === scope)?.name
      : 'All Surat Campuses'
    : user.branch_name

  return (
    <>
      <PageHead
        title="NCERT Homework & Daily Practice Problems (DPP)"
        sub={`${currentBranchName} • Distribute practice sheets, track student notebook submissions, and monitor homework compliance.`}
        actions={
          <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
            {(isAdmin || user.role === 'faculty') && (
              <Button
                variant="primary"
                onClick={() => setShowCreateModal(true)}
                disabled={batches.length === 0}
              >
                <Icon name="plus" size={16} />
                <span>Assign New Homework</span>
              </Button>
            )}
          </div>
        }
      />

      {/* High-level KPIs */}
      <div className="kpi-grid">
        <StatCard
          label="Active Homework & DPPs"
          value={totalAssignments}
          icon="book"
          iconColor="blue"
          trend={`${totalSubmissions} student submissions`}
          trendTone="ok"
        />
        <StatCard
          label="Checked & Graded Rate"
          value={`${overallCheckedPct}%`}
          icon="checkCircle"
          iconColor="green"
          trend={`${totalChecked} notebooks checked`}
          trendTone="ok"
        />
        <StatCard
          label="Pending / Overdue Work"
          value={totalPending}
          icon="alert"
          iconColor={totalPending > 0 ? 'rose' : 'green'}
          trend={overdueAssignments > 0 ? `${overdueAssignments} past due dates` : 'All on time'}
          trendTone={overdueAssignments > 0 ? 'bad' : 'ok'}
        />
      </div>

      {/* Filter and Search Bar */}
      <div
        className="panel"
        style={{
          display: 'flex',
          flexWrap: 'wrap',
          gap: '12px',
          alignItems: 'center',
          justifyContent: 'space-between',
          padding: '14px 18px',
        }}
      >
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '10px', alignItems: 'center', flex: 1 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
            <Icon name="filter" size={16} className="muted" />
            <span style={{ fontSize: '0.85rem', fontWeight: 600 }}>Filter:</span>
          </div>

          <select
            value={selectedBatchId}
            onChange={(e) => setSelectedBatchId(e.target.value)}
            style={{ fontSize: '0.85rem', padding: '6px 10px' }}
          >
            <option value="all">All Batches ({batches.length})</option>
            {batches.map((b) => (
              <option key={b.id} value={b.id}>
                {b.name} (Cl. {b.class_level})
              </option>
            ))}
          </select>

          <select
            value={selectedType}
            onChange={(e) => setSelectedType(e.target.value)}
            style={{ fontSize: '0.85rem', padding: '6px 10px' }}
          >
            <option value="all">All Assignment Types</option>
            <option value="dpp">DPP (Daily Practice Problems)</option>
            <option value="ncert_exercise">NCERT Exercises</option>
            <option value="pyq_sheet">CBSE Board PYQ Sheets</option>
            <option value="revision_worksheet">Revision Worksheets</option>
          </select>

          <input
            type="text"
            placeholder="Search by title or subject…"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            style={{ fontSize: '0.84rem', padding: '6px 12px', minWidth: '180px' }}
          />
        </div>
      </div>

      <ErrorNote error={assignmentsReq.error} onRetry={assignmentsReq.reload} />
      {assignmentsReq.loading && !assignments.length && (
        <Loading label="Loading homework assignments and practice sheets" />
      )}

      {/* Assignments List */}
      {!assignmentsReq.loading && filteredAssignments.length === 0 ? (
        <Empty title="No assignments found">
          {isAdmin || user.role === 'faculty'
            ? 'Click "+ Assign New Homework" above to create and distribute practice problem sheets.'
            : 'No assignments match the selected filter criteria.'}
        </Empty>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
          {filteredAssignments.map((asgn) => {
            const hasOverduePending = asgn.is_past_due && asgn.pending_count > 0
            return (
              <div
                key={asgn.id}
                className="panel"
                style={{
                  padding: '18px 22px',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '12px',
                  borderLeft: hasOverduePending ? '4px solid #ef4444' : '1px solid var(--line)',
                }}
              >
                {/* Top Row: Title, Badges, Dates */}
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: '10px' }}>
                  <div style={{ flex: 1, minWidth: '260px' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                      <span
                        className="badge badge-neutral"
                        style={{
                          fontSize: '0.72rem',
                          textTransform: 'uppercase',
                          fontWeight: 700,
                          background:
                            asgn.assignment_type === 'dpp'
                              ? '#e0f2fe'
                              : asgn.assignment_type === 'ncert_exercise'
                              ? '#dcfce7'
                              : '#fef3c7',
                          color:
                            asgn.assignment_type === 'dpp'
                              ? '#0369a1'
                              : asgn.assignment_type === 'ncert_exercise'
                              ? '#15803d'
                              : '#b45309',
                        }}
                      >
                        {asgn.assignment_type.replace('_', ' ')}
                      </span>

                      <h3 style={{ margin: 0, fontSize: '1.08rem' }}>{asgn.title}</h3>

                      <span className="badge badge-neutral">Class {asgn.class_level}</span>

                      {hasOverduePending && (
                        <span className="badge badge-bad" style={{ fontSize: '0.72rem' }}>
                          ⚠️ Overdue ({asgn.pending_count} Missing)
                        </span>
                      )}
                    </div>

                    <div className="muted" style={{ fontSize: '0.82rem', marginTop: '4px' }}>
                      Batch: <strong>{asgn.batch_name}</strong> • Subject: <strong>{asgn.subject}</strong>
                      {asgn.chapter_title && (
                        <span>
                          {' '}• Chapter: <strong>{asgn.chapter_title}</strong>
                        </span>
                      )}
                    </div>

                    {asgn.instructions && (
                      <div
                        style={{
                          marginTop: '6px',
                          fontSize: '0.8rem',
                          color: 'var(--muted)',
                          fontStyle: 'italic',
                        }}
                      >
                        "{asgn.instructions}"
                      </div>
                    )}
                  </div>

                  {/* Right side: Dates & Marks */}
                  <div style={{ textAlign: 'right', minWidth: '150px' }}>
                    <div style={{ fontSize: '0.84rem' }}>
                      Due: <strong>{fmtDate(asgn.due_date)}</strong>
                    </div>
                    <div className="muted" style={{ fontSize: '0.76rem', marginTop: '2px' }}>
                      Assigned: {fmtDate(asgn.assigned_date)} • Max Marks: {asgn.max_marks}
                    </div>
                  </div>
                </div>

                {/* Progress bar of submissions */}
                <div style={{ marginTop: '2px' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '5px', fontSize: '0.82rem' }}>
                    <span style={{ fontWeight: 650 }}>
                      Submissions: {asgn.checked_count + asgn.submitted_count} of {asgn.total_students} ({asgn.completion_rate}%)
                    </span>
                    <span className="muted" style={{ fontSize: '0.78rem' }}>
                      {asgn.checked_count} Checked • {asgn.submitted_count} Submitted • {asgn.pending_count} Pending
                    </span>
                  </div>
                  <ProgressBar
                    value={asgn.completion_rate}
                    color={hasOverduePending ? 'rose' : asgn.completion_rate >= 80 ? 'green' : 'blue'}
                  />
                </div>

                {/* Actions Footer */}
                <div
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    paddingTop: '8px',
                    borderTop: '1px solid var(--line)',
                    flexWrap: 'wrap',
                    gap: '8px',
                  }}
                >
                  <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
                    {(isAdmin || user.role === 'faculty') && (
                      <button
                        type="button"
                        className="btn btn-secondary"
                        onClick={() => handleOpenCheckModal(asgn)}
                        style={{ fontSize: '0.82rem', padding: '5px 12px' }}
                      >
                        <Icon name="check" size={14} />
                        <span>Review & Grade Submissions</span>
                      </button>
                    )}

                    {(isAdmin || user.role === 'faculty') && asgn.pending_count > 0 && (
                      <button
                        type="button"
                        className="btn btn-secondary"
                        onClick={() => setAlertAssignment(asgn)}
                        style={{
                          fontSize: '0.82rem',
                          padding: '5px 12px',
                          color: '#16a34a',
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: '6px',
                        }}
                      >
                        <Icon name="whatsapp" size={15} />
                        <span>Missing Alerts ({asgn.pending_count})</span>
                      </button>
                    )}
                  </div>

                  {(isAdmin || user.role === 'faculty') && (
                    <button
                      type="button"
                      className="link"
                      onClick={() => handleDelete(asgn.id)}
                      disabled={deleteId === asgn.id}
                      style={{ color: '#ef4444', fontSize: '0.78rem' }}
                    >
                      {deleteId === asgn.id ? 'Deleting…' : 'Delete'}
                    </button>
                  )}
                </div>
              </div>
            )
          })}
        </div>
      )}

      {/* Modals */}
      {showCreateModal && (
        <CreateAssignmentModal
          batches={batches}
          chapters={allChapters}
          onClose={() => setShowCreateModal(false)}
          onCreated={() => assignmentsReq.reload()}
        />
      )}

      {checkingAssignment && (
        <CheckAssignmentModal
          assignment={checkingAssignment}
          onClose={() => setCheckingAssignment(null)}
          onSaved={() => assignmentsReq.reload()}
        />
      )}

      {alertAssignment && (
        <MissingHomeworkModal
          assignmentId={alertAssignment.id}
          assignmentTitle={alertAssignment.title}
          onClose={() => setAlertAssignment(null)}
        />
      )}
    </>
  )
}
