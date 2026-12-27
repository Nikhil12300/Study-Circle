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
import { SyllabusReminderModal } from '../components/SyllabusReminderModal.jsx'

function EditChapterModal({ chapter, onClose, onUpdated }) {
  const [lecturesCompleted, setLecturesCompleted] = useState(chapter.lectures_completed)
  const [status, setStatus] = useState(chapter.status)
  const [targetDate, setTargetDate] = useState(chapter.target_completion_date || '')
  const [notes, setNotes] = useState(chapter.notes || '')

  const { busy, error, submit } = useSubmit(async () => {
    const updated = await api.patch(`/syllabus/chapters/${chapter.id}`, {
      lectures_completed: Number(lecturesCompleted),
      status,
      target_completion_date: targetDate || null,
      notes: notes.trim(),
    })
    onUpdated?.(updated)
    onClose()
  })

  return (
    <Modal title={`Update Chapter: ${chapter.chapter_title}`} onClose={onClose}>
      <form onSubmit={submit} className="form-grid">
        <ErrorNote error={error} />

        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px' }}>
          <Field label="Status">
            <select value={status} onChange={(e) => setStatus(e.target.value)} required>
              <option value="not_started">Not Started</option>
              <option value="in_progress">In Progress</option>
              <option value="completed">Completed</option>
              <option value="revision_done">Revision Done</option>
            </select>
          </Field>

          <Field label={`Lectures Completed (of ${chapter.total_lectures_planned})`}>
            <input
              type="number"
              min="0"
              max={chapter.total_lectures_planned}
              value={lecturesCompleted}
              onChange={(e) => setLecturesCompleted(e.target.value)}
              required
            />
          </Field>
        </div>

        <Field label="Target Completion Date">
          <input
            type="date"
            value={targetDate}
            onChange={(e) => setTargetDate(e.target.value)}
          />
        </Field>

        <Field label="Teaching Notes / NCERT Coverage">
          <textarea
            rows="3"
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="e.g. NCERT exercises finished; CBSE board exemplar discussed"
          />
        </Field>

        <div className="modal-actions" style={{ marginTop: '8px' }}>
          <Button variant="secondary" type="button" onClick={onClose}>
            Cancel
          </Button>
          <Button variant="primary" type="submit" busy={busy}>
            Save Progress
          </Button>
        </div>
      </form>
    </Modal>
  )
}

function AddChapterModal({ batchId, batches, onClose, onCreated }) {
  const [selectedBatchId, setSelectedBatchId] = useState(batchId || batches[0]?.batch_id || batches[0]?.id || '')
  const [subject, setSubject] = useState('')
  const [chapterNum, setChapterNum] = useState('1')
  const [chapterTitle, setChapterTitle] = useState('')
  const [plannedLectures, setPlannedLectures] = useState('6')
  const [targetDate, setTargetDate] = useState('')
  const [notes, setNotes] = useState('')

  const curBatch = batches.find((b) => (b.batch_id || b.id) === Number(selectedBatchId))

  const { busy, error, submit } = useSubmit(async () => {
    if (!chapterTitle.trim()) throw new Error('Please enter chapter title')
    const created = await api.post('/syllabus/chapters', {
      batch_id: Number(selectedBatchId),
      subject: subject || curBatch?.subject || 'Science',
      chapter_number: Number(chapterNum),
      chapter_title: chapterTitle.trim(),
      total_lectures_planned: Number(plannedLectures),
      lectures_completed: 0,
      status: 'not_started',
      target_completion_date: targetDate || null,
      notes: notes.trim(),
    })
    onCreated?.(created)
    onClose()
  })

  return (
    <Modal title="Add NCERT Syllabus Chapter" onClose={onClose}>
      <form onSubmit={submit} className="form-grid">
        <ErrorNote error={error} />

        <Field label="Target Batch">
          <select
            value={selectedBatchId}
            onChange={(e) => {
              setSelectedBatchId(e.target.value)
              const b = batches.find((x) => (x.batch_id || x.id) === Number(e.target.value))
              if (b) setSubject(b.subject)
            }}
            required
          >
            {batches.map((b) => {
              const id = b.batch_id || b.id
              const name = b.batch_name || b.name
              return (
                <option key={id} value={id}>
                  {name} (Class {b.class_level})
                </option>
              )
            })}
          </select>
        </Field>

        <div style={{ display: 'grid', gridTemplateColumns: '120px 1fr', gap: '12px' }}>
          <Field label="Chapter No.">
            <input
              type="number"
              min="1"
              value={chapterNum}
              onChange={(e) => setChapterNum(e.target.value)}
              required
            />
          </Field>
          <Field label="Chapter Title">
            <input
              type="text"
              placeholder="e.g. Chemical Reactions and Equations"
              value={chapterTitle}
              onChange={(e) => setChapterTitle(e.target.value)}
              required
            />
          </Field>
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px' }}>
          <Field label="Total Lectures Planned">
            <input
              type="number"
              min="1"
              value={plannedLectures}
              onChange={(e) => setPlannedLectures(e.target.value)}
              required
            />
          </Field>
          <Field label="Target Completion Date">
            <input
              type="date"
              value={targetDate}
              onChange={(e) => setTargetDate(e.target.value)}
            />
          </Field>
        </div>

        <Field label="Initial Topic Notes">
          <textarea
            rows="2"
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="Key concepts or NCERT sections to cover"
          />
        </Field>

        <div className="modal-actions" style={{ marginTop: '8px' }}>
          <Button variant="secondary" type="button" onClick={onClose}>
            Cancel
          </Button>
          <Button variant="primary" type="submit" busy={busy}>
            Add Chapter to Syllabus
          </Button>
        </div>
      </form>
    </Modal>
  )
}

function AddMilestoneModal({ branchId, onClose, onCreated }) {
  const [title, setTitle] = useState('')
  const [milestoneType, setMilestoneType] = useState('syllabus_deadline')
  const [targetDate, setTargetDate] = useState('')
  const [description, setDescription] = useState('')

  const { busy, error, submit } = useSubmit(async () => {
    if (!title.trim()) throw new Error('Please enter milestone title')
    if (!targetDate) throw new Error('Please select target date')

    const created = await api.post('/syllabus/milestones', {
      branch_id: branchId,
      title: title.trim(),
      milestone_type: milestoneType,
      target_date: targetDate,
      status: 'pending',
      description: description.trim(),
    })
    onCreated?.(created)
    onClose()
  })

  return (
    <Modal title="Schedule Academic Milestone" onClose={onClose}>
      <form onSubmit={submit} className="form-grid">
        <ErrorNote error={error} />

        <Field label="Milestone Title">
          <input
            type="text"
            placeholder="e.g. CBSE Mock Board 1 Exam"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            required
          />
        </Field>

        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px' }}>
          <Field label="Milestone Category">
            <select value={milestoneType} onChange={(e) => setMilestoneType(e.target.value)} required>
              <option value="syllabus_deadline">Syllabus Completion Deadline</option>
              <option value="term_exam">Mid-Term Examination</option>
              <option value="mock_board">CBSE Mock Board Exam</option>
              <option value="practical_submission">Practical / Lab Submission</option>
              <option value="crash_course">Crash Course & PyQs Revision</option>
            </select>
          </Field>

          <Field label="Target Deadline Date">
            <input
              type="date"
              value={targetDate}
              onChange={(e) => setTargetDate(e.target.value)}
              required
            />
          </Field>
        </div>

        <Field label="Description / Guidelines">
          <textarea
            rows="3"
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Criteria for students and teachers regarding this milestone"
          />
        </Field>

        <div className="modal-actions" style={{ marginTop: '8px' }}>
          <Button variant="secondary" type="button" onClick={onClose}>
            Cancel
          </Button>
          <Button variant="primary" type="submit" busy={busy}>
            Schedule Milestone
          </Button>
        </div>
      </form>
    </Modal>
  )
}

export default function Syllabus() {
  const { user, isAdmin, isSuper, scope, branches } = useAuth()
  const [activeTab, setActiveTab] = useState('syllabus') // 'syllabus' | 'milestones'
  const [selectedBatchId, setSelectedBatchId] = useState('all')
  const [statusFilter, setStatusFilter] = useState('all')
  const [editingChapter, setEditingChapter] = useState(null)
  const [showAddChapterModal, setShowAddChapterModal] = useState(false)
  const [showAddMilestoneModal, setShowAddMilestoneModal] = useState(false)
  const [showRemindersModal, setShowRemindersModal] = useState(false)
  const [reminderMilestoneId, setReminderMilestoneId] = useState(null)

  // API Calls
  const batchesReq = useAsync(
    () => api.get('/syllabus/batches', { branch_id: scope }),
    [scope]
  )

  const milestonesReq = useAsync(
    () => api.get('/syllabus/milestones', { branch_id: scope }),
    [scope]
  )

  const batches = batchesReq.data || []
  const milestones = milestonesReq.data || []

  // Metrics across batches
  const totalChaptersAcrossAll = batches.reduce((acc, b) => acc + b.total_chapters, 0)
  const totalCompletedAcrossAll = batches.reduce(
    (acc, b) => acc + b.completed_chapters + b.revision_done_chapters,
    0
  )
  const averageCompletion =
    totalChaptersAcrossAll > 0
      ? Math.round((totalCompletedAcrossAll / totalChaptersAcrossAll) * 100)
      : 0
  const batchesBehind = batches.filter((b) => b.pacing_status === 'Behind Schedule').length

  // Filtered Batches
  const displayedBatches = useMemo(() => {
    if (selectedBatchId === 'all') return batches
    return batches.filter((b) => b.batch_id === Number(selectedBatchId))
  }, [batches, selectedBatchId])

  const handleToggleMilestone = async (mId, curStatus) => {
    const nextStatus = curStatus === 'achieved' ? 'pending' : 'achieved'
    try {
      await api.patch(`/syllabus/milestones/${mId}`, { status: nextStatus })
      milestonesReq.reload()
    } catch (err) {
      alert(err.message || 'Failed to update milestone status')
    }
  }

  const currentBranchName = isSuper
    ? scope
      ? branches.find((b) => b.id === scope)?.name
      : 'All Surat Branches Network'
    : user.branch_name

  return (
    <>
      <PageHead
        title="CBSE Syllabus & Academic Milestones"
        sub={`${currentBranchName} • NCERT curriculum tracking, chapter completion pace, and countdown to CBSE Board Exams.`}
        actions={
          <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
            <button
              type="button"
              className="btn btn-secondary"
              onClick={() => {
                setReminderMilestoneId(null)
                setShowRemindersModal(true)
              }}
              style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', color: '#16a34a' }}
            >
              <Icon name="whatsapp" size={16} />
              <span>Milestone WhatsApp Alerts</span>
            </button>
            {isAdmin && activeTab === 'milestones' && (
              <Button variant="primary" onClick={() => setShowAddMilestoneModal(true)}>
                <Icon name="plus" size={16} />
                <span>Add Milestone</span>
              </Button>
            )}
            {(isAdmin || user.role === 'faculty') && activeTab === 'syllabus' && (
              <Button
                variant="primary"
                onClick={() => setShowAddChapterModal(true)}
                disabled={batches.length === 0}
              >
                <Icon name="plus" size={16} />
                <span>Add Syllabus Chapter</span>
              </Button>
            )}
          </div>
        }
      />

      {/* High-level KPIs */}
      <div className="kpi-grid">
        <StatCard
          label="Overall Curriculum Progress"
          value={`${averageCompletion}%`}
          icon="award"
          iconColor="blue"
          trend={`${totalCompletedAcrossAll} of ${totalChaptersAcrossAll} chapters`}
          trendTone="ok"
        />
        <StatCard
          label="Active Coaching Batches"
          value={batches.length}
          icon="book"
          iconColor="green"
          trend="Classes 9–12 CBSE"
          trendTone="ok"
        />
        <StatCard
          label="Pacing Health"
          value={batchesBehind === 0 ? 'All On Track' : `${batchesBehind} Behind`}
          icon="alert"
          iconColor={batchesBehind === 0 ? 'green' : 'rose'}
          trend={batchesBehind === 0 ? 'Targeting board schedule' : 'Needs pace acceleration'}
          trendTone={batchesBehind === 0 ? 'ok' : 'bad'}
        />
        <StatCard
          label="Academic Milestones"
          value={milestones.length}
          icon="calendar"
          iconColor="purple"
          trend={`${milestones.filter((m) => m.status === 'achieved').length} achieved`}
          trendTone="ok"
        />
      </div>

      {/* Main Tabs Navigation */}
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          flexWrap: 'wrap',
          gap: '12px',
          borderBottom: '1px solid var(--line)',
          paddingBottom: '8px',
        }}
      >
        <div style={{ display: 'flex', gap: '8px' }}>
          <button
            type="button"
            className={`btn btn-${activeTab === 'syllabus' ? 'primary' : 'secondary'}`}
            onClick={() => setActiveTab('syllabus')}
          >
            <Icon name="book" size={16} />
            <span>Batch Syllabus Tracker ({batches.length})</span>
          </button>
          <button
            type="button"
            className={`btn btn-${activeTab === 'milestones' ? 'primary' : 'secondary'}`}
            onClick={() => setActiveTab('milestones')}
          >
            <Icon name="award" size={16} />
            <span>Academic Milestones Timeline ({milestones.length})</span>
          </button>
        </div>

        {activeTab === 'syllabus' && (
          <div style={{ display: 'flex', gap: '10px', alignItems: 'center' }}>
            <span className="muted" style={{ fontSize: '0.82rem' }}>Filter Batch:</span>
            <select
              value={selectedBatchId}
              onChange={(e) => setSelectedBatchId(e.target.value)}
              style={{ fontSize: '0.85rem', padding: '6px 12px' }}
            >
              <option value="all">All Batches ({batches.length})</option>
              {batches.map((b) => (
                <option key={b.batch_id} value={b.batch_id}>
                  {b.batch_name} (Class {b.class_level})
                </option>
              ))}
            </select>
          </div>
        )}
      </div>

      <ErrorNote error={batchesReq.error || milestonesReq.error} />
      {batchesReq.loading && !batches.length && <Loading label="Loading syllabus tracker" />}

      {/* =========================================================================
          TAB 1: BATCH SYLLABUS TRACKER
          ========================================================================= */}
      {activeTab === 'syllabus' && (
        <div className="grid-gap">
          {displayedBatches.length === 0 ? (
            <Empty title="No batches found">
              No active CBSE coaching batches match your current scope.
            </Empty>
          ) : (
            displayedBatches.map((b) => (
              <div key={b.batch_id} className="panel syllabus-batch-panel">
                {/* Batch Header Bar */}
                <div className="syllabus-batch-header">
                  <div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                      <h3 style={{ margin: 0, fontSize: '1.15rem' }}>{b.batch_name}</h3>
                      <span className="badge badge-neutral">Class {b.class_level} CBSE</span>
                      <span
                        className={`badge ${
                          b.pacing_status === 'Behind Schedule'
                            ? 'badge-bad'
                            : b.pacing_status === 'Completed'
                            ? 'badge-ok'
                            : 'badge-ok'
                        }`}
                      >
                        {b.pacing_status}
                      </span>
                    </div>
                    <div className="muted" style={{ fontSize: '0.85rem', marginTop: '4px' }}>
                      Subject: <strong>{b.subject}</strong> • Faculty:{' '}
                      <strong>{b.faculty_name || 'Assigned Mentor'}</strong>
                    </div>
                  </div>

                  <div style={{ textAlign: 'right', minWidth: '160px' }}>
                    <div style={{ fontWeight: 750, fontSize: '1.25rem', color: 'var(--brand-blue)' }}>
                      {b.completion_percentage}%
                    </div>
                    <div className="muted" style={{ fontSize: '0.78rem' }}>
                      {b.completed_chapters + b.revision_done_chapters} of {b.total_chapters} Chapters
                    </div>
                  </div>
                </div>

                {/* Progress Bar */}
                <div style={{ marginTop: '10px' }}>
                  <ProgressBar
                    value={b.completion_percentage}
                    color={
                      b.pacing_status === 'Behind Schedule'
                        ? 'rose'
                        : b.completion_percentage >= 70
                        ? 'green'
                        : 'blue'
                    }
                  />
                </div>

                {/* Current Topic Callout */}
                {b.current_topic && (
                  <div
                    style={{
                      background: 'var(--surface-alt)',
                      padding: '8px 12px',
                      borderRadius: 'var(--radius)',
                      marginTop: '12px',
                      display: 'flex',
                      alignItems: 'center',
                      gap: '8px',
                      fontSize: '0.85rem',
                      borderLeft: '3px solid var(--brand-blue)',
                    }}
                  >
                    <Icon name="clock" size={16} style={{ color: 'var(--brand-blue)' }} />
                    <span>
                      <strong>Currently Teaching in Class:</strong> {b.current_topic}
                    </span>
                  </div>
                )}

                {/* Chapters List Table */}
                <div className="table-wrap" style={{ marginTop: '14px' }}>
                  <table className="table">
                    <thead>
                      <tr>
                        <th style={{ width: '60px' }}>Ch #</th>
                        <th>Chapter Title</th>
                        <th style={{ width: '130px' }}>Lectures</th>
                        <th style={{ width: '130px' }}>Status</th>
                        <th style={{ width: '130px' }}>Target Date</th>
                        <th>NCERT / Teaching Notes</th>
                        {(isAdmin || user.role === 'faculty') && (
                          <th style={{ textAlign: 'right', width: '90px' }}>Action</th>
                        )}
                      </tr>
                    </thead>
                    <tbody>
                      {b.chapters.map((ch) => {
                        const isDone = ch.status === 'completed' || ch.status === 'revision_done'
                        return (
                          <tr key={ch.id} className={ch.is_delayed ? 'delayed-chapter-row' : ''}>
                            <td style={{ fontWeight: 700, textAlign: 'center' }}>{ch.chapter_number}</td>
                            <td>
                              <div style={{ fontWeight: 650 }}>{ch.chapter_title}</div>
                              {ch.is_delayed && (
                                <span className="delayed-pill">
                                  ⚠️ Overdue (Target was {fmtDate(ch.target_completion_date)})
                                </span>
                              )}
                            </td>
                            <td>
                              <span style={{ fontWeight: 600 }}>
                                {ch.lectures_completed} / {ch.total_lectures_planned}
                              </span>
                              <div className="muted" style={{ fontSize: '0.72rem' }}>
                                {Math.round((ch.lectures_completed / ch.total_lectures_planned) * 100)}%
                              </div>
                            </td>
                            <td>
                              <span
                                className={`badge ${
                                  ch.status === 'revision_done'
                                    ? 'badge-ok'
                                    : ch.status === 'completed'
                                    ? 'badge-ok'
                                    : ch.status === 'in_progress'
                                    ? 'badge-warn'
                                    : 'badge-neutral'
                                }`}
                                style={{ fontSize: '0.74rem' }}
                              >
                                {ch.status.replace('_', ' ').toUpperCase()}
                              </span>
                            </td>
                            <td>
                              {ch.target_completion_date ? (
                                <span style={{ fontSize: '0.84rem' }}>{fmtDate(ch.target_completion_date)}</span>
                              ) : (
                                <span className="muted">—</span>
                              )}
                            </td>
                            <td style={{ fontSize: '0.82rem', color: 'var(--muted)' }}>
                              {ch.notes || '—'}
                            </td>
                            {(isAdmin || user.role === 'faculty') && (
                              <td style={{ textAlign: 'right' }}>
                                <button
                                  type="button"
                                  className="chip"
                                  onClick={() => setEditingChapter(ch)}
                                  style={{
                                    padding: '3px 8px',
                                    fontSize: '0.75rem',
                                    cursor: 'pointer',
                                    color: 'var(--brand-blue)',
                                    borderColor: 'var(--brand-blue-border)',
                                    background: 'var(--brand-blue-soft)',
                                  }}
                                >
                                  Update
                                </button>
                              </td>
                            )}
                          </tr>
                        )
                      })}
                    </tbody>
                  </table>
                </div>
              </div>
            ))
          )}
        </div>
      )}

      {/* =========================================================================
          TAB 2: INSTITUTIONAL ACADEMIC MILESTONES
          ========================================================================= */}
      {activeTab === 'milestones' && (
        <div className="grid-gap">
          <div className="panel" style={{ padding: '20px 24px' }}>
            <h3 style={{ margin: '0 0 4px', fontSize: '1.15rem' }}>CBSE Board Academic Milestones & Deadlines</h3>
            <p className="muted" style={{ margin: '0 0 16px', fontSize: '0.85rem' }}>
              Strategic institutional roadmap for the 2026–2027 academic session, term examinations, and mock board targets.
            </p>

            <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
              {milestones.map((ms) => {
                const isPast = ms.days_remaining < 0
                const isAchieved = ms.status === 'achieved'
                return (
                  <div
                    key={ms.id}
                    className={`milestone-timeline-item ${isAchieved ? 'milestone-achieved' : ''}`}
                  >
                    <div className="milestone-status-indicator">
                      {isAchieved ? (
                        <div className="milestone-dot dot-achieved">✓</div>
                      ) : (
                        <div className="milestone-dot dot-pending">○</div>
                      )}
                    </div>

                    <div className="milestone-content">
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: '8px' }}>
                        <div>
                          <div style={{ fontWeight: 700, fontSize: '0.98rem' }}>{ms.title}</div>
                          <div className="muted" style={{ fontSize: '0.82rem', marginTop: '2px' }}>
                            {ms.description}
                          </div>
                        </div>

                        <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                          <span
                            className={`badge ${
                              isAchieved
                                ? 'badge-ok'
                                : isPast
                                ? 'badge-bad'
                                : ms.days_remaining <= 15
                                ? 'badge-warn'
                                : 'badge-neutral'
                            }`}
                          >
                            {isAchieved
                              ? 'Achieved'
                              : isPast
                              ? `Passed (${Math.abs(ms.days_remaining)}d ago)`
                              : `In ${ms.days_remaining} Days`}
                          </span>

                          <span className="muted" style={{ fontSize: '0.82rem' }}>
                            {fmtDate(ms.target_date)}
                          </span>

                          <button
                            type="button"
                            className="chip"
                            onClick={() => {
                              setReminderMilestoneId(ms.id)
                              setShowRemindersModal(true)
                            }}
                            style={{
                              fontSize: '0.72rem',
                              padding: '3px 8px',
                              cursor: 'pointer',
                              color: '#16a34a',
                              borderColor: '#bbf7d0',
                              background: '#f0fdf4',
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: '4px',
                            }}
                          >
                            <Icon name="whatsapp" size={12} />
                            <span>WhatsApp Remind</span>
                          </button>

                          {isAdmin && (
                            <button
                              type="button"
                              className="chip"
                              onClick={() => handleToggleMilestone(ms.id, ms.status)}
                              style={{
                                fontSize: '0.72rem',
                                padding: '3px 8px',
                                cursor: 'pointer',
                              }}
                            >
                              {isAchieved ? 'Mark Pending' : 'Mark Achieved'}
                            </button>
                          )}
                        </div>
                      </div>
                    </div>
                  </div>
                )
              })}
            </div>
          </div>
        </div>
      )}

      {/* Modals */}
      {editingChapter && (
        <EditChapterModal
          chapter={editingChapter}
          onClose={() => setEditingChapter(null)}
          onUpdated={() => batchesReq.reload()}
        />
      )}

      {showAddChapterModal && (
        <AddChapterModal
          batchId={selectedBatchId !== 'all' ? selectedBatchId : null}
          batches={batches}
          onClose={() => setShowAddChapterModal(false)}
          onCreated={() => batchesReq.reload()}
        />
      )}

      {showAddMilestoneModal && (
        <AddMilestoneModal
          branchId={scope || user.branch_id || branches[0]?.id}
          onClose={() => setShowAddMilestoneModal(false)}
          onCreated={() => milestonesReq.reload()}
        />
      )}

      {showRemindersModal && (
        <SyllabusReminderModal
          milestoneId={reminderMilestoneId}
          branchId={scope || user.branch_id || branches[0]?.id}
          onClose={() => {
            setShowRemindersModal(false)
            setReminderMilestoneId(null)
          }}
        />
      )}
    </>
  )
}
