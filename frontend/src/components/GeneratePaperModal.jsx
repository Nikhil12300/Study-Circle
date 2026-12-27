import { useState, useMemo } from 'react'
import { api } from '../api.js'
import { Icon } from '../ui.jsx'
import { ACADEMIC_OFFERINGS } from '../academicConfig.js'

const MARKS_PRESETS = [
  { marks: 25, duration: 45, label: '25 Marks • Chapter Unit Test', desc: '5 MCQs, 3 VSA, 3 SA, 1 LA' },
  { marks: 40, duration: 90, label: '40 Marks • Periodic / Mid-Term Test', desc: '8 MCQs, 4 VSA, 3 SA, 2 LA, 1 Case Study' },
  { marks: 70, duration: 180, label: '70 Marks • CBSE Board Theory (Physics/Chem/Bio)', desc: '16 MCQs, 5 VSA, 7 SA, 2 Case Studies, 3 LA' },
  { marks: 80, duration: 180, label: '80 Marks • CBSE Board Theory (Maths/Accounts)', desc: '20 MCQs, 5 VSA, 6 SA, 4 LA, 3 Case Studies' },
]

const DEFAULT_CUSTOM_SECTIONS = [
  { section_name: 'Section A', section_title: 'Multiple Choice Questions (MCQ)', question_type: 'mcq', marks_per_question: 1, question_count: 5 },
  { section_name: 'Section B', section_title: 'Very Short Answer (VSA)', question_type: 'vsa', marks_per_question: 2, question_count: 3 },
  { section_name: 'Section C', section_title: 'Short Answer (SA)', question_type: 'sa', marks_per_question: 3, question_count: 3 },
  { section_name: 'Section D', section_title: 'Long Answer (LA / Derivations)', question_type: 'la', marks_per_question: 5, question_count: 1 },
]

export default function GeneratePaperModal({ onClose, onSuccess }) {
  const [mode, setMode] = useState('presets') // 'presets' or 'custom'
  const [title, setTitle] = useState('')
  const [classLevel, setClassLevel] = useState('12')
  const [subject, setSubject] = useState('Physics')
  const [totalMarks, setTotalMarks] = useState(40)
  const [duration, setDuration] = useState(90)
  const [difficulty, setDifficulty] = useState('standard_board')
  const [chapterNumbers, setChapterNumbers] = useState('1, 2')
  const [customSections, setCustomSections] = useState(DEFAULT_CUSTOM_SECTIONS)
  const [generating, setGenerating] = useState(false)
  const [error, setError] = useState('')

  const handlePresetSelect = (preset) => {
    setTotalMarks(preset.marks)
    setDuration(preset.duration)
  }

  // Calculate live custom blueprint totals
  const customTotalMarks = useMemo(() => {
    return customSections.reduce((sum, s) => sum + (Number(s.marks_per_question) || 0) * (Number(s.question_count) || 0), 0)
  }, [customSections])

  const customTotalQuestions = useMemo(() => {
    return customSections.reduce((sum, s) => sum + (Number(s.question_count) || 0), 0)
  }, [customSections])

  const handleSectionChange = (idx, field, val) => {
    const updated = [...customSections]
    updated[idx] = { ...updated[idx], [field]: val }
    setCustomSections(updated)
  }

  const handleAddSection = () => {
    const nextLetter = String.fromCharCode(65 + customSections.length) // A, B, C, D, E...
    setCustomSections([
      ...customSections,
      {
        section_name: `Section ${nextLetter}`,
        section_title: 'Integrated / Numerical Problems',
        question_type: 'sa',
        marks_per_question: 3,
        question_count: 2,
      },
    ])
  }

  const handleRemoveSection = (idx) => {
    if (customSections.length <= 1) return
    setCustomSections(customSections.filter((_, i) => i !== idx))
  }

  const handleGenerate = async (e) => {
    e.preventDefault()
    if (!title.trim()) {
      setError('Please enter a paper title.')
      return
    }
    setError('')
    setGenerating(true)

    const chList = chapterNumbers
      .split(',')
      .map((c) => parseInt(c.trim()))
      .filter((n) => !isNaN(n))

    const payload = {
      title: title.trim(),
      subject,
      class_level: classLevel,
      chapter_numbers: chList,
      total_marks: mode === 'custom' ? customTotalMarks : totalMarks,
      duration_minutes: duration,
      difficulty,
    }

    if (mode === 'custom') {
      payload.custom_blueprint = customSections.map((s) => ({
        section_name: s.section_name,
        section_title: s.section_title,
        question_type: s.question_type,
        marks_per_question: Number(s.marks_per_question),
        question_count: Number(s.question_count),
      }))
    }

    try {
      await api.post('/papers/generate', payload)
      onSuccess?.()
      onClose()
    } catch (err) {
      setError(err?.message || 'Failed to generate question paper')
      setGenerating(false)
    }
  }

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div
        className="modal-card"
        style={{ maxWidth: '680px', width: '95%', maxHeight: '90vh', overflowY: 'auto' }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="modal-header">
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              <span className="pill pill-purple">AI CBSE Paper Engine</span>
              <span className="pill pill-blue">Blueprint Aligned</span>
            </div>
            <h3 style={{ margin: '6px 0 2px' }}>Generate CBSE Question Paper & Blueprint</h3>
            <p style={{ margin: 0, fontSize: '13px', color: '#64748b' }}>
              Custom section blueprint synthesis with step marking rubrics and official solutions.
            </p>
          </div>
          <button className="icon-btn" onClick={onClose}>&times;</button>
        </div>

        {error && <div className="banner banner-error" style={{ margin: '16px' }}>{error}</div>}

        <form onSubmit={handleGenerate} style={{ padding: '0 20px 20px' }}>
          {/* Mode Selector Tabs */}
          <div style={{ display: 'flex', gap: '8px', marginBottom: '16px', borderBottom: '1px solid #e2e8f0', paddingBottom: '12px' }}>
            <button
              type="button"
              className={`btn ${mode === 'presets' ? 'btn-primary' : 'btn-secondary'}`}
              style={{ fontSize: '13px', padding: '6px 14px' }}
              onClick={() => setMode('presets')}
            >
              📋 CBSE Standard Presets
            </button>
            <button
              type="button"
              className={`btn ${mode === 'custom' ? 'btn-primary' : 'btn-secondary'}`}
              style={{ fontSize: '13px', padding: '6px 14px' }}
              onClick={() => setMode('custom')}
            >
              ⚙️ Interactive Blueprint Builder
            </button>
          </div>

          {/* Mode 1: Standard Presets */}
          {mode === 'presets' && (
            <div style={{ marginBottom: '18px' }}>
              <label style={{ display: 'block', fontSize: '13px', fontWeight: 750, marginBottom: '8px', color: '#1e293b' }}>
                Select CBSE Examination Format
              </label>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                {MARKS_PRESETS.map((p) => {
                  const sel = totalMarks === p.marks
                  return (
                    <button
                      key={p.marks}
                      type="button"
                      onClick={() => handlePresetSelect(p)}
                      style={{
                        padding: '10px 14px',
                        borderRadius: '8px',
                        border: `1.5px solid ${sel ? '#2563eb' : '#e2e8f0'}`,
                        background: sel ? '#eff6ff' : '#ffffff',
                        textAlign: 'left',
                        cursor: 'pointer',
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'center',
                        transition: 'all 0.15s ease',
                      }}
                    >
                      <div>
                        <div style={{ fontSize: '13px', fontWeight: 650, color: sel ? '#1e40af' : '#1e293b' }}>
                          {p.label}
                        </div>
                        <div style={{ fontSize: '11px', color: sel ? '#3b82f6' : '#64748b', marginTop: '2px' }}>
                          {p.desc}
                        </div>
                      </div>
                      <span className={`pill ${sel ? 'pill-blue' : 'pill-purple'}`} style={{ fontSize: '11px' }}>
                        {p.duration} Mins
                      </span>
                    </button>
                  )
                })}
              </div>
            </div>
          )}

          {/* Mode 2: Interactive Blueprint Builder */}
          {mode === 'custom' && (
            <div style={{ marginBottom: '18px' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px' }}>
                <label style={{ fontSize: '13px', fontWeight: 750, color: '#1e293b', margin: 0 }}>
                  Customize Sections & Question Weightings
                </label>
                <button
                  type="button"
                  className="btn btn-secondary"
                  style={{ padding: '4px 8px', fontSize: '11px' }}
                  onClick={handleAddSection}
                >
                  + Add Section
                </button>
              </div>

              {/* Live Tally Bar */}
              <div
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  background: '#f8fafc',
                  border: '1px solid #cbd5e1',
                  borderRadius: '6px',
                  padding: '8px 12px',
                  marginBottom: '12px',
                  fontSize: '12px',
                }}
              >
                <div>
                  Total Marks: <strong style={{ color: '#2563eb', fontSize: '14px' }}>{customTotalMarks}</strong>
                </div>
                <div>
                  Questions: <strong>{customTotalQuestions}</strong>
                </div>
                <div>
                  Sections: <strong>{customSections.length}</strong>
                </div>
              </div>

              {/* Section Rows */}
              <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                {customSections.map((sec, idx) => (
                  <div
                    key={idx}
                    style={{
                      background: '#ffffff',
                      border: '1px solid #e2e8f0',
                      borderRadius: '6px',
                      padding: '10px 12px',
                    }}
                  >
                    <div style={{ display: 'grid', gridTemplateColumns: '1.2fr 1.5fr 1fr 1fr 30px', gap: '8px', alignItems: 'center' }}>
                      <div>
                        <input
                          type="text"
                          value={sec.section_name}
                          onChange={(e) => handleSectionChange(idx, 'section_name', e.target.value)}
                          placeholder="e.g. Section A"
                          style={{ width: '100%', fontSize: '12px', fontWeight: 700, padding: '4px 6px' }}
                        />
                      </div>

                      <div>
                        <input
                          type="text"
                          value={sec.section_title}
                          onChange={(e) => handleSectionChange(idx, 'section_title', e.target.value)}
                          placeholder="Title / Description"
                          style={{ width: '100%', fontSize: '12px', padding: '4px 6px' }}
                        />
                      </div>

                      <div>
                        <div style={{ fontSize: '10px', color: '#64748b' }}>Marks/Q</div>
                        <input
                          type="number"
                          min="1"
                          max="10"
                          value={sec.marks_per_question}
                          onChange={(e) => handleSectionChange(idx, 'marks_per_question', e.target.value)}
                          style={{ width: '100%', fontSize: '12px', padding: '4px 6px' }}
                        />
                      </div>

                      <div>
                        <div style={{ fontSize: '10px', color: '#64748b' }}>Count</div>
                        <input
                          type="number"
                          min="1"
                          max="30"
                          value={sec.question_count}
                          onChange={(e) => handleSectionChange(idx, 'question_count', e.target.value)}
                          style={{ width: '100%', fontSize: '12px', padding: '4px 6px' }}
                        />
                      </div>

                      <div style={{ textAlign: 'center' }}>
                        {customSections.length > 1 && (
                          <button
                            type="button"
                            onClick={() => handleRemoveSection(idx)}
                            style={{ border: 'none', background: 'transparent', color: '#dc2626', cursor: 'pointer', fontSize: '16px' }}
                            title="Remove Section"
                          >
                            &times;
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Paper Title */}
          <div className="form-group" style={{ marginBottom: '14px' }}>
            <label style={{ display: 'block', fontSize: '13px', fontWeight: 600, marginBottom: '4px', color: '#334155' }}>
              Paper Title *
            </label>
            <input
              type="text"
              className="input"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g. CBSE Class 12 Physics - Electric Charges & Fields Chapter Assessment"
              required
              style={{ width: '100%', fontSize: '13px' }}
            />
          </div>

          {/* Grade & Subject */}
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px', marginBottom: '14px' }}>
            <div className="form-group">
              <label style={{ display: 'block', fontSize: '13px', fontWeight: 600, marginBottom: '4px', color: '#334155' }}>
                Class Level *
              </label>
              <select
                className="input"
                value={classLevel}
                onChange={(e) => setClassLevel(e.target.value)}
                style={{ width: '100%', fontSize: '13px' }}
              >
                <option value="9">Class 9th</option>
                <option value="10">Class 10th</option>
                <option value="11">Class 11th</option>
                <option value="12">Class 12th</option>
              </select>
            </div>

            <div className="form-group">
              <label style={{ display: 'block', fontSize: '13px', fontWeight: 600, marginBottom: '4px', color: '#334155' }}>
                Subject *
              </label>
              <select
                className="input"
                value={subject}
                onChange={(e) => setSubject(e.target.value)}
                style={{ width: '100%', fontSize: '13px' }}
              >
                {classLevel === '9' || classLevel === '10' ? (
                  <optgroup label="Class 9th & 10th Subjects">
                    {ACADEMIC_OFFERINGS.secondary.subjects.map((s) => (
                      <option key={s} value={s}>{s}</option>
                    ))}
                  </optgroup>
                ) : (
                  <>
                    <optgroup label="Class 11th & 12th Science">
                      {ACADEMIC_OFFERINGS.science.subjects.map((s) => (
                        <option key={`sci-${s}`} value={s}>{s}</option>
                      ))}
                    </optgroup>
                    <optgroup label="Class 11th & 12th Commerce">
                      {ACADEMIC_OFFERINGS.commerce.subjects.map((s) => (
                        <option key={`comm-${s}`} value={s}>{s}</option>
                      ))}
                    </optgroup>
                  </>
                )}
              </select>
            </div>
          </div>

          {/* Chapters & Difficulty & Duration */}
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: '12px', marginBottom: '20px' }}>
            <div className="form-group">
              <label style={{ display: 'block', fontSize: '13px', fontWeight: 600, marginBottom: '4px', color: '#334155' }}>
                NCERT Chapters
              </label>
              <input
                type="text"
                className="input"
                value={chapterNumbers}
                onChange={(e) => setChapterNumbers(e.target.value)}
                placeholder="e.g. 1, 2"
                style={{ width: '100%', fontSize: '13px' }}
              />
              <span style={{ fontSize: '10px', color: '#64748b' }}>Comma separated</span>
            </div>

            <div className="form-group">
              <label style={{ display: 'block', fontSize: '13px', fontWeight: 600, marginBottom: '4px', color: '#334155' }}>
                Duration (Mins)
              </label>
              <input
                type="number"
                min="15"
                max="240"
                className="input"
                value={duration}
                onChange={(e) => setDuration(Number(e.target.value))}
                style={{ width: '100%', fontSize: '13px' }}
              />
            </div>

            <div className="form-group">
              <label style={{ display: 'block', fontSize: '13px', fontWeight: 600, marginBottom: '4px', color: '#334155' }}>
                Difficulty
              </label>
              <select
                className="input"
                value={difficulty}
                onChange={(e) => setDifficulty(e.target.value)}
                style={{ width: '100%', fontSize: '13px' }}
              >
                <option value="standard_board">Standard CBSE Board</option>
                <option value="easy_foundational">Easy Revision</option>
                <option value="rigorous_exemplar">Exemplar Rigorous</option>
              </select>
            </div>
          </div>

          {/* Modal Actions */}
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px' }}>
            <button type="button" className="btn btn-secondary" onClick={onClose} disabled={generating}>
              Cancel
            </button>
            <button type="submit" className="btn btn-primary" disabled={generating}>
              {generating ? 'Generating Blueprint & Key...' : '⚡ Generate CBSE Paper & Marking Key'}
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}
