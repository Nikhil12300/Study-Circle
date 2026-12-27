import { useState, useMemo } from 'react'
import { api } from '../api.js'
import { useAuth } from '../auth.jsx'
import { fmtDate, Icon, Loading, useAsync } from '../ui.jsx'
import GeneratePaperModal from '../components/GeneratePaperModal.jsx'
import PrintablePaperModal from '../components/PrintablePaperModal.jsx'

export default function Papers() {
  const { user, isAdmin, isSuper, branches, branchFilter } = useAuth()

  // Main Page Tabs: 'papers' or 'bank'
  const [activeTab, setActiveTab] = useState('papers')

  // Filters for Papers
  const [classFilter, setClassFilter] = useState('all')
  const [subjectFilter, setSubjectFilter] = useState('all')
  const [searchQuery, setSearchQuery] = useState('')

  // Filters for Question Bank
  const [bankClassFilter, setBankClassFilter] = useState('all')
  const [bankSubjectFilter, setBankSubjectFilter] = useState('all')
  const [bankTypeFilter, setBankTypeFilter] = useState('all')
  const [bankSearch, setBankSearch] = useState('')
  const [expandedQuestionId, setExpandedQuestionId] = useState(null)

  // Modals
  const [showGenerateModal, setShowGenerateModal] = useState(false)
  const [selectedPaper, setSelectedPaper] = useState(null)

  // Fetch papers
  const { data: papers, loading: papersLoading, reload: reloadPapers } = useAsync(async () => {
    let url = '/papers'
    if (branchFilter) url += `?branch_id=${branchFilter}`
    return (await api.get(url)) || []
  }, [branchFilter])

  // Fetch batches and exams for OMR conversion
  const { data: batches } = useAsync(async () => {
    return (await api.get('/batches')) || []
  }, [])

  const { data: exams } = useAsync(async () => {
    return (await api.get('/exams')) || []
  }, [])

  // Sample question bank count
  const { data: questionBank } = useAsync(async () => {
    return (await api.get('/papers/bank/sample')) || []
  }, [])

  const handleDeletePaper = async (paperId) => {
    if (!confirm('Are you sure you want to delete this question paper?')) return
    try {
      await api.delete(`/papers/${paperId}`)
      await reloadPapers()
    } catch (err) {
      alert(err?.message || 'Failed to delete question paper')
    }
  }

  const handleDuplicatePaper = async (paper) => {
    const title = prompt('Enter title for duplicated paper:', `Copy of ${paper.title}`)
    if (!title) return
    try {
      await api.post(`/papers/${paper.id}/duplicate?new_title=${encodeURIComponent(title)}`)
      await reloadPapers()
    } catch (err) {
      alert(err?.message || 'Failed to duplicate paper')
    }
  }

  const filteredPapers = (papers || []).filter((p) => {
    if (classFilter !== 'all' && p.class_level !== classFilter) return false
    if (subjectFilter !== 'all' && p.subject.toLowerCase() !== subjectFilter.toLowerCase()) return false
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase()
      return p.title.toLowerCase().includes(q) || p.chapters_covered.toLowerCase().includes(q)
    }
    return true
  })

  const filteredBankQuestions = useMemo(() => {
    return (questionBank || []).filter((q) => {
      if (bankClassFilter !== 'all' && q.class_level !== bankClassFilter) return false
      if (bankSubjectFilter !== 'all' && q.subject.toLowerCase() !== bankSubjectFilter.toLowerCase()) return false
      if (bankTypeFilter !== 'all' && q.question_type !== bankTypeFilter) return false
      if (bankSearch.trim()) {
        const s = bankSearch.toLowerCase()
        return (
          q.question_text.toLowerCase().includes(s) ||
          q.chapter_title.toLowerCase().includes(s)
        )
      }
      return true
    })
  }, [questionBank, bankClassFilter, bankSubjectFilter, bankTypeFilter, bankSearch])

  if (papersLoading) {
    return <div className="page"><Loading label="Loading CBSE Question Papers & Assessment Engine..." /></div>
  }

  return (
    <div className="page">
      <div className="page-header">
        <div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <span className="pill pill-purple">AI Assessment Studio</span>
            <span className="pill pill-blue">CBSE Blueprint Generator</span>
          </div>
          <h2>CBSE Question Paper & Blueprint Studio</h2>
          <p className="subtitle">
            Generate balanced chapter tests, periodic assessments, and board theory papers with step marking schemes.
          </p>
        </div>

        <button
          type="button"
          className="btn btn-primary"
          onClick={() => setShowGenerateModal(true)}
        >
          <Icon name="plus" size={16} /> Generate CBSE Paper
        </button>
      </div>

      {/* Main Tab Bar */}
      <div style={{ display: 'flex', gap: '8px', borderBottom: '1px solid var(--border)', paddingBottom: '12px', marginBottom: '20px' }}>
        <button
          type="button"
          className={`btn ${activeTab === 'papers' ? 'btn-primary' : 'btn-secondary'}`}
          onClick={() => setActiveTab('papers')}
          style={{ fontSize: '13px', padding: '6px 14px' }}
        >
          📑 Examination Papers Bank ({papers?.length || 0})
        </button>
        <button
          type="button"
          className={`btn ${activeTab === 'bank' ? 'btn-primary' : 'btn-secondary'}`}
          onClick={() => setActiveTab('bank')}
          style={{ fontSize: '13px', padding: '6px 14px' }}
        >
          📚 CBSE Question Repository ({questionBank?.length || 0})
        </button>
      </div>

      {/* Tab 1: Examination Papers */}
      {activeTab === 'papers' && (
        <>
          {/* KPI Stats Row */}
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '14px', marginBottom: '20px' }}>
            <div className="card" style={{ padding: '16px' }}>
              <div style={{ fontSize: '12px', color: '#64748b', fontWeight: 600, textTransform: 'uppercase' }}>
                Generated Papers
              </div>
              <div style={{ fontSize: '28px', fontWeight: 700, color: '#0f172a', marginTop: '4px' }}>
                {papers?.length || 0}
              </div>
              <div style={{ fontSize: '12px', color: '#64748b', marginTop: '4px' }}>
                Physics, Maths, Chemistry, Bio & Accounts
              </div>
            </div>

            <div className="card" style={{ padding: '16px' }}>
              <div style={{ fontSize: '12px', color: '#64748b', fontWeight: 600, textTransform: 'uppercase' }}>
                CBSE Question Bank
              </div>
              <div style={{ fontSize: '28px', fontWeight: 700, color: '#2563eb', marginTop: '4px' }}>
                {questionBank?.length || 0}
              </div>
              <div style={{ fontSize: '12px', color: '#64748b', marginTop: '4px' }}>
                Curated Exemplar & Board Questions
              </div>
            </div>

            <div className="card" style={{ padding: '16px' }}>
              <div style={{ fontSize: '12px', color: '#64748b', fontWeight: 600, textTransform: 'uppercase' }}>
                Exam Batches Mapped
              </div>
              <div style={{ fontSize: '28px', fontWeight: 700, color: '#059669', marginTop: '4px' }}>
                {batches?.length || 0}
              </div>
              <div style={{ fontSize: '12px', color: '#64748b', marginTop: '4px' }}>
                Ready for OMR Bubble Sheet Conversion
              </div>
            </div>
          </div>

          {/* Filters Bar */}
          <div style={{ display: 'flex', gap: '12px', marginBottom: '16px', flexWrap: 'wrap', alignItems: 'center' }}>
            <div style={{ flex: 1, minWidth: '240px' }}>
              <div style={{ position: 'relative' }}>
                <input
                  type="text"
                  className="input"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search paper by title or chapters..."
                  style={{ width: '100%', paddingLeft: '32px', fontSize: '13px' }}
                />
                <span style={{ position: 'absolute', left: '10px', top: '8px', color: '#94a3b8' }}>
                  <Icon name="search" size={16} />
                </span>
              </div>
            </div>

            <div style={{ display: 'flex', gap: '10px' }}>
              <select
                className="input"
                value={classFilter}
                onChange={(e) => setClassFilter(e.target.value)}
                style={{ fontSize: '13px', padding: '6px 12px' }}
              >
                <option value="all">All Classes (9th–12th)</option>
                <option value="9">Class 9th</option>
                <option value="10">Class 10th</option>
                <option value="11">Class 11th</option>
                <option value="12">Class 12th</option>
              </select>

              <select
                className="input"
                value={subjectFilter}
                onChange={(e) => setSubjectFilter(e.target.value)}
                style={{ fontSize: '13px', padding: '6px 12px' }}
              >
                <option value="all">All Subjects</option>
                <option value="Physics">Physics</option>
                <option value="Mathematics">Mathematics</option>
                <option value="Chemistry">Chemistry</option>
                <option value="Accountancy">Accountancy</option>
                <option value="Biology">Biology</option>
                <option value="Science">Science</option>
              </select>
            </div>
          </div>

          {/* Papers Table */}
          <div className="card" style={{ overflow: 'hidden' }}>
            <div style={{ padding: '16px 20px', borderBottom: '1px solid #e2e8f0', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <h3 style={{ margin: 0, fontSize: '15px' }}>Generated Examination Papers ({filteredPapers.length})</h3>
              <span className="pill pill-purple">Official Study Circle Assessment Bank</span>
            </div>

            {filteredPapers.length === 0 ? (
              <div className="empty-state" style={{ padding: '40px', textAlign: 'center' }}>
                <p>No question papers found matching your filters.</p>
              </div>
            ) : (
              <div className="table-responsive">
                <table className="table">
                  <thead>
                    <tr>
                      <th>Paper Title</th>
                      <th>Grade & Subject</th>
                      <th>Campus</th>
                      <th>Marks & Duration</th>
                      <th>Sections Breakdown</th>
                      <th>Difficulty</th>
                      <th style={{ textAlign: 'right' }}>Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredPapers.map((paper) => (
                      <tr key={paper.id}>
                        <td>
                          <strong>{paper.title}</strong>
                          <div style={{ fontSize: '12px', color: '#64748b' }}>
                            {paper.chapters_covered} &bull; Created: {fmtDate(paper.created_at)}
                          </div>
                        </td>
                        <td>
                          <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                            <span className="pill pill-purple">{paper.class_level}th</span>
                            <strong>{paper.subject}</strong>
                          </div>
                        </td>
                        <td>
                          <span className="pill pill-blue">{paper.branch_name}</span>
                        </td>
                        <td>
                          <strong>{paper.total_marks} Marks</strong>
                          <div style={{ fontSize: '12px', color: '#64748b' }}>{paper.duration_minutes} Mins</div>
                        </td>
                        <td>
                          <div style={{ display: 'flex', gap: '4px', flexWrap: 'wrap' }}>
                            {paper.sections?.map((s) => (
                              <span
                                key={s.section_name}
                                style={{
                                  background: '#f1f5f9',
                                  fontSize: '11px',
                                  padding: '2px 6px',
                                  borderRadius: '4px',
                                  fontWeight: 600,
                                }}
                              >
                                {s.section_name}: {s.questions?.length}Q ({s.total_section_marks}M)
                              </span>
                            ))}
                          </div>
                        </td>
                        <td>
                          <span className={`pill ${paper.difficulty === 'rigorous_exemplar' ? 'pill-red' : paper.difficulty === 'standard_board' ? 'pill-blue' : 'pill-green'}`}>
                            {paper.difficulty === 'rigorous_exemplar' ? 'Exemplar' : paper.difficulty === 'standard_board' ? 'Board' : 'Foundational'}
                          </span>
                        </td>
                        <td style={{ textAlign: 'right' }}>
                          <div style={{ display: 'inline-flex', gap: '6px' }}>
                            <button
                              type="button"
                              className="btn btn-primary"
                              style={{ fontSize: '12px', padding: '4px 10px' }}
                              onClick={() => setSelectedPaper(paper)}
                              title="Print Paper or View Teacher Key"
                            >
                              🖨️ Print / Key
                            </button>
                            <button
                              type="button"
                              className="btn btn-secondary"
                              style={{ fontSize: '12px', padding: '4px 8px' }}
                              onClick={() => handleDuplicatePaper(paper)}
                              title="Duplicate Paper"
                            >
                              📋 Clone
                            </button>
                            <button
                              type="button"
                              className="btn btn-secondary"
                              style={{ fontSize: '12px', padding: '4px 8px', color: '#dc2626' }}
                              onClick={() => handleDeletePaper(paper.id)}
                              title="Delete Paper"
                            >
                              ✕
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </>
      )}

      {/* Tab 2: CBSE Question Repository Browser */}
      {activeTab === 'bank' && (
        <div>
          {/* Question Bank Filters */}
          <div style={{ display: 'flex', gap: '12px', marginBottom: '16px', flexWrap: 'wrap', alignItems: 'center' }}>
            <div style={{ flex: 1, minWidth: '240px' }}>
              <div style={{ position: 'relative' }}>
                <input
                  type="text"
                  className="input"
                  value={bankSearch}
                  onChange={(e) => setBankSearch(e.target.value)}
                  placeholder="Search repository questions or topics..."
                  style={{ width: '100%', paddingLeft: '32px', fontSize: '13px' }}
                />
                <span style={{ position: 'absolute', left: '10px', top: '8px', color: '#94a3b8' }}>
                  <Icon name="search" size={16} />
                </span>
              </div>
            </div>

            <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap' }}>
              <select
                className="input"
                value={bankClassFilter}
                onChange={(e) => setBankClassFilter(e.target.value)}
                style={{ fontSize: '13px', padding: '6px 12px' }}
              >
                <option value="all">All Classes</option>
                <option value="9">Class 9th</option>
                <option value="10">Class 10th</option>
                <option value="11">Class 11th</option>
                <option value="12">Class 12th</option>
              </select>

              <select
                className="input"
                value={bankSubjectFilter}
                onChange={(e) => setBankSubjectFilter(e.target.value)}
                style={{ fontSize: '13px', padding: '6px 12px' }}
              >
                <option value="all">All Subjects</option>
                <option value="Physics">Physics</option>
                <option value="Mathematics">Mathematics</option>
                <option value="Chemistry">Chemistry</option>
                <option value="Accountancy">Accountancy</option>
                <option value="Science">Science</option>
              </select>

              <select
                className="input"
                value={bankTypeFilter}
                onChange={(e) => setBankTypeFilter(e.target.value)}
                style={{ fontSize: '13px', padding: '6px 12px' }}
              >
                <option value="all">All Question Types</option>
                <option value="mcq">MCQ (1 Mark)</option>
                <option value="assertion_reason">Assertion-Reason (1 Mark)</option>
                <option value="vsa">Very Short Answer (2 Marks)</option>
                <option value="sa">Short Answer (3 Marks)</option>
                <option value="case_study">Case Study (4 Marks)</option>
                <option value="la">Long Answer (5 Marks)</option>
              </select>
            </div>
          </div>

          {/* Question Cards Grid */}
          <div style={{ display: 'grid', gap: '12px' }}>
            {filteredBankQuestions.length === 0 ? (
              <div className="card" style={{ padding: '30px', textAlign: 'center' }}>
                <p>No questions found in repository matching filters.</p>
              </div>
            ) : (
              filteredBankQuestions.map((q) => {
                const isExpanded = expandedQuestionId === q.id
                return (
                  <div
                    key={q.id}
                    className="card"
                    style={{
                      padding: '16px',
                      borderLeft: `4px solid ${
                        q.marks === 1 ? '#3b82f6' : q.marks === 2 ? '#10b981' : q.marks === 3 ? '#f59e0b' : '#8b5cf6'
                      }`,
                    }}
                  >
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px' }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                        <span className="pill pill-purple">Class {q.class_level}th</span>
                        <strong style={{ fontSize: '13px', color: '#1e293b' }}>{q.subject}</strong>
                        <span style={{ fontSize: '12px', color: '#64748b' }}>
                          • Ch {q.chapter_number}: {q.chapter_title}
                        </span>
                      </div>

                      <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                        <span className="pill pill-blue">{q.marks} Mark{q.marks > 1 ? 's' : ''}</span>
                        <span className="pill pill-green" style={{ textTransform: 'uppercase', fontSize: '10px' }}>
                          {q.question_type.replace('_', ' ')}
                        </span>
                      </div>
                    </div>

                    <div style={{ fontSize: '14px', lineHeight: 1.5, color: '#0f172a', fontWeight: 600, whiteSpace: 'pre-wrap' }}>
                      {q.question_text}
                    </div>

                    {/* MCQ Options */}
                    {q.options && q.options.length > 0 && (
                      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '6px', marginTop: '10px' }}>
                        {q.options.map((opt, oIdx) => {
                          const letter = String.fromCharCode(65 + oIdx)
                          return (
                            <div
                              key={oIdx}
                              style={{
                                background: '#f8fafc',
                                border: '1px solid #e2e8f0',
                                padding: '6px 10px',
                                borderRadius: '4px',
                                fontSize: '12px',
                              }}
                            >
                              <strong>({letter})</strong> {opt}
                            </div>
                          )
                        })}
                      </div>
                    )}

                    {/* Expand Solution & Rubric */}
                    <div style={{ marginTop: '12px', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                      <button
                        type="button"
                        className="btn btn-secondary"
                        style={{ fontSize: '11px', padding: '4px 8px' }}
                        onClick={() => setExpandedQuestionId(isExpanded ? null : q.id)}
                      >
                        {isExpanded ? '▲ Hide Solution & Step Marking' : '▼ View CBSE Marking Scheme & Solution'}
                      </button>
                      <span style={{ fontSize: '11px', color: '#64748b' }}>Source: {q.source}</span>
                    </div>

                    {isExpanded && (
                      <div
                        style={{
                          marginTop: '10px',
                          padding: '12px',
                          background: '#ecfdf5',
                          border: '1px solid #a7f3d0',
                          borderRadius: '6px',
                          fontSize: '12px',
                          color: '#065f46',
                        }}
                      >
                        <div style={{ fontWeight: 750, marginBottom: '4px' }}>
                          Correct Answer / Value: <strong>{q.correct_answer}</strong>
                        </div>
                        <div style={{ marginBottom: '6px' }}>
                          <strong>Teacher Solution:</strong>
                          <div style={{ marginTop: '2px', whiteSpace: 'pre-wrap' }}>{q.solution_text}</div>
                        </div>
                        {q.step_marking_scheme && (
                          <div style={{ borderTop: '1px dashed #6ee7b7', paddingTop: '6px', marginTop: '6px' }}>
                            <strong>CBSE Step Marking Rubric:</strong>
                            <div style={{ fontStyle: 'italic', marginTop: '2px' }}>{q.step_marking_scheme}</div>
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                )
              })
            )}
          </div>
        </div>
      )}

      {/* Modal: Generate Paper */}
      {showGenerateModal && (
        <GeneratePaperModal
          onClose={() => setShowGenerateModal(false)}
          onSuccess={() => reloadPapers()}
        />
      )}

      {/* Modal: Printable Paper & Teacher Solutions */}
      {selectedPaper && (
        <PrintablePaperModal
          paper={selectedPaper}
          batches={batches || []}
          exams={exams || []}
          onClose={() => setSelectedPaper(null)}
          onConvertedToOMR={() => reloadPapers()}
        />
      )}
    </div>
  )
}
