import { useMemo, useState } from 'react'
import { api } from '../api.js'
import { useAuth } from '../auth.jsx'
import {
  Avatar,
  Badge,
  Button,
  Empty,
  ErrorNote,
  Icon,
  Loading,
  PageHead,
  ProgressBar,
  StatCard,
  fmtDate,
  useAsync,
} from '../ui.jsx'
import { CreateOMRModal } from '../components/CreateOMRModal.jsx'
import { OMRScannerModal } from '../components/OMRScannerModal.jsx'
import { OMRDetailModal } from '../components/OMRDetailModal.jsx'
import { PrintableOMRModal } from '../components/PrintableOMRModal.jsx'

export default function OMR() {
  const { user, isAdmin, isSuper, scope, branches } = useAuth()
  const [selectedBatchId, setSelectedBatchId] = useState('all')
  const [qCountFilter, setQCountFilter] = useState('all')
  const [search, setSearch] = useState('')

  // Modals state
  const [showCreateModal, setShowCreateModal] = useState(false)
  const [inspectingSheet, setInspectingSheet] = useState(null)
  const [scanningSheet, setScanningSheet] = useState(null)
  const [printingSheet, setPrintingSheet] = useState(null)

  // API Requests
  const sheetsReq = useAsync(
    () => api.get('/omr', { branch_id: scope }),
    [scope]
  )

  const batchesReq = useAsync(
    () => api.get('/batches', { branch_id: scope }),
    [scope]
  )

  const examsReq = useAsync(
    () => api.get('/exams', { branch_id: scope }),
    [scope]
  )

  const sheets = sheetsReq.data || []
  const batches = batchesReq.data || []
  const exams = examsReq.data || []

  // Active batch students for scanner
  const activeBatchStudentsReq = useAsync(
    () =>
      scanningSheet?.batch_id
        ? api.get(`/batches/${scanningSheet.batch_id}/students`)
        : Promise.resolve([]),
    [scanningSheet?.batch_id]
  )
  const activeBatchStudents = activeBatchStudentsReq.data || []

  // High-level KPIs
  const totalSheets = sheets.length
  const totalEvaluated = sheets.reduce((acc, s) => acc + s.evaluated_count, 0)
  const totalQuestions = sheets.reduce((acc, s) => acc + s.num_questions, 0)
  const overallAvgScore =
    totalSheets > 0
      ? Math.round((sheets.reduce((acc, s) => acc + s.batch_average_score, 0) / totalSheets) * 10) / 10
      : 0.0

  // Filtered Sheets
  const filteredSheets = useMemo(() => {
    return sheets.filter((sh) => {
      if (selectedBatchId !== 'all' && sh.batch_id !== Number(selectedBatchId)) return false
      if (qCountFilter !== 'all' && sh.num_questions !== Number(qCountFilter)) return false
      if (search.trim()) {
        const q = search.toLowerCase()
        const matchTitle = sh.title.toLowerCase().includes(q)
        const matchSub = sh.subject.toLowerCase().includes(q)
        const matchBatch = sh.batch_name.toLowerCase().includes(q)
        if (!matchTitle && !matchSub && !matchBatch) return false
      }
      return true
    })
  }, [sheets, selectedBatchId, qCountFilter, search])

  const handleOpenDetail = async (sh) => {
    try {
      const fullDetail = await api.get(`/omr/${sh.id}`)
      setInspectingSheet(fullDetail)
    } catch (err) {
      alert(err.message || 'Failed to load OMR sheet details')
    }
  }

  const handleDeleteSheet = async (e, sh) => {
    e.stopPropagation()
    if (!window.confirm(`Are you sure you want to delete OMR test "${sh.title}"?`)) return
    try {
      await api.del(`/omr/${sh.id}`)
      sheetsReq.reload()
    } catch (err) {
      alert(err.message || 'Failed to delete OMR sheet')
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
        title="CBSE Objective OMR Sheet Generator & Automated Scanner"
        sub={`${currentBranchName} • Standardized A4 bubble sheets (20/50/100 Qs), rapid key evaluator, and item analysis.`}
        actions={
          <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
            <Button
              variant="secondary"
              onClick={() => setPrintingSheet(sheets[0] || { num_questions: 50, subject: 'Science & Math' })}
            >
              <Icon name="printer" size={16} />
              <span>Print Blank OMR Sheet</span>
            </Button>

            {(isAdmin || user.role === 'faculty') && (
              <Button
                variant="primary"
                onClick={() => setShowCreateModal(true)}
                disabled={batches.length === 0}
              >
                <Icon name="plus" size={16} />
                <span>Generate OMR Test</span>
              </Button>
            )}
          </div>
        }
      />

      {/* KPI Stats */}
      <div className="kpi-grid">
        <StatCard
          label="Objective OMR Assessments"
          value={totalSheets}
          icon="book"
          iconColor="blue"
          trend={`${totalQuestions} total MCQ items`}
          trendTone="ok"
        />
        <StatCard
          label="Evaluated Student Papers"
          value={totalEvaluated}
          icon="checkCircle"
          iconColor="green"
          trend="Graded & synced to exam SIS"
          trendTone="ok"
        />
        <StatCard
          label="Mean Batch Performance"
          value={overallAvgScore}
          icon="award"
          iconColor="blue"
          trend="Continuous MCQ evaluation"
          trendTone="ok"
        />
        <StatCard
          label="Surat OMR Speed"
          value="< 1 Sec"
          icon="clock"
          iconColor="green"
          trend="Instant bubble response grader"
          trendTone="ok"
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
          marginBottom: '16px',
        }}
      >
        <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', alignItems: 'center', flex: 1 }}>
          {/* Batch Selector */}
          <select
            value={selectedBatchId}
            onChange={(e) => setSelectedBatchId(e.target.value)}
            style={{ padding: '6px 10px', fontSize: '0.84rem' }}
          >
            <option value="all">All Batches ({batches.length})</option>
            {batches.map((b) => (
              <option key={b.id} value={b.id}>
                {b.name} (Class {b.class_level})
              </option>
            ))}
          </select>

          {/* Question Count Filter */}
          <select
            value={qCountFilter}
            onChange={(e) => setQCountFilter(e.target.value)}
            style={{ padding: '6px 10px', fontSize: '0.84rem' }}
          >
            <option value="all">All Question Formats</option>
            <option value="20">20 Questions (Mini Test)</option>
            <option value="50">50 Questions (Term Mock)</option>
            <option value="100">100 Questions (Full Test)</option>
          </select>
        </div>

        {/* Search */}
        <div style={{ position: 'relative', minWidth: '220px' }}>
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search test title, subject, batch..."
            style={{ width: '100%', paddingLeft: '30px', fontSize: '0.84rem' }}
          />
          <div style={{ position: 'absolute', left: '8px', top: '50%', transform: 'translateY(-50%)', opacity: 0.5 }}>
            <Icon name="search" size={14} />
          </div>
        </div>
      </div>

      <ErrorNote error={sheetsReq.error} onRetry={sheetsReq.reload} />
      {sheetsReq.loading && !sheets.length && <Loading label="Loading OMR tests and answer keys..." />}

      {/* OMR Cards Grid */}
      {!sheetsReq.loading && filteredSheets.length === 0 ? (
        <Empty
          title="No OMR assessments found matching filters"
          action={
            (isAdmin || user.role === 'faculty') && (
              <Button variant="secondary" onClick={() => setShowCreateModal(true)}>
                Generate First OMR Test
              </Button>
            )
          }
        />
      ) : (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(360px, 1fr))', gap: '14px' }}>
          {filteredSheets.map((sh) => {
            const maxMarks = sh.max_possible_marks
            const evalPct = sh.total_students > 0 ? Math.round((sh.evaluated_count / sh.total_students) * 100) : 0

            return (
              <div
                key={sh.id}
                className="panel"
                style={{
                  display: 'flex',
                  flexDirection: 'column',
                  justifyContent: 'space-between',
                  padding: '16px',
                  borderRadius: 'var(--radius)',
                  border: '1px solid var(--line)',
                  cursor: 'pointer',
                  transition: 'transform 0.15s ease, box-shadow 0.15s ease',
                }}
                onClick={() => handleOpenDetail(sh)}
              >
                <div>
                  {/* Top Badges */}
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px' }}>
                    <div style={{ display: 'flex', gap: '6px', alignItems: 'center', flexWrap: 'wrap' }}>
                      <span className="badge badge-neutral" style={{ fontSize: '0.72rem', fontWeight: 700 }}>
                        {sh.subject}
                      </span>
                      <span className="badge badge-neutral" style={{ fontSize: '0.72rem' }}>
                        Class {sh.class_level}
                      </span>
                      <span className="badge badge-ok" style={{ fontSize: '0.72rem' }}>
                        {sh.num_questions} Qs • +{sh.correct_marks} / -{sh.negative_marks}M
                      </span>
                    </div>

                    <span className="badge badge-neutral" style={{ fontSize: '0.72rem' }}>
                      {fmtDate(sh.exam_date)}
                    </span>
                  </div>

                  {/* Title & Batch */}
                  <h4 style={{ margin: '0 0 4px', fontSize: '1.02rem', color: 'var(--text)' }}>
                    {sh.title}
                  </h4>
                  <div className="muted" style={{ fontSize: '0.82rem', marginBottom: '12px' }}>
                    Batch: <strong>{sh.batch_name}</strong> • Linked: {sh.exam_title}
                  </div>

                  {/* Evaluation Progress Meter */}
                  <div style={{ marginBottom: '12px' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.78rem', marginBottom: '4px' }}>
                      <span style={{ fontWeight: 600 }}>Grading Progress</span>
                      <span className="muted">{sh.evaluated_count} of {sh.total_students} papers graded ({evalPct}%)</span>
                    </div>
                    <ProgressBar
                      value={evalPct}
                      color={evalPct === 100 ? 'green' : evalPct > 0 ? 'blue' : 'rose'}
                    />
                  </div>

                  {/* Score Pills */}
                  <div style={{ display: 'flex', gap: '10px', background: 'var(--surface-alt)', padding: '8px 12px', borderRadius: '4px', marginBottom: '12px' }}>
                    <div style={{ flex: 1, textAlign: 'center' }}>
                      <span className="muted" style={{ fontSize: '0.7rem', display: 'block' }}>BATCH AVERAGE</span>
                      <span style={{ fontWeight: 700, fontSize: '0.92rem', color: 'var(--brand-blue)' }}>
                        {sh.batch_average_score} / {maxMarks}
                      </span>
                    </div>
                    <div style={{ flex: 1, textAlign: 'center', borderLeft: '1px solid var(--line)' }}>
                      <span className="muted" style={{ fontSize: '0.7rem', display: 'block' }}>TOP SCORE</span>
                      <span style={{ fontWeight: 700, fontSize: '0.92rem', color: 'var(--ok)' }}>
                        {sh.batch_highest_score} / {maxMarks}
                      </span>
                    </div>
                  </div>
                </div>

                {/* Footer Actions */}
                <div
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    paddingTop: '10px',
                    borderTop: '1px solid var(--line)',
                  }}
                >
                  <div style={{ display: 'flex', gap: '6px' }}>
                    <button
                      type="button"
                      className="btn btn-secondary"
                      style={{ fontSize: '0.76rem', padding: '4px 8px' }}
                      onClick={(e) => {
                        e.stopPropagation()
                        setPrintingSheet(sh)
                      }}
                    >
                      <Icon name="printer" size={13} />
                      <span>Print</span>
                    </button>

                    {(isAdmin || user.role === 'faculty') && (
                      <button
                        type="button"
                        className="btn btn-primary"
                        style={{ fontSize: '0.76rem', padding: '4px 8px' }}
                        onClick={(e) => {
                          e.stopPropagation()
                          setScanningSheet(sh)
                        }}
                      >
                        <Icon name="check" size={13} />
                        <span>Scan / Grade</span>
                      </button>
                    )}
                  </div>

                  <div style={{ display: 'flex', gap: '6px', alignItems: 'center' }}>
                    <button
                      type="button"
                      className="link"
                      style={{ fontSize: '0.8rem', background: 'none', border: 'none', cursor: 'pointer', padding: 0 }}
                      onClick={(e) => {
                        e.stopPropagation()
                        handleOpenDetail(sh)
                      }}
                    >
                      View Details →
                    </button>

                    {(isAdmin || user.role === 'faculty') && (
                      <button
                        type="button"
                        onClick={(e) => handleDeleteSheet(e, sh)}
                        style={{ border: 'none', background: 'none', cursor: 'pointer', opacity: 0.5, padding: '2px' }}
                        title="Delete OMR Sheet"
                      >
                        <Icon name="alert" size={14} />
                      </button>
                    )}
                  </div>
                </div>
              </div>
            )
          })}
        </div>
      )}

      {/* Create OMR Modal */}
      {showCreateModal && (
        <CreateOMRModal
          batches={batches}
          exams={exams}
          onClose={() => setShowCreateModal(false)}
          onCreated={(newSh) => {
            sheetsReq.reload()
            handleOpenDetail(newSh)
          }}
        />
      )}

      {/* Rapid Scanner Modal */}
      {scanningSheet && (
        <OMRScannerModal
          sheet={scanningSheet}
          students={activeBatchStudents}
          onClose={() => setScanningSheet(null)}
          onScanned={() => {
            sheetsReq.reload()
            if (inspectingSheet?.id === scanningSheet.id) {
              handleOpenDetail(scanningSheet)
            }
          }}
        />
      )}

      {/* OMR Detail & Item Analysis Modal */}
      {inspectingSheet && (
        <OMRDetailModal
          sheet={inspectingSheet}
          onOpenScanner={() => {
            setScanningSheet(inspectingSheet)
          }}
          onOpenPrintable={() => {
            setPrintingSheet(inspectingSheet)
          }}
          onClose={() => setInspectingSheet(null)}
          onReload={() => handleOpenDetail(inspectingSheet)}
        />
      )}

      {/* Printable OMR A4 Sheet Modal */}
      {printingSheet && (
        <PrintableOMRModal
          sheet={printingSheet}
          onClose={() => setPrintingSheet(null)}
        />
      )}
    </>
  )
}
