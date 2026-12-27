import { useMemo, useState } from 'react'
import { api } from '../api.js'
import { ErrorNote, Field, Icon, Modal, useSubmit } from '../ui.jsx'

export function AskDoubtModal({ batches, chapters = [], defaultBatchId, onClose, onCreated }) {
  const [batchId, setBatchId] = useState(defaultBatchId || batches[0]?.id || '')
  const [chapterId, setChapterId] = useState('')
  const [subject, setSubject] = useState('')
  const [title, setTitle] = useState('')
  const [question, setQuestion] = useState('')
  const [imageUrl, setImageUrl] = useState('')
  const [urgency, setUrgency] = useState('normal')

  const curBatch = useMemo(() => {
    return batches.find((b) => b.id === Number(batchId))
  }, [batches, batchId])

  const activeSubject = subject || curBatch?.subject || 'Science'

  const filteredChapters = useMemo(() => {
    if (!batchId) return []
    return chapters.filter((c) => c.batch_id === Number(batchId))
  }, [chapters, batchId])

  const { busy, error, submit } = useSubmit(async () => {
    if (!title.trim()) throw new Error('Please enter a brief question title')
    if (!question.trim()) throw new Error('Please describe your doubt or problem statement')

    const payload = {
      batch_id: Number(batchId),
      chapter_id: chapterId ? Number(chapterId) : null,
      subject: activeSubject,
      title: title.trim(),
      question: question.trim(),
      image_url: imageUrl.trim() || null,
      urgency,
    }

    const created = await api.post('/doubts', payload)
    onCreated?.(created)
    onClose()
  })

  return (
    <Modal title="Ask Faculty a Doubt / Question" onClose={onClose}>
      <form onSubmit={submit} className="form-grid">
        <ErrorNote error={error} />

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '12px' }}>
          <Field label="Batch">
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

          <Field label="Subject">
            <input
              type="text"
              value={activeSubject}
              onChange={(e) => setSubject(e.target.value)}
              placeholder="e.g. Physics, Mathematics"
              required
            />
          </Field>
        </div>

        {filteredChapters.length > 0 && (
          <Field label="Related NCERT Chapter (Optional)">
            <select value={chapterId} onChange={(e) => setChapterId(e.target.value)}>
              <option value="">General Batch Doubt (No specific chapter)</option>
              {filteredChapters.map((ch) => (
                <option key={ch.id} value={ch.id}>
                  Ch {ch.chapter_number}: {ch.chapter_title}
                </option>
              ))}
            </select>
          </Field>
        )}

        <Field label="Question Summary / Title">
          <input
            type="text"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="e.g. How to apply sign convention for concave mirror in Ex 3.2?"
            required
            maxLength={180}
          />
        </Field>

        <Field label="Detailed Problem Statement / Steps where you got stuck">
          <textarea
            rows={4}
            value={question}
            onChange={(e) => setQuestion(e.target.value)}
            placeholder="Write out the question, values given, formula used, and exactly where you need clarification..."
            required
          />
        </Field>

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '12px' }}>
          <Field label="Urgency Level">
            <select value={urgency} onChange={(e) => setUrgency(e.target.value)}>
              <option value="normal">Normal (Review in next class/hours)</option>
              <option value="urgent">⚠️ Urgent (Exam / Test tomorrow)</option>
            </select>
          </Field>

          <Field label="Diagram / Problem Image URL (Optional)">
            <input
              type="url"
              value={imageUrl}
              onChange={(e) => setImageUrl(e.target.value)}
              placeholder="https://... (Optional diagram link)"
            />
          </Field>
        </div>

        <div className="modal-actions" style={{ marginTop: '16px', display: 'flex', justifyContent: 'flex-end', gap: '10px' }}>
          <button type="button" className="btn btn-secondary" onClick={onClose} disabled={busy}>
            Cancel
          </button>
          <button type="submit" className="btn btn-primary" disabled={busy}>
            {busy ? 'Submitting Doubt...' : 'Post Doubt for Faculty'}
          </button>
        </div>
      </form>
    </Modal>
  )
}
