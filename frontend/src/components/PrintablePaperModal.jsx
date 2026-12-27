import { useState } from 'react'
import { api } from '../api.js'
import { Icon } from '../ui.jsx'

export default function PrintablePaperModal({ paper, batches, exams, onClose, onConvertedToOMR }) {
  const [viewMode, setViewMode] = useState('paper') // 'paper' | 'solutions'
  const [showOMRConfirm, setShowOMRConfirm] = useState(false)
  const [selectedBatchId, setSelectedBatchId] = useState(batches?.[0]?.id || '')
  const [selectedExamId, setSelectedExamId] = useState(exams?.[0]?.id || '')
  const [converting, setConverting] = useState(false)

  if (!paper) return null

  const handlePrint = () => {
    window.print()
  }

  const handleConvertToOMR = async () => {
    if (!selectedBatchId || !selectedExamId) {
      alert('Please select a batch and exam to sync the OMR sheet to.')
      return
    }
    setConverting(true)
    try {
      const res = await api.post(`/papers/${paper.id}/convert-to-omr?batch_id=${selectedBatchId}&exam_id=${selectedExamId}`)
      setShowOMRConfirm(false)
      alert(res.message || 'Successfully created OMR Sheet!')
      onConvertedToOMR?.()
      onClose()
    } catch (err) {
      alert(err?.message || 'Failed to convert paper to OMR')
    } finally {
      setConverting(false)
    }
  }

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div
        className="modal-card print-container"
        style={{ maxWidth: '900px', width: '95%', maxHeight: '92vh', overflowY: 'auto' }}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Modal Top Control Bar (Hidden on Print) */}
        <div className="modal-header no-print" style={{ borderBottom: '1px solid #e2e8f0', padding: '16px 20px' }}>
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              <span className="pill pill-purple">Class {paper.class_level}th</span>
              <span className="pill pill-blue">{paper.subject}</span>
              <span className="pill pill-green">{paper.total_marks} Marks</span>
            </div>
            <h3 style={{ margin: '4px 0 0' }}>{paper.title}</h3>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            {/* View Mode Switcher */}
            <div style={{ display: 'flex', background: '#f1f5f9', borderRadius: '6px', padding: '2px' }}>
              <button
                type="button"
                onClick={() => setViewMode('paper')}
                style={{
                  border: 'none',
                  padding: '6px 12px',
                  borderRadius: '5px',
                  fontSize: '12px',
                  fontWeight: 600,
                  cursor: 'pointer',
                  background: viewMode === 'paper' ? '#ffffff' : 'transparent',
                  color: viewMode === 'paper' ? '#0f172a' : '#64748b',
                  boxShadow: viewMode === 'paper' ? '0 1px 2px rgba(0,0,0,0.06)' : 'none',
                }}
              >
                Question Paper
              </button>
              <button
                type="button"
                onClick={() => setViewMode('solutions')}
                style={{
                  border: 'none',
                  padding: '6px 12px',
                  borderRadius: '5px',
                  fontSize: '12px',
                  fontWeight: 600,
                  cursor: 'pointer',
                  background: viewMode === 'solutions' ? '#ffffff' : 'transparent',
                  color: viewMode === 'solutions' ? '#0f172a' : '#64748b',
                  boxShadow: viewMode === 'solutions' ? '0 1px 2px rgba(0,0,0,0.06)' : 'none',
                }}
              >
                Teacher Solutions & Marking
              </button>
            </div>

            <button
              type="button"
              className="btn btn-secondary"
              style={{ fontSize: '12px', display: 'flex', alignItems: 'center', gap: '6px' }}
              onClick={() => setShowOMRConfirm(true)}
            >
              <Icon name="printer" size={14} /> Export to OMR
            </button>

            <button
              type="button"
              className="btn btn-primary"
              style={{ fontSize: '12px', display: 'flex', alignItems: 'center', gap: '6px' }}
              onClick={handlePrint}
            >
              🖨️ Print / Save PDF
            </button>

            <button className="icon-btn" onClick={onClose}>&times;</button>
          </div>
        </div>

        {/* =========================================================================
            PRINTABLE CBSE QUESTION PAPER / SOLUTION LAYOUT
            ========================================================================= */}
        <div className="printable-sheet" style={{ padding: '36px 40px', background: '#ffffff', color: '#0f172a', fontFamily: 'serif' }}>
          {/* Header */}
          <div style={{ textAlign: 'center', borderBottom: '2px solid #0f172a', paddingBottom: '16px', marginBottom: '20px' }}>
            <h2 style={{ margin: 0, fontSize: '22px', letterSpacing: '0.04em', textTransform: 'uppercase', fontFamily: 'sans-serif', fontWeight: 800 }}>
              Study Circle • Surat CBSE Coaching Network
            </h2>
            <div style={{ fontSize: '13px', color: '#475569', marginTop: '2px', fontFamily: 'sans-serif' }}>
              Campuses: City Light &bull; Adajan &bull; Jahangirpura &bull; Vesu &bull; Katargam
            </div>
            <h3 style={{ margin: '12px 0 4px', fontSize: '18px', textTransform: 'uppercase', fontWeight: 700 }}>
              {paper.title}
            </h3>
            <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: '10px', fontSize: '14px', fontWeight: 600, fontFamily: 'sans-serif' }}>
              <span>CLASS: {paper.class_level}th ({paper.subject.toUpperCase()})</span>
              <span>TIME ALLOWED: {paper.duration_minutes} MINUTES</span>
              <span>MAXIMUM MARKS: {paper.total_marks}</span>
            </div>
          </div>

          {/* Mode Pill Indicator for Teacher Solutions */}
          {viewMode === 'solutions' && (
            <div style={{
              background: '#f0fdf4',
              border: '1.5px solid #16a34a',
              borderRadius: '6px',
              padding: '8px 14px',
              marginBottom: '18px',
              fontSize: '13px',
              color: '#166534',
              fontFamily: 'sans-serif',
              fontWeight: 600,
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
            }}>
              <span>★ OFFICIAL TEACHER ANSWER KEY & STEP MARKING SCHEME</span>
              <span>CONFIDENTIAL • FOR EVALUATORS ONLY</span>
            </div>
          )}

          {/* General Instructions Box */}
          {paper.instructions && (
            <div style={{
              background: '#f8fafc',
              border: '1px solid #cbd5e1',
              borderRadius: '6px',
              padding: '12px 16px',
              marginBottom: '24px',
              fontSize: '12px',
              lineHeight: 1.6,
              fontFamily: 'sans-serif',
              color: '#334155',
            }}>
              <div style={{ fontWeight: 700, marginBottom: '4px', textTransform: 'uppercase', color: '#0f172a' }}>
                General Instructions:
              </div>
              <div style={{ whiteSpace: 'pre-line' }}>{paper.instructions}</div>
            </div>
          )}

          {/* Sections Breakdown */}
          {paper.sections?.map((section) => (
            <div key={section.section_name} style={{ marginBottom: '28px' }}>
              {/* Section Header */}
              <div style={{
                textAlign: 'center',
                margin: '16px 0 14px',
                borderTop: '1px dashed #cbd5e1',
                paddingTop: '14px',
                fontFamily: 'sans-serif',
              }}>
                <span style={{
                  fontSize: '14px',
                  fontWeight: 800,
                  textTransform: 'uppercase',
                  letterSpacing: '0.05em',
                  background: '#0f172a',
                  color: '#ffffff',
                  padding: '3px 12px',
                  borderRadius: '4px',
                }}>
                  {section.section_name}
                </span>
                <div style={{ fontSize: '13px', fontWeight: 600, color: '#475569', marginTop: '4px' }}>
                  {section.section_title} &bull; Questions carry {section.marks_per_question} mark{section.marks_per_question > 1 ? 's' : ''} each
                </div>
              </div>

              {/* Questions List */}
              <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
                {section.questions?.map((q) => (
                  <div key={q.number} style={{ fontSize: '14px', lineHeight: 1.6 }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
                      <div style={{ display: 'flex', gap: '8px', maxWidth: '92%' }}>
                        <strong style={{ minWidth: '24px', fontFamily: 'sans-serif' }}>Q{q.number}.</strong>
                        <div style={{ whiteSpace: 'pre-line' }}>{q.question_text}</div>
                      </div>
                      <span style={{ fontWeight: 700, fontFamily: 'sans-serif', color: '#0f172a', minWidth: '24px', textAlign: 'right' }}>
                        [{q.marks}]
                      </span>
                    </div>

                    {/* MCQ Options Grid */}
                    {q.options && q.options.length > 0 && (
                      <div style={{
                        display: 'grid',
                        gridTemplateColumns: '1fr 1fr',
                        gap: '6px 16px',
                        margin: '8px 0 4px 32px',
                        fontFamily: 'sans-serif',
                        fontSize: '13px',
                      }}>
                        {q.options.map((opt, optIdx) => {
                          const letter = String.fromCharCode(65 + optIdx)
                          return (
                            <div key={optIdx} style={{ display: 'flex', gap: '6px' }}>
                              <strong>({letter})</strong>
                              <span>{opt}</span>
                            </div>
                          )
                        })}
                      </div>
                    )}

                    {/* Teacher Solution & Step Marking (When viewMode === 'solutions') */}
                    {viewMode === 'solutions' && (
                      <div style={{
                        marginTop: '10px',
                        marginLeft: '32px',
                        background: '#f8fafc',
                        borderLeft: '3px solid #10b981',
                        padding: '10px 14px',
                        borderRadius: '0 6px 6px 0',
                        fontSize: '13px',
                        fontFamily: 'sans-serif',
                      }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '4px' }}>
                          <span style={{ fontWeight: 700, color: '#15803d' }}>
                            Correct Answer: {q.correct_answer}
                          </span>
                        </div>
                        <div style={{ color: '#334155', whiteSpace: 'pre-line', marginBottom: '6px' }}>
                          <strong>Explanation / Derivation: </strong>
                          {q.solution_text}
                        </div>
                        {q.step_marking_scheme && (
                          <div style={{ fontSize: '12px', color: '#0369a1', background: '#f0f9ff', padding: '4px 8px', borderRadius: '4px', border: '1px solid #bae6fd' }}>
                            <strong>CBSE Step Marking: </strong>
                            {q.step_marking_scheme}
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </div>
          ))}

          {/* End of paper */}
          <div style={{ textAlign: 'center', marginTop: '30px', borderTop: '1px solid #0f172a', paddingTop: '10px', fontSize: '12px', fontFamily: 'sans-serif', color: '#64748b' }}>
            *** END OF QUESTION PAPER • STUDY CIRCLE SURAT ***
          </div>
        </div>

        {/* Modal: Convert to OMR Confirmation */}
        {showOMRConfirm && (
          <div className="modal-backdrop" onClick={() => setShowOMRConfirm(false)}>
            <div className="modal-card" style={{ maxWidth: '480px' }} onClick={(e) => e.stopPropagation()}>
              <div className="modal-header">
                <div>
                  <span className="pill pill-purple">OMR Scanner Integration</span>
                  <h3 style={{ margin: '4px 0 0' }}>Export Section A to OMR Sheet</h3>
                </div>
                <button className="icon-btn" onClick={() => setShowOMRConfirm(false)}>&times;</button>
              </div>

              <div style={{ padding: '0 20px 20px' }}>
                <p style={{ fontSize: '13px', color: '#475569', margin: '0 0 16px' }}>
                  This will extract Section A multiple-choice questions from <strong>{paper.title}</strong>, sync the official answer key, and generate an offline A4 bubble sheet for automated scanning.
                </p>

                <div className="form-group" style={{ marginBottom: '14px' }}>
                  <label style={{ display: 'block', fontSize: '13px', fontWeight: 600, marginBottom: '4px' }}>
                    Select Target Batch *
                  </label>
                  <select
                    className="input"
                    value={selectedBatchId}
                    onChange={(e) => setSelectedBatchId(Number(e.target.value))}
                    style={{ width: '100%' }}
                  >
                    {batches?.map((b) => (
                      <option key={b.id} value={b.id}>
                        {b.name} ({b.class_level}th {b.subject})
                      </option>
                    ))}
                  </select>
                </div>

                <div className="form-group" style={{ marginBottom: '20px' }}>
                  <label style={{ display: 'block', fontSize: '13px', fontWeight: 600, marginBottom: '4px' }}>
                    Sync to Exam Record *
                  </label>
                  <select
                    className="input"
                    value={selectedExamId}
                    onChange={(e) => setSelectedExamId(Number(e.target.value))}
                    style={{ width: '100%' }}
                  >
                    {exams?.map((ex) => (
                      <option key={ex.id} value={ex.id}>
                        {ex.title} ({ex.subject})
                      </option>
                    ))}
                  </select>
                </div>

                <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px' }}>
                  <button
                    type="button"
                    className="btn btn-secondary"
                    onClick={() => setShowOMRConfirm(false)}
                    disabled={converting}
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    className="btn btn-primary"
                    onClick={handleConvertToOMR}
                    disabled={converting}
                  >
                    {converting ? 'Creating OMR Sheet...' : 'Create OMR Sheet & Answer Key'}
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  )
}
