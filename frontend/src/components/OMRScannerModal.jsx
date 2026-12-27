import { useMemo, useState } from 'react'
import { api } from '../api.js'
import { Avatar, ErrorNote, Field, Icon, Modal, useSubmit } from '../ui.jsx'

export function OMRScannerModal({ sheet, students = [], onClose, onScanned }) {
  const [selectedStudentId, setSelectedStudentId] = useState(students[0]?.id || '')
  const [studentResponses, setStudentResponses] = useState({})
  const [syncToExams, setSyncToExams] = useState(true)
  const [quickString, setQuickString] = useState('')
  const [activeTab, setActiveTab] = useState('single') // 'single' | 'bulk'
  const [bulkText, setBulkText] = useState('')

  const answerKey = sheet?.answer_key || {}
  const numQuestions = sheet?.num_questions || 20
  const correctMarks = sheet?.correct_marks || 1.0
  const negativeMarks = sheet?.negative_marks || 0.0
  const options = ['A', 'B', 'C', 'D']
  const questionsList = Array.from({ length: numQuestions }, (_, i) => i + 1)

  // Current student object
  const currentStudent = useMemo(() => {
    return students.find((s) => s.id === Number(selectedStudentId))
  }, [students, selectedStudentId])

  // Real-time live score calculation
  const scoreStats = useMemo(() => {
    let corr = 0
    let incorr = 0
    let unatt = 0

    for (let q = 1; q <= numQuestions; q++) {
      const qStr = String(q)
      const ans = (studentResponses[qStr] || '').trim().toUpperCase()
      const key = (answerKey[qStr] || '').trim().toUpperCase()

      if (!ans) {
        unatt++
      } else if (key && ans === key) {
        corr++
      } else {
        incorr++
      }
    }

    const maxScore = numQuestions * correctMarks
    const rawScore = corr * correctMarks - incorr * negativeMarks
    const totalScore = Math.max(0, Math.round(rawScore * 10) / 10)
    const percentage = maxScore > 0 ? Math.round((totalScore / maxScore) * 1000) / 10 : 0

    return { corr, incorr, unatt, totalScore, maxScore, percentage }
  }, [studentResponses, answerKey, numQuestions, correctMarks, negativeMarks])

  // Single bubble toggle
  const handleBubbleClick = (qNum, opt) => {
    setStudentResponses((prev) => ({
      ...prev,
      [String(qNum)]: prev[String(qNum)] === opt ? '' : opt,
    }))
  }

  // Parse quick string for current student
  const handleApplyQuickString = () => {
    if (!quickString.trim()) return
    const tokens = quickString
      .toUpperCase()
      .split(/[\s,;-]+/)
      .filter((t) => ['A', 'B', 'C', 'D'].includes(t))

    const newResp = { ...studentResponses }
    tokens.slice(0, numQuestions).forEach((token, idx) => {
      newResp[String(idx + 1)] = token
    })
    setStudentResponses(newResp)
  }

  // Submit current student response
  const { busy, error, submit: handleGradeStudent } = useSubmit(async (advanceToNext = false) => {
    if (!selectedStudentId) throw new Error('Please select a student')

    const payload = {
      submissions: [
        {
          student_id: Number(selectedStudentId),
          responses: studentResponses,
          is_absent: false,
        },
      ],
      sync_to_exam_results: syncToExams,
    }

    const updated = await api.post(`/omr/${sheet.id}/scan`, payload)
    onScanned?.(updated)

    if (advanceToNext) {
      // Find index of current student and move to next
      const curIdx = students.findIndex((s) => s.id === Number(selectedStudentId))
      if (curIdx !== -1 && curIdx < students.length - 1) {
        setSelectedStudentId(students[curIdx + 1].id)
        setStudentResponses({})
        setQuickString('')
      } else {
        onClose()
      }
    } else {
      onClose()
    }
  })

  // Bulk scan paste parser
  const { busy: bulkBusy, error: bulkError, submit: handleBulkScan } = useSubmit(async () => {
    if (!bulkText.trim()) throw new Error('Please enter bulk responses text')

    // Expecting lines like:
    // ADM-2026-001: A B C D A B... OR StudentName: A B C...
    const lines = bulkText.split('\n').filter((l) => l.trim())
    const submissionsToSubmit = []

    for (const line of lines) {
      const parts = line.split(':')
      if (parts.length < 2) continue
      const identifier = parts[0].trim().toLowerCase()
      const respLetters = parts[1]
        .toUpperCase()
        .split(/[\s,;-]+/)
        .filter((t) => ['A', 'B', 'C', 'D'].includes(t))

      // Match student by admission_no or student_name
      const matched = students.find(
        (s) =>
          s.admission_no?.toLowerCase() === identifier ||
          s.user?.full_name?.toLowerCase().includes(identifier)
      )

      if (matched) {
        const respMap = {}
        respLetters.slice(0, numQuestions).forEach((letter, qIdx) => {
          respMap[String(qIdx + 1)] = letter
        })
        submissionsToSubmit.push({
          student_id: matched.id,
          responses: respMap,
          is_absent: false,
        })
      }
    }

    if (submissionsToSubmit.length === 0) {
      throw new Error('Could not match any student admission numbers or names. Format: <AdmissionNo>: A B C D...')
    }

    const updated = await api.post(`/omr/${sheet.id}/scan`, {
      submissions: submissionsToSubmit,
      sync_to_exam_results: syncToExams,
    })

    onScanned?.(updated)
    onClose()
  })

  return (
    <Modal title={`Rapid OMR Grader • ${sheet?.title}`} onClose={onClose}>
      <div style={{ display: 'flex', gap: '8px', marginBottom: '14px', borderBottom: '1px solid var(--line)', paddingBottom: '8px' }}>
        <button
          type="button"
          onClick={() => setActiveTab('single')}
          className={`filter-btn ${activeTab === 'single' ? 'active' : ''}`}
          style={{
            padding: '6px 14px',
            fontSize: '0.84rem',
            fontWeight: 600,
            border: 'none',
            borderRadius: 'var(--radius)',
            background: activeTab === 'single' ? 'var(--panel-alt)' : 'transparent',
            color: activeTab === 'single' ? 'var(--brand-blue)' : 'var(--text-soft)',
            cursor: 'pointer',
          }}
        >
          Interactive Student Bubble Grader
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('bulk')}
          className={`filter-btn ${activeTab === 'bulk' ? 'active' : ''}`}
          style={{
            padding: '6px 14px',
            fontSize: '0.84rem',
            fontWeight: 600,
            border: 'none',
            borderRadius: 'var(--radius)',
            background: activeTab === 'bulk' ? 'var(--panel-alt)' : 'transparent',
            color: activeTab === 'bulk' ? 'var(--brand-blue)' : 'var(--text-soft)',
            cursor: 'pointer',
          }}
        >
          Batch Fast-Paste Scanner
        </button>
      </div>

      {activeTab === 'single' && (
        <div>
          <ErrorNote error={error} />

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '12px', marginBottom: '14px' }}>
            <Field label="Select Student to Grade">
              <select
                value={selectedStudentId}
                onChange={(e) => {
                  setSelectedStudentId(e.target.value)
                  setStudentResponses({})
                  setQuickString('')
                }}
              >
                {students.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.user?.full_name} ({s.admission_no || 'No Adm No'})
                  </option>
                ))}
              </select>
            </Field>

            {/* Quick String Input */}
            <Field label="Quick String Paste (Optional)">
              <div style={{ display: 'flex', gap: '6px' }}>
                <input
                  type="text"
                  value={quickString}
                  onChange={(e) => setQuickString(e.target.value)}
                  placeholder="e.g. A B C D A B C..."
                  style={{ flex: 1, fontSize: '0.82rem' }}
                />
                <button
                  type="button"
                  className="btn btn-secondary"
                  onClick={handleApplyQuickString}
                  style={{ fontSize: '0.78rem', padding: '4px 8px' }}
                >
                  Fill
                </button>
              </div>
            </Field>
          </div>

          {/* Real-time Live Scorecard Banner */}
          <div
            style={{
              background: 'var(--surface-alt)',
              padding: '12px 14px',
              borderRadius: 'var(--radius)',
              border: '1px solid var(--line)',
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              flexWrap: 'wrap',
              gap: '12px',
              marginBottom: '14px',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              <Avatar name={currentStudent?.user?.full_name} size={30} />
              <div>
                <div style={{ fontWeight: 700, fontSize: '0.92rem' }}>
                  {currentStudent?.user?.full_name}
                </div>
                <div className="muted" style={{ fontSize: '0.76rem' }}>
                  Adm: {currentStudent?.admission_no} • Class {currentStudent?.class_level}
                </div>
              </div>
            </div>

            <div style={{ display: 'flex', gap: '12px', alignItems: 'center' }}>
              <div style={{ textAlign: 'center' }}>
                <span className="muted" style={{ fontSize: '0.72rem', display: 'block' }}>CORRECT</span>
                <span style={{ fontWeight: 700, color: 'var(--ok)', fontSize: '0.95rem' }}>
                  {scoreStats.corr}
                </span>
              </div>
              <div style={{ textAlign: 'center' }}>
                <span className="muted" style={{ fontSize: '0.72rem', display: 'block' }}>INCORRECT</span>
                <span style={{ fontWeight: 700, color: 'var(--bad)', fontSize: '0.95rem' }}>
                  {scoreStats.incorr}
                </span>
              </div>
              <div style={{ textAlign: 'center' }}>
                <span className="muted" style={{ fontSize: '0.72rem', display: 'block' }}>UNATTEMPTED</span>
                <span style={{ fontWeight: 700, color: 'var(--text-soft)', fontSize: '0.95rem' }}>
                  {scoreStats.unatt}
                </span>
              </div>
              <div style={{ textAlign: 'center', borderLeft: '1px solid var(--line)', paddingLeft: '12px' }}>
                <span className="muted" style={{ fontSize: '0.72rem', display: 'block' }}>SCORE</span>
                <span style={{ fontWeight: 800, fontSize: '1.05rem', color: 'var(--brand-blue)' }}>
                  {scoreStats.totalScore} / {scoreStats.maxScore}
                </span>
                <span style={{ fontSize: '0.72rem', color: 'var(--text-soft)', display: 'block' }}>
                  ({scoreStats.percentage}%)
                </span>
              </div>
            </div>
          </div>

          {/* Interactive Bubble Response Matrix */}
          <div
            style={{
              maxHeight: '260px',
              overflowY: 'auto',
              border: '1px solid var(--line)',
              borderRadius: 'var(--radius)',
              padding: '10px',
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fill, minmax(135px, 1fr))',
              gap: '8px',
              background: 'var(--panel)',
            }}
          >
            {questionsList.map((qNum) => {
              const qStr = String(qNum)
              const studentChoice = studentResponses[qStr] || ''
              const correctChoice = answerKey[qStr] || ''
              const isAnswered = Boolean(studentChoice)
              const isCorrect = isAnswered && studentChoice === correctChoice
              const isWrong = isAnswered && studentChoice !== correctChoice

              return (
                <div
                  key={qNum}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    background: isCorrect
                      ? 'rgba(16, 185, 129, 0.08)'
                      : isWrong
                      ? 'rgba(239, 68, 68, 0.08)'
                      : 'var(--surface-alt)',
                    padding: '4px 6px',
                    borderRadius: '4px',
                    border: isCorrect
                      ? '1px solid var(--ok)'
                      : isWrong
                      ? '1px solid var(--bad)'
                      : '1px solid var(--line)',
                  }}
                >
                  <span style={{ fontWeight: 700, fontSize: '0.76rem', minWidth: '22px' }}>
                    Q{qNum}:
                  </span>
                  <div style={{ display: 'flex', gap: '3px' }}>
                    {options.map((opt) => {
                      const isSelected = studentChoice === opt
                      const isKey = correctChoice === opt
                      return (
                        <button
                          key={opt}
                          type="button"
                          onClick={() => handleBubbleClick(qNum, opt)}
                          style={{
                            width: '19px',
                            height: '19px',
                            borderRadius: '50%',
                            border: isSelected
                              ? isCorrect
                                ? '2px solid var(--ok)'
                                : '2px solid var(--bad)'
                              : isKey
                              ? '1px dashed var(--ok)'
                              : '1px solid var(--line)',
                            background: isSelected
                              ? isCorrect
                                ? 'var(--ok)'
                                : 'var(--bad)'
                              : 'transparent',
                            color: isSelected ? '#fff' : isKey ? 'var(--ok)' : 'var(--text)',
                            fontSize: '0.68rem',
                            fontWeight: 700,
                            cursor: 'pointer',
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            padding: 0,
                          }}
                          title={`Option ${opt}${isKey ? ' (Official Answer)' : ''}`}
                        >
                          {opt}
                        </button>
                      )
                    })}
                  </div>
                </div>
              )
            })}
          </div>

          {/* Sync Checkbox & Actions */}
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: '16px' }}>
            <label style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', fontSize: '0.82rem', cursor: 'pointer' }}>
              <input
                type="checkbox"
                checked={syncToExams}
                onChange={(e) => setSyncToExams(e.target.checked)}
              />
              <span>Sync marks to CBSE Exam Results & Student Report Card</span>
            </label>

            <div style={{ display: 'flex', gap: '8px' }}>
              <button
                type="button"
                className="btn btn-secondary"
                disabled={busy}
                onClick={() => handleGradeStudent(false)}
              >
                Save
              </button>
              <button
                type="button"
                className="btn btn-primary"
                disabled={busy}
                onClick={() => handleGradeStudent(true)}
              >
                {busy ? 'Saving...' : 'Save & Grade Next Student →'}
              </button>
            </div>
          </div>
        </div>
      )}

      {activeTab === 'bulk' && (
        <form onSubmit={handleBulkScan}>
          <ErrorNote error={bulkError} />
          <Field label="Paste Multiple Student Responses (One line per student)">
            <textarea
              rows={8}
              value={bulkText}
              onChange={(e) => setBulkText(e.target.value)}
              placeholder={`ADM-2026-001: A B C D A B C D A B C D...\nADM-2026-002: B C A D A B C D A B C D...\nStudentName: A C B D A B C D A B...`}
              style={{ fontFamily: 'monospace', fontSize: '0.82rem' }}
              required
            />
          </Field>

          <div style={{ fontSize: '0.78rem', color: 'var(--text-soft)', marginTop: '4px', marginBottom: '14px' }}>
            💡 Tip: Format is <code>&lt;Admission_No&gt;: Option1 Option2 Option3...</code>. Responses can be separated by spaces or commas.
          </div>

          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <label style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', fontSize: '0.82rem', cursor: 'pointer' }}>
              <input
                type="checkbox"
                checked={syncToExams}
                onChange={(e) => setSyncToExams(e.target.checked)}
              />
              <span>Sync with CBSE Exam Results</span>
            </label>

            <button type="submit" className="btn btn-primary" disabled={bulkBusy}>
              {bulkBusy ? 'Evaluating Roster...' : 'Evaluate Entire Batch in 1 Click'}
            </button>
          </div>
        </form>
      )}
    </Modal>
  )
}
