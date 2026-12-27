import { useState } from 'react'
import { api } from '../api.js'
import { Avatar, Badge, Icon, Modal, ProgressBar, StatCard, fmtDate } from '../ui.jsx'

export function OMRDetailModal({ sheet, onOpenScanner, onOpenPrintable, onClose, onReload }) {
  const [activeTab, setActiveTab] = useState('students') // 'students' | 'analysis'

  const submissions = sheet?.submissions || []
  const itemAnalysis = sheet?.item_analysis || []
  const maxPossible = sheet?.max_possible_marks || (sheet?.num_questions * sheet?.correct_marks)

  // Rank submissions descending
  const rankedSubs = [...submissions].sort((a, b) => b.total_score - a.total_score)

  const handleExportCSV = () => {
    window.open(`${api.baseUrl || 'http://localhost:8000'}/api/omr/${sheet.id}/export-csv`, '_blank')
  }

  // Calculate pass percentage (>= 33%)
  const passedCount = submissions.filter((s) => s.percentage >= 33.0).length
  const passPct = submissions.length > 0 ? Math.round((passedCount / submissions.length) * 100) : 0

  return (
    <Modal
      title={
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
          <span>{sheet.title}</span>
          <span className="badge badge-neutral" style={{ fontSize: '0.72rem' }}>
            Class {sheet.class_level} • {sheet.subject}
          </span>
          <span className="badge badge-ok" style={{ fontSize: '0.72rem' }}>
            +{sheet.correct_marks} / -{sheet.negative_marks}M
          </span>
        </div>
      }
      onClose={onClose}
    >
      <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
        {/* KPI Strip */}
        <div className="kpi-grid" style={{ marginBottom: 0 }}>
          <StatCard
            label="Evaluated Sheets"
            value={`${sheet.evaluated_count} / ${sheet.total_students}`}
            icon="checkCircle"
            iconColor="green"
            trend={`${sheet.num_questions} Questions`}
            trendTone="ok"
          />
          <StatCard
            label="Batch Average"
            value={`${sheet.batch_average_score} / ${maxPossible}`}
            icon="award"
            iconColor="blue"
            trend={`${maxPossible > 0 ? Math.round((sheet.batch_average_score / maxPossible) * 100) : 0}% mean score`}
            trendTone="ok"
          />
          <StatCard
            label="Top Batch Score"
            value={`${sheet.batch_highest_score} / ${maxPossible}`}
            icon="trendingUp"
            iconColor="green"
            trend={rankedSubs[0] ? rankedSubs[0].student_name : 'No submissions'}
            trendTone="ok"
          />
          <StatCard
            label="Pass Rate (≥33%)"
            value={`${passPct}%`}
            icon="award"
            iconColor={passPct >= 75 ? 'green' : 'amber'}
            trend={`${passedCount} of ${submissions.length} passed`}
            trendTone={passPct >= 75 ? 'ok' : 'bad'}
          />
        </div>

        {/* Action Header */}
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '8px' }}>
          <div style={{ display: 'flex', gap: '6px' }}>
            <button
              type="button"
              onClick={() => setActiveTab('students')}
              className={`filter-btn ${activeTab === 'students' ? 'active' : ''}`}
              style={{
                padding: '6px 14px',
                fontSize: '0.84rem',
                fontWeight: 600,
                border: 'none',
                borderRadius: 'var(--radius)',
                background: activeTab === 'students' ? 'var(--panel-alt)' : 'transparent',
                color: activeTab === 'students' ? 'var(--brand-blue)' : 'var(--text-soft)',
                cursor: 'pointer',
              }}
            >
              Student Rank List ({submissions.length})
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('analysis')}
              className={`filter-btn ${activeTab === 'analysis' ? 'active' : ''}`}
              style={{
                padding: '6px 14px',
                fontSize: '0.84rem',
                fontWeight: 600,
                border: 'none',
                borderRadius: 'var(--radius)',
                background: activeTab === 'analysis' ? 'var(--panel-alt)' : 'transparent',
                color: activeTab === 'analysis' ? 'var(--brand-blue)' : 'var(--text-soft)',
                cursor: 'pointer',
              }}
            >
              Question Item Analysis ({sheet.num_questions} Qs)
            </button>
          </div>

          <div style={{ display: 'flex', gap: '8px' }}>
            <button
              type="button"
              className="btn btn-secondary"
              onClick={handleExportCSV}
              style={{ fontSize: '0.8rem', padding: '6px 12px', display: 'inline-flex', alignItems: 'center', gap: '6px' }}
            >
              <Icon name="chart" size={14} />
              <span>Export CSV</span>
            </button>

            <button
              type="button"
              className="btn btn-secondary"
              onClick={onOpenPrintable}
              style={{ fontSize: '0.8rem', padding: '6px 12px', display: 'inline-flex', alignItems: 'center', gap: '6px' }}
            >
              <Icon name="printer" size={14} />
              <span>Print Blank Sheets</span>
            </button>

            <button
              type="button"
              className="btn btn-primary"
              onClick={onOpenScanner}
              style={{ fontSize: '0.8rem', padding: '6px 12px', display: 'inline-flex', alignItems: 'center', gap: '6px' }}
            >
              <Icon name="check" size={14} />
              <span>Scan / Grade Sheets</span>
            </button>
          </div>
        </div>

        {/* Tab 1: Student Rank List */}
        {activeTab === 'students' && (
          <div style={{ maxHeight: '340px', overflowY: 'auto', border: '1px solid var(--line)', borderRadius: 'var(--radius)' }}>
            <table className="table" style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.86rem' }}>
              <thead>
                <tr style={{ background: 'var(--surface-alt)', borderBottom: '1px solid var(--line)', textAlign: 'left' }}>
                  <th style={{ padding: '8px 10px', width: '50px' }}>Rank</th>
                  <th style={{ padding: '8px 10px' }}>Student</th>
                  <th style={{ padding: '8px 10px', textAlign: 'center' }}>Correct</th>
                  <th style={{ padding: '8px 10px', textAlign: 'center' }}>Incorrect</th>
                  <th style={{ padding: '8px 10px', textAlign: 'center' }}>Unattempted</th>
                  <th style={{ padding: '8px 10px', textAlign: 'right' }}>Raw Score</th>
                  <th style={{ padding: '8px 10px', textAlign: 'right' }}>%</th>
                </tr>
              </thead>
              <tbody>
                {rankedSubs.length === 0 ? (
                  <tr>
                    <td colSpan={7} style={{ padding: '24px', textAlign: 'center', color: 'var(--text-soft)' }}>
                      No students evaluated yet. Click "Scan / Grade Sheets" to begin grading.
                    </td>
                  </tr>
                ) : (
                  rankedSubs.map((sub, idx) => (
                    <tr key={sub.id} style={{ borderBottom: '1px solid var(--line)' }}>
                      <td style={{ padding: '8px 10px', fontWeight: 700, color: idx < 3 ? 'var(--brand-blue)' : 'inherit' }}>
                        #{idx + 1}
                      </td>
                      <td style={{ padding: '8px 10px' }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                          <Avatar name={sub.student_name} size={22} />
                          <div>
                            <div style={{ fontWeight: 650 }}>{sub.student_name}</div>
                            <div className="muted" style={{ fontSize: '0.74rem' }}>{sub.admission_no}</div>
                          </div>
                        </div>
                      </td>
                      <td style={{ padding: '8px 10px', textAlign: 'center', color: 'var(--ok)', fontWeight: 600 }}>
                        {sub.correct_count}
                      </td>
                      <td style={{ padding: '8px 10px', textAlign: 'center', color: 'var(--bad)', fontWeight: 600 }}>
                        {sub.incorrect_count}
                      </td>
                      <td style={{ padding: '8px 10px', textAlign: 'center', color: 'var(--text-soft)' }}>
                        {sub.unattempted_count}
                      </td>
                      <td style={{ padding: '8px 10px', textAlign: 'right', fontWeight: 700 }}>
                        {sub.total_score} / {maxPossible}
                      </td>
                      <td style={{ padding: '8px 10px', textAlign: 'right' }}>
                        <span className={`badge ${sub.percentage >= 75 ? 'badge-ok' : sub.percentage >= 33 ? 'badge-neutral' : 'badge-bad'}`}>
                          {sub.percentage}%
                        </span>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        )}

        {/* Tab 2: Question Item-Level Analysis */}
        {activeTab === 'analysis' && (
          <div style={{ maxHeight: '340px', overflowY: 'auto', border: '1px solid var(--line)', borderRadius: 'var(--radius)' }}>
            <table className="table" style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.84rem' }}>
              <thead>
                <tr style={{ background: 'var(--surface-alt)', borderBottom: '1px solid var(--line)', textAlign: 'left' }}>
                  <th style={{ padding: '8px 10px', width: '45px' }}>Q#</th>
                  <th style={{ padding: '8px 10px', textAlign: 'center' }}>Key</th>
                  <th style={{ padding: '8px 10px', textAlign: 'center' }}>Attempts</th>
                  <th style={{ padding: '8px 10px', width: '160px' }}>Batch Accuracy</th>
                  <th style={{ padding: '8px 10px' }}>Option Distribution (A / B / C / D)</th>
                  <th style={{ padding: '8px 10px', textAlign: 'right' }}>Faculty Insight</th>
                </tr>
              </thead>
              <tbody>
                {itemAnalysis.map((item) => {
                  const isTricky = item.accuracy_percentage < 50 && item.total_attempts > 0
                  return (
                    <tr
                      key={item.question_num}
                      style={{
                        borderBottom: '1px solid var(--line)',
                        background: isTricky ? 'rgba(239, 68, 68, 0.04)' : 'transparent',
                      }}
                    >
                      <td style={{ padding: '8px 10px', fontWeight: 700 }}>
                        Q{item.question_num}
                      </td>
                      <td style={{ padding: '8px 10px', textAlign: 'center' }}>
                        <span className="badge badge-ok" style={{ fontWeight: 800 }}>
                          {item.correct_option || '-'}
                        </span>
                      </td>
                      <td style={{ padding: '8px 10px', textAlign: 'center' }}>
                        {item.total_attempts} / {submissions.length}
                      </td>
                      <td style={{ padding: '8px 10px' }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                          <span style={{ minWidth: '40px', fontWeight: 600, fontSize: '0.78rem' }}>
                            {item.accuracy_percentage}%
                          </span>
                          <div style={{ flex: 1 }}>
                            <ProgressBar
                              value={item.accuracy_percentage}
                              color={item.accuracy_percentage >= 70 ? 'green' : item.accuracy_percentage >= 50 ? 'blue' : 'rose'}
                            />
                          </div>
                        </div>
                      </td>
                      <td style={{ padding: '8px 10px' }}>
                        <div style={{ display: 'flex', gap: '10px', fontSize: '0.76rem' }}>
                          {['A', 'B', 'C', 'D'].map((opt) => (
                            <span
                              key={opt}
                              style={{
                                color: opt === item.correct_option ? 'var(--ok)' : 'var(--text-soft)',
                                fontWeight: opt === item.correct_option ? 700 : 400,
                              }}
                            >
                              {opt}: {item.option_distribution[opt] || 0}
                            </span>
                          ))}
                        </div>
                      </td>
                      <td style={{ padding: '8px 10px', textAlign: 'right' }}>
                        {isTricky ? (
                          <span className="badge badge-bad" style={{ fontSize: '0.7rem' }}>
                            ⚠️ Tricky (Re-teach)
                          </span>
                        ) : item.accuracy_percentage >= 80 ? (
                          <span className="badge badge-ok" style={{ fontSize: '0.7rem' }}>
                            ✓ Well Understood
                          </span>
                        ) : (
                          <span className="badge badge-neutral" style={{ fontSize: '0.7rem' }}>
                            Average
                          </span>
                        )}
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </Modal>
  )
}
