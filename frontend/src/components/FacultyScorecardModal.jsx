import { Icon } from '../ui.jsx'

export default function FacultyScorecardModal({ scorecard, onClose }) {
  if (!scorecard) return null

  const criteria = [
    { label: 'Concept Clarity & Derivations', score: scorecard.concept_clarity_avg },
    { label: 'Teaching Pace & Syllabus Coverage', score: scorecard.teaching_pace_avg },
    { label: 'Doubt Resolution & Approachability', score: scorecard.doubt_solving_avg },
    { label: 'Study Material & DPP Quality', score: scorecard.material_quality_avg },
    { label: 'Classroom Engagement & Motivation', score: scorecard.discipline_engagement_avg },
  ]

  const totalSentiment = Object.values(scorecard.pace_sentiment || {}).reduce((a, b) => a + b, 0)
  const justRightPct = totalSentiment > 0 ? Math.round(((scorecard.pace_sentiment?.just_right || 0) / totalSentiment) * 100) : 100
  const tooFastPct = totalSentiment > 0 ? Math.round(((scorecard.pace_sentiment?.too_fast || 0) / totalSentiment) * 100) : 0
  const tooSlowPct = totalSentiment > 0 ? Math.round(((scorecard.pace_sentiment?.too_slow || 0) / totalSentiment) * 100) : 0

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-card" style={{ maxWidth: '750px', width: '95%', maxHeight: '90vh', overflowY: 'auto' }} onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              <span className="pill pill-green">Verified Feedback Report</span>
              <span className="pill pill-blue">{scorecard.branch_name} Campus</span>
              <span className="pill pill-purple">{scorecard.subject}</span>
            </div>
            <h3 style={{ margin: '6px 0 2px' }}>{scorecard.faculty_name}</h3>
            <p style={{ margin: 0, fontSize: '13px', color: '#64748b' }}>
              Batches: {scorecard.batches?.join(', ') || 'General'} &bull; <strong>{scorecard.total_reviews} Student Evaluations</strong>
            </p>
          </div>
          <button className="icon-btn" onClick={onClose}>&times;</button>
        </div>

        <div style={{ padding: '0 20px 24px' }}>
          {/* Top Score Banner */}
          <div style={{
            background: 'linear-gradient(135deg, #1e293b 0%, #0f172a 100%)',
            color: '#ffffff',
            borderRadius: '12px',
            padding: '20px',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            marginBottom: '20px',
            boxShadow: '0 4px 12px rgba(0,0,0,0.1)',
          }}>
            <div>
              <span style={{ fontSize: '12px', color: '#94a3b8', textTransform: 'uppercase', letterSpacing: '0.05em', fontWeight: 600 }}>
                Faculty Performance Score
              </span>
              <div style={{ display: 'flex', alignItems: 'baseline', gap: '10px', marginTop: '4px' }}>
                <span style={{ fontSize: '38px', fontWeight: 800, color: '#f8fafc' }}>
                  {scorecard.overall_score?.toFixed(2)}
                </span>
                <span style={{ fontSize: '18px', color: '#64748b' }}>/ 5.00</span>
                <span style={{
                  background: scorecard.overall_score >= 4.5 ? '#065f46' : '#1e3a8a',
                  color: scorecard.overall_score >= 4.5 ? '#34d399' : '#93c5fd',
                  padding: '4px 10px',
                  borderRadius: '16px',
                  fontSize: '12px',
                  fontWeight: 600,
                  marginLeft: '8px',
                }}>
                  {scorecard.overall_score >= 4.5 ? '★ Top Tier Faculty' : '★ Highly Rated'}
                </span>
              </div>
              <div style={{ display: 'flex', gap: '4px', marginTop: '6px' }}>
                {[1, 2, 3, 4, 5].map((i) => (
                  <span key={i} style={{ color: i <= Math.round(scorecard.overall_score) ? '#fbbf24' : '#475569', fontSize: '18px' }}>
                    ★
                  </span>
                ))}
                <span style={{ marginLeft: '8px', fontSize: '12px', color: '#cbd5e1' }}>
                  Based on {scorecard.total_reviews} anonymous CBSE student responses
                </span>
              </div>
            </div>

            {/* Quick Pace Sentiment Pill */}
            <div style={{
              background: 'rgba(255,255,255,0.08)',
              padding: '12px 16px',
              borderRadius: '8px',
              textAlign: 'center',
            }}>
              <div style={{ fontSize: '22px', fontWeight: 700, color: '#38bdf8' }}>{justRightPct}%</div>
              <div style={{ fontSize: '11px', color: '#94a3b8', marginTop: '2px' }}>Pace Sentiment: Just Right</div>
            </div>
          </div>

          {/* Criteria Breakdown & Pace Distribution */}
          <div style={{ display: 'grid', gridTemplateColumns: '1.2fr 0.8fr', gap: '16px', marginBottom: '22px' }}>
            {/* Criteria Breakdown */}
            <div style={{
              background: '#f8fafc',
              border: '1px solid #e2e8f0',
              borderRadius: '10px',
              padding: '16px',
            }}>
              <h4 style={{ margin: '0 0 14px', fontSize: '14px', color: '#1e293b' }}>
                Criteria-wise Performance
              </h4>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
                {criteria.map((c) => {
                  const pct = Math.round(((c.score || 0) / 5) * 100)
                  return (
                    <div key={c.label}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '12px', marginBottom: '4px' }}>
                        <span style={{ fontWeight: 500, color: '#334155' }}>{c.label}</span>
                        <strong style={{ color: '#0f172a' }}>{c.score ? c.score.toFixed(2) : '5.00'}</strong>
                      </div>
                      <div style={{ width: '100%', height: '8px', background: '#e2e8f0', borderRadius: '4px', overflow: 'hidden' }}>
                        <div
                          style={{
                            width: `${pct}%`,
                            height: '100%',
                            background: c.score >= 4.5 ? '#10b981' : c.score >= 4.0 ? '#3b82f6' : '#f59e0b',
                            borderRadius: '4px',
                            transition: 'width 0.4s ease',
                          }}
                        />
                      </div>
                    </div>
                  )
                })}
              </div>
            </div>

            {/* Lecture Pace Sentiment Box */}
            <div style={{
              background: '#f8fafc',
              border: '1px solid #e2e8f0',
              borderRadius: '10px',
              padding: '16px',
              display: 'flex',
              flexDirection: 'column',
              justifyContent: 'space-between',
            }}>
              <div>
                <h4 style={{ margin: '0 0 12px', fontSize: '14px', color: '#1e293b' }}>
                  Teaching Pace Sentiment
                </h4>
                <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', fontSize: '12px' }}>
                    <span style={{ color: '#16a34a', fontWeight: 600 }}>🎯 Just Right</span>
                    <span>{justRightPct}% ({scorecard.pace_sentiment?.just_right || 0})</span>
                  </div>
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', fontSize: '12px' }}>
                    <span style={{ color: '#d97706', fontWeight: 600 }}>⚡ A bit too fast</span>
                    <span>{tooFastPct}% ({scorecard.pace_sentiment?.too_fast || 0})</span>
                  </div>
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', fontSize: '12px' }}>
                    <span style={{ color: '#dc2626', fontWeight: 600 }}>🐢 A bit too slow</span>
                    <span>{tooSlowPct}% ({scorecard.pace_sentiment?.too_slow || 0})</span>
                  </div>
                </div>
              </div>

              {/* Anonymity Security Notice */}
              <div style={{
                background: '#ffffff',
                border: '1px solid #cbd5e1',
                borderRadius: '6px',
                padding: '10px',
                marginTop: '12px',
                fontSize: '11px',
                color: '#64748b',
                display: 'flex',
                alignItems: 'center',
                gap: '8px',
              }}>
                <Icon name="shield" size={16} />
                <span>Student privacy protected. Individual respondents remain anonymous.</span>
              </div>
            </div>
          </div>

          {/* Anonymous Student Comments */}
          <div>
            <h4 style={{ margin: '0 0 12px', fontSize: '14px', color: '#1e293b' }}>
              Student Feedback & Verbatim Suggestions ({scorecard.anonymous_comments?.length || 0})
            </h4>

            {(!scorecard.anonymous_comments || scorecard.anonymous_comments.length === 0) ? (
              <p style={{ color: '#64748b', fontSize: '13px', fontStyle: 'italic' }}>
                No qualitative comments written yet.
              </p>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                {scorecard.anonymous_comments.map((comm, idx) => (
                  <div
                    key={idx}
                    style={{
                      background: '#ffffff',
                      border: '1px solid #e2e8f0',
                      borderRadius: '8px',
                      padding: '12px 14px',
                      boxShadow: '0 1px 2px rgba(0,0,0,0.03)',
                    }}
                  >
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px' }}>
                      <span className="pill pill-blue">Anonymous Student</span>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '12px', color: '#64748b' }}>
                        <span>★ {comm.overall_rating?.toFixed(1)}</span>
                        <span>&bull;</span>
                        <span className="pill pill-green" style={{ fontSize: '11px' }}>{comm.pace_feedback?.replace('_', ' ')}</span>
                      </div>
                    </div>

                    {comm.strengths && (
                      <div style={{ fontSize: '13px', color: '#1e293b', marginBottom: comm.suggestions ? '6px' : '0' }}>
                        <strong style={{ color: '#15803d' }}>Strengths: </strong>
                        &ldquo;{comm.strengths}&rdquo;
                      </div>
                    )}
                    {comm.suggestions && (
                      <div style={{ fontSize: '13px', color: '#1e293b' }}>
                        <strong style={{ color: '#b45309' }}>Suggestions: </strong>
                        &ldquo;{comm.suggestions}&rdquo;
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  )
}
