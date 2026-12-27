import { useMemo, useState } from 'react'
import { api } from '../api.js'
import { ErrorNote, Field, Icon, Modal, useSubmit } from '../ui.jsx'

export function CreateOMRModal({ batches, exams, onClose, onCreated }) {
  const [batchId, setBatchId] = useState(batches[0]?.id || '')
  const [examId, setExamId] = useState(exams[0]?.id || '')
  const [title, setTitle] = useState('')
  const [numQuestions, setNumQuestions] = useState(20)
  const [correctMarks, setCorrectMarks] = useState(2.0)
  const [negativeMarks, setNegativeMarks] = useState(0.5)
  const [answerKey, setAnswerKey] = useState({})
  const [keyInputStr, setKeyInputStr] = useState('')

  const curBatch = useMemo(() => {
    return batches.find((b) => b.id === Number(batchId))
  }, [batches, batchId])

  const filteredExams = useMemo(() => {
    if (!batchId) return exams
    return exams.filter((e) => e.batch_id === Number(batchId))
  }, [exams, batchId])

  const options = ['A', 'B', 'C', 'D']
  const questionsList = Array.from({ length: numQuestions }, (_, i) => i + 1)

  // Handle individual bubble click in key editor
  const handleKeyClick = (qNum, opt) => {
    setAnswerKey((prev) => ({
      ...prev,
      [String(qNum)]: prev[String(qNum)] === opt ? '' : opt,
    }))
  }

  // Parse pasted answer key string (e.g. "A B C D..." or "A,B,C,D")
  const handleApplyPastedKey = () => {
    if (!keyInputStr.trim()) return
    const tokens = keyInputStr
      .toUpperCase()
      .split(/[\s,;-]+/)
      .filter((t) => ['A', 'B', 'C', 'D'].includes(t))

    const newKey = { ...answerKey }
    tokens.slice(0, numQuestions).forEach((token, idx) => {
      newKey[String(idx + 1)] = token
    })
    setAnswerKey(newKey)
  }

  const { busy, error, submit } = useSubmit(async (e) => {
    e.preventDefault()
    if (!title.trim()) throw new Error('Please enter test title')
    if (!examId) throw new Error('Please select an exam')

    const payload = {
      batch_id: Number(batchId),
      exam_id: Number(examId),
      title: title.trim(),
      subject: curBatch?.subject || 'Science',
      num_questions: Number(numQuestions),
      options_per_question: 4,
      correct_marks: Number(correctMarks),
      negative_marks: Number(negativeMarks),
      answer_key: answerKey,
    }

    const created = await api.post('/omr', payload)
    onCreated?.(created)
    onClose()
  })

  return (
    <Modal title="Generate CBSE OMR Bubble Sheet & Answer Key" onClose={onClose}>
      <form onSubmit={submit} className="form-grid">
        <ErrorNote error={error} />

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '12px' }}>
          <Field label="Target Batch">
            <select
              value={batchId}
              onChange={(e) => {
                const bId = e.target.value
                setBatchId(bId)
                const exForBatch = exams.filter((ex) => ex.batch_id === Number(bId))
                if (exForBatch.length > 0) setExamId(exForBatch[0].id)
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

          <Field label="Linked Assessment / Exam">
            <select
              value={examId}
              onChange={(e) => setExamId(e.target.value)}
              required
            >
              {filteredExams.map((ex) => (
                <option key={ex.id} value={ex.id}>
                  {ex.title} ({ex.subject} • {ex.total_marks}M)
                </option>
              ))}
            </select>
          </Field>
        </div>

        <Field label="OMR Test Title">
          <input
            type="text"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="e.g. CBSE Term 1 Objective Physics Mock Test"
            required
          />
        </Field>

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(130px, 1fr))', gap: '12px' }}>
          <Field label="Questions Count">
            <select
              value={numQuestions}
              onChange={(e) => setNumQuestions(Number(e.target.value))}
            >
              <option value={20}>20 Questions (Mini Test)</option>
              <option value={50}>50 Questions (Standard Mock)</option>
              <option value={100}>100 Questions (Full Mock / NEET-JEE)</option>
            </select>
          </Field>

          <Field label="Marks per Correct">
            <select
              value={correctMarks}
              onChange={(e) => setCorrectMarks(Number(e.target.value))}
            >
              <option value={1.0}>+1.0 Mark</option>
              <option value={2.0}>+2.0 Marks</option>
              <option value={2.5}>+2.5 Marks</option>
              <option value={4.0}>+4.0 Marks (JEE / NEET)</option>
            </select>
          </Field>

          <Field label="Negative Deduction">
            <select
              value={negativeMarks}
              onChange={(e) => setNegativeMarks(Number(e.target.value))}
            >
              <option value={0.0}>0 (No Negative Marking)</option>
              <option value={0.25}>-0.25 (1/4th penalty)</option>
              <option value={0.5}>-0.5 Marks</option>
              <option value={1.0}>-1.0 Mark (NEET penalty)</option>
            </select>
          </Field>
        </div>

        {/* Answer Key Definition Matrix */}
        <div style={{ marginTop: '14px', borderTop: '1px solid var(--line)', paddingTop: '14px' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px' }}>
            <div>
              <h4 style={{ margin: 0, fontSize: '0.92rem' }}>Official Answer Key Definition</h4>
              <p className="muted" style={{ margin: '2px 0 0', fontSize: '0.78rem' }}>
                Click correct options or paste a sequence of letters (e.g. A B C D A...) below.
              </p>
            </div>

            <span className="badge badge-neutral" style={{ fontSize: '0.78rem' }}>
              Max: {numQuestions * correctMarks} Marks
            </span>
          </div>

          {/* Quick Paste String Input */}
          <div style={{ display: 'flex', gap: '8px', marginBottom: '12px' }}>
            <input
              type="text"
              value={keyInputStr}
              onChange={(e) => setKeyInputStr(e.target.value)}
              placeholder="Paste answers e.g. A B C D A B C D A B..."
              style={{ flex: 1, fontSize: '0.82rem' }}
            />
            <button
              type="button"
              className="btn btn-secondary"
              onClick={handleApplyPastedKey}
              style={{ fontSize: '0.8rem', padding: '4px 12px' }}
            >
              Apply String
            </button>
          </div>

          {/* Answer Key Grid */}
          <div
            style={{
              maxHeight: '220px',
              overflowY: 'auto',
              border: '1px solid var(--line)',
              borderRadius: 'var(--radius)',
              padding: '10px',
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fill, minmax(130px, 1fr))',
              gap: '8px',
              background: 'var(--surface-alt)',
            }}
          >
            {questionsList.map((qNum) => {
              const cur = answerKey[String(qNum)] || ''
              return (
                <div
                  key={qNum}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    background: 'var(--panel)',
                    padding: '4px 8px',
                    borderRadius: '4px',
                    border: cur ? '1px solid var(--ok)' : '1px solid var(--line)',
                  }}
                >
                  <span style={{ fontWeight: 700, fontSize: '0.78rem', minWidth: '24px' }}>
                    Q{qNum}:
                  </span>
                  <div style={{ display: 'flex', gap: '4px' }}>
                    {options.map((opt) => (
                      <button
                        key={opt}
                        type="button"
                        onClick={() => handleKeyClick(qNum, opt)}
                        style={{
                          width: '20px',
                          height: '20px',
                          borderRadius: '50%',
                          border: cur === opt ? '2px solid var(--ok)' : '1px solid var(--line)',
                          background: cur === opt ? 'var(--ok)' : 'transparent',
                          color: cur === opt ? '#fff' : 'var(--text)',
                          fontSize: '0.7rem',
                          fontWeight: 700,
                          cursor: 'pointer',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          padding: 0,
                        }}
                      >
                        {opt}
                      </button>
                    ))}
                  </div>
                </div>
              )
            })}
          </div>
        </div>

        <div className="modal-actions" style={{ marginTop: '16px', display: 'flex', justifyContent: 'flex-end', gap: '10px' }}>
          <button type="button" className="btn btn-secondary" onClick={onClose} disabled={busy}>
            Cancel
          </button>
          <button type="submit" className="btn btn-primary" disabled={busy}>
            {busy ? 'Generating...' : 'Save & Generate OMR Test'}
          </button>
        </div>
      </form>
    </Modal>
  )
}
