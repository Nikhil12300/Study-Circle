import { useState } from 'react'
import { api } from '../api.js'
import { useAuth } from '../auth.jsx'
import { fmtDate, Icon, Loading, useAsync } from '../ui.jsx'
import SubmitFeedbackModal from '../components/SubmitFeedbackModal.jsx'
import FacultyScorecardModal from '../components/FacultyScorecardModal.jsx'

export default function Feedback() {
  const { user, isAdmin, isSuper, branches, branchFilter } = useAuth()

  // Admin state
  const [selectedSurveyId, setSelectedSurveyId] = useState(null)
  const [selectedScorecard, setSelectedScorecard] = useState(null)
  const [showCreateSurveyModal, setShowCreateSurveyModal] = useState(false)
  const [newSurveyTitle, setNewSurveyTitle] = useState('')
  const [newSurveyTerm, setNewSurveyTerm] = useState('Term 1')
  const [newSurveyDesc, setNewSurveyDesc] = useState('')
  const [newSurveyStartDate, setNewSurveyStartDate] = useState(new Date().toISOString().split('T')[0])
  const [newSurveyEndDate, setNewSurveyEndDate] = useState('')
  const [savingSurvey, setSavingSurvey] = useState(false)

  // Student state
  const [studentActiveBatch, setStudentActiveBatch] = useState(null)
  const [studentActiveSurvey, setStudentActiveSurvey] = useState(null)

  // Fetch surveys list
  const { data: surveys, loading: surveysLoading, reload: reloadSurveys } = useAsync(async () => {
    const list = await api.get('/feedback/surveys')
    if (list?.length > 0 && !selectedSurveyId) {
      setSelectedSurveyId(list[0].id)
    }
    return list || []
  }, [])

  // Active survey
  const activeSurvey = surveys?.find((s) => s.id === (selectedSurveyId || surveys?.[0]?.id))

  // For Admin: Fetch scorecards / faculty leaderboard for active survey
  const { data: scorecards, loading: scorecardsLoading, reload: reloadScorecards } = useAsync(async () => {
    if (!isAdmin || !activeSurvey) return []
    let url = `/feedback/surveys/${activeSurvey.id}/scorecards`
    if (branchFilter) url += `?branch_id=${branchFilter}`
    return (await api.get(url)) || []
  }, [isAdmin, activeSurvey?.id, branchFilter])

  // For Faculty: Fetch personal scorecard
  const { data: facultyScorecard, loading: facultyLoading, reload: reloadFaculty } = useAsync(async () => {
    if (user?.role !== 'faculty') return null
    return await api.get('/feedback/faculty/me')
  }, [user?.role])

  // For Student: Fetch pending batches for active survey
  const { data: pendingBatches, loading: studentLoading, reload: reloadStudent } = useAsync(async () => {
    if (user?.role !== 'student' || !activeSurvey) return []
    return (await api.get(`/feedback/surveys/${activeSurvey.id}/pending`)) || []
  }, [user?.role, activeSurvey?.id])

  // Create Survey Cycle handler
  const handleCreateSurvey = async (e) => {
    e.preventDefault()
    if (!newSurveyTitle) return
    setSavingSurvey(true)
    try {
      const created = await api.post('/feedback/surveys', {
        title: newSurveyTitle.trim(),
        term: newSurveyTerm,
        description: newSurveyDesc.trim(),
        academic_year: '2026-2027',
        start_date: newSurveyStartDate,
        end_date: newSurveyEndDate || new Date(Date.now() + 30 * 86400000).toISOString().split('T')[0],
        status: 'active',
      })
      setShowCreateSurveyModal(false)
      setNewSurveyTitle('')
      setNewSurveyDesc('')
      await reloadSurveys()
      setSelectedSurveyId(created.id)
    } catch (err) {
      alert(err?.message || 'Failed to create feedback survey cycle')
    } finally {
      setSavingSurvey(false)
    }
  }

  // Toggle survey active / closed status
  const handleToggleSurveyStatus = async (survey) => {
    const nextStatus = survey.status === 'active' ? 'closed' : 'active'
    if (!confirm(`Are you sure you want to change this survey to "${nextStatus}"?`)) return
    try {
      await api.patch(`/feedback/surveys/${survey.id}`, { status: nextStatus })
      reloadSurveys()
    } catch (err) {
      alert(err?.message || 'Failed to update survey status')
    }
  }

  if (surveysLoading || (isAdmin && scorecardsLoading) || (user?.role === 'faculty' && facultyLoading)) {
    return <div className="page"><Loading label="Loading Student Feedback & Faculty Reviews..." /></div>
  }

  // -------------------------------------------------------------------------
  // FACULTY VIEW
  // -------------------------------------------------------------------------
  if (user?.role === 'faculty') {
    return (
      <div className="page">
        <div className="page-header">
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              <span className="pill pill-green">Teaching Performance</span>
              <span className="pill pill-blue">Student Feedback</span>
            </div>
            <h2>My Teaching Evaluation Scorecard</h2>
            <p className="subtitle">
              Confidential, anonymized student feedback across your assigned batches
            </p>
          </div>
        </div>

        {facultyScorecard ? (
          <div>
            {/* Top Score Summary Banner */}
            <div style={{
              background: 'linear-gradient(135deg, #0f172a 0%, #1e293b 100%)',
              color: '#ffffff',
              borderRadius: '12px',
              padding: '24px',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              marginBottom: '20px',
              boxShadow: '0 4px 14px rgba(0,0,0,0.12)',
            }}>
              <div>
                <span style={{ fontSize: '12px', color: '#94a3b8', textTransform: 'uppercase', letterSpacing: '0.05em', fontWeight: 600 }}>
                  Cumulative Evaluation Rating
                </span>
                <div style={{ display: 'flex', alignItems: 'baseline', gap: '10px', marginTop: '4px' }}>
                  <span style={{ fontSize: '42px', fontWeight: 800, color: '#f8fafc' }}>
                    {facultyScorecard.overall_score?.toFixed(2)}
                  </span>
                  <span style={{ fontSize: '20px', color: '#64748b' }}>/ 5.00</span>
                  <span className="pill pill-green" style={{ fontSize: '13px', marginLeft: '6px' }}>
                    {facultyScorecard.overall_score >= 4.5 ? '★ Exceptional Teaching' : '★ Commendable'}
                  </span>
                </div>
                <div style={{ display: 'flex', gap: '4px', marginTop: '6px' }}>
                  {[1, 2, 3, 4, 5].map((i) => (
                    <span key={i} style={{ color: i <= Math.round(facultyScorecard.overall_score) ? '#fbbf24' : '#475569', fontSize: '20px' }}>★</span>
                  ))}
                  <span style={{ marginLeft: '10px', fontSize: '13px', color: '#cbd5e1' }}>
                    Based on {facultyScorecard.total_reviews} student evaluations
                  </span>
                </div>
              </div>

              <div style={{
                background: 'rgba(255,255,255,0.08)',
                padding: '16px 20px',
                borderRadius: '10px',
                textAlign: 'center',
              }}>
                <div style={{ fontSize: '24px', fontWeight: 700, color: '#38bdf8' }}>
                  {facultyScorecard.pace_sentiment?.just_right || 0} / {facultyScorecard.total_reviews}
                </div>
                <div style={{ fontSize: '12px', color: '#94a3b8', marginTop: '4px' }}>Pace Rated &ldquo;Just Right&rdquo;</div>
              </div>
            </div>

            {/* Criteria breakdown & Pace sentiment */}
            <div style={{ display: 'grid', gridTemplateColumns: '1.2fr 0.8fr', gap: '16px', marginBottom: '22px' }}>
              <div className="card" style={{ padding: '20px' }}>
                <h4 style={{ margin: '0 0 16px', fontSize: '15px' }}>CBSE Coaching Quality Pillars</h4>
                <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
                  {[
                    { label: 'Concept Clarity & Derivations', score: facultyScorecard.concept_clarity_avg },
                    { label: 'Teaching Pace & Syllabus Coverage', score: facultyScorecard.teaching_pace_avg },
                    { label: 'Doubt Resolution & Approachability', score: facultyScorecard.doubt_solving_avg },
                    { label: 'Study Material & DPP Quality', score: facultyScorecard.material_quality_avg },
                    { label: 'Classroom Engagement & Motivation', score: facultyScorecard.discipline_engagement_avg },
                  ].map((c) => (
                    <div key={c.label}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '13px', marginBottom: '4px' }}>
                        <span style={{ fontWeight: 500, color: '#334155' }}>{c.label}</span>
                        <strong style={{ color: '#0f172a' }}>{c.score ? c.score.toFixed(2) : '5.00'}</strong>
                      </div>
                      <div style={{ width: '100%', height: '8px', background: '#e2e8f0', borderRadius: '4px', overflow: 'hidden' }}>
                        <div
                          style={{
                            width: `${Math.round(((c.score || 5) / 5) * 100)}%`,
                            height: '100%',
                            background: c.score >= 4.5 ? '#10b981' : c.score >= 4.0 ? '#3b82f6' : '#f59e0b',
                            borderRadius: '4px',
                          }}
                        />
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {/* Teaching Pace Distribution */}
              <div className="card" style={{ padding: '20px', display: 'flex', flexDirection: 'column', justifyContent: 'space-between' }}>
                <div>
                  <h4 style={{ margin: '0 0 14px', fontSize: '15px' }}>Lecture Pace Feedback</h4>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '13px' }}>
                      <span style={{ color: '#16a34a', fontWeight: 600 }}>🎯 Just Right</span>
                      <strong>{facultyScorecard.pace_sentiment?.just_right || 0} students</strong>
                    </div>
                    <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '13px' }}>
                      <span style={{ color: '#d97706', fontWeight: 600 }}>⚡ A bit too fast</span>
                      <strong>{facultyScorecard.pace_sentiment?.too_fast || 0} students</strong>
                    </div>
                    <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '13px' }}>
                      <span style={{ color: '#dc2626', fontWeight: 600 }}>🐢 A bit too slow</span>
                      <strong>{facultyScorecard.pace_sentiment?.too_slow || 0} students</strong>
                    </div>
                  </div>
                </div>

                <div style={{
                  background: '#f8fafc',
                  border: '1px solid #e2e8f0',
                  borderRadius: '6px',
                  padding: '12px',
                  fontSize: '12px',
                  color: '#64748b',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '8px',
                  marginTop: '16px',
                }}>
                  <Icon name="shield" size={18} />
                  <span>Student submissions are completely anonymous to encourage candid feedback.</span>
                </div>
              </div>
            </div>

            {/* Anonymous Student Comments */}
            <div className="card" style={{ padding: '20px' }}>
              <h4 style={{ margin: '0 0 16px', fontSize: '15px' }}>
                Student Quotes & Suggestions ({facultyScorecard.anonymous_comments?.length || 0})
              </h4>
              {(!facultyScorecard.anonymous_comments || facultyScorecard.anonymous_comments.length === 0) ? (
                <p style={{ color: '#64748b', fontStyle: 'italic', margin: 0 }}>No written comments submitted yet.</p>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
                  {facultyScorecard.anonymous_comments.map((comm, idx) => (
                    <div
                      key={idx}
                      style={{
                        background: '#f8fafc',
                        border: '1px solid #e2e8f0',
                        borderRadius: '8px',
                        padding: '12px 16px',
                      }}
                    >
                      <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '6px' }}>
                        <span className="pill pill-blue">Anonymous Student</span>
                        <span style={{ fontSize: '12px', color: '#64748b' }}>★ {comm.overall_rating?.toFixed(1)}</span>
                      </div>
                      {comm.strengths && (
                        <div style={{ fontSize: '13px', color: '#1e293b', marginBottom: comm.suggestions ? '6px' : '0' }}>
                          <strong style={{ color: '#16a34a' }}>Strengths: </strong>
                          &ldquo;{comm.strengths}&rdquo;
                        </div>
                      )}
                      {comm.suggestions && (
                        <div style={{ fontSize: '13px', color: '#1e293b' }}>
                          <strong style={{ color: '#d97706' }}>Suggestions: </strong>
                          &ldquo;{comm.suggestions}&rdquo;
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        ) : (
          <div className="card empty-state" style={{ padding: '40px', textAlign: 'center' }}>
            <p>No feedback reviews recorded yet for your batches.</p>
          </div>
        )}
      </div>
    )
  }

  // -------------------------------------------------------------------------
  // STUDENT VIEW
  // -------------------------------------------------------------------------
  if (user?.role === 'student') {
    return (
      <div className="page">
        <div className="page-header">
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              <span className="pill pill-blue">Voice of Student</span>
              <span className="pill pill-green">Confidential</span>
            </div>
            <h2>Faculty & Teaching Quality Reviews</h2>
            <p className="subtitle">
              Your honest feedback helps Study Circle faculty improve lectures, DPPs, and doubt resolution.
            </p>
          </div>
        </div>

        {/* Confidentiality Guarantee Card */}
        <div style={{
          background: '#f0fdf4',
          border: '1px solid #bbf7d0',
          borderRadius: '10px',
          padding: '16px 20px',
          marginBottom: '20px',
          display: 'flex',
          alignItems: 'center',
          gap: '14px',
        }}>
          <div style={{
            background: '#16a34a',
            color: '#fff',
            width: '36px',
            height: '36px',
            borderRadius: '50%',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            flexShrink: 0,
          }}>
            <Icon name="shield" size={20} />
          </div>
          <div>
            <strong style={{ fontSize: '14px', color: '#166534' }}>100% Student Privacy Guarantee</strong>
            <p style={{ margin: '2px 0 0', fontSize: '13px', color: '#15803d' }}>
              Teachers will never see which student submitted what score or comment. Only aggregated ratings and anonymous feedback are visible.
            </p>
          </div>
        </div>

        {activeSurvey && (
          <div className="card" style={{ padding: '20px', marginBottom: '20px' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '14px' }}>
              <div>
                <span className="pill pill-purple">{activeSurvey.term} Cycle</span>
                <h3 style={{ margin: '6px 0 2px' }}>{activeSurvey.title}</h3>
                <p style={{ margin: 0, fontSize: '13px', color: '#64748b' }}>
                  {activeSurvey.description || 'Rate your faculty for this term.'} &bull; Survey ends: <strong>{fmtDate(activeSurvey.end_date)}</strong>
                </p>
              </div>
              <span className={`pill ${activeSurvey.status === 'active' ? 'pill-green' : 'pill-red'}`}>
                {activeSurvey.status === 'active' ? 'Active Survey' : 'Closed'}
              </span>
            </div>

            <h4 style={{ margin: '20px 0 12px', fontSize: '14px' }}>Your Enrolled Batches & Faculty Reviews</h4>

            {studentLoading ? (
              <Loading label="Checking pending feedback..." />
            ) : (!pendingBatches || pendingBatches.length === 0) ? (
              <p style={{ color: '#64748b', fontStyle: 'italic' }}>No active enrolled batches found for this survey.</p>
            ) : (
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(320px, 1fr))', gap: '14px' }}>
                {pendingBatches.map((b) => (
                  <div
                    key={b.batch_id}
                    style={{
                      border: '1px solid #e2e8f0',
                      borderRadius: '8px',
                      padding: '16px',
                      background: b.is_submitted ? '#f8fafc' : '#ffffff',
                      display: 'flex',
                      flexDirection: 'column',
                      justifyContent: 'space-between',
                      boxShadow: '0 1px 3px rgba(0,0,0,0.04)',
                    }}
                  >
                    <div>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px' }}>
                        <span className="pill pill-blue">{b.class_level}th {b.subject}</span>
                        {b.is_submitted ? (
                          <span className="pill pill-green" style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
                            <Icon name="checkCircle" size={14} /> Submitted
                          </span>
                        ) : (
                          <span className="pill pill-amber">Pending Review</span>
                        )}
                      </div>
                      <h4 style={{ margin: '0 0 4px', fontSize: '15px', color: '#0f172a' }}>{b.batch_name}</h4>
                      <p style={{ margin: '0 0 12px', fontSize: '13px', color: '#64748b' }}>
                        Faculty: <strong>{b.faculty_name}</strong>
                      </p>
                    </div>

                    <div>
                      {b.is_submitted ? (
                        <div style={{ fontSize: '12px', color: '#16a34a', fontWeight: 600 }}>
                          Thank you! Your feedback has been recorded anonymously.
                        </div>
                      ) : (
                        <button
                          type="button"
                          className="btn btn-primary"
                          style={{ width: '100%', fontSize: '13px' }}
                          onClick={() => {
                            setStudentActiveBatch(b)
                            setStudentActiveSurvey(activeSurvey)
                          }}
                        >
                          ★ Rate Faculty & Teaching Quality
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {studentActiveBatch && studentActiveSurvey && (
          <SubmitFeedbackModal
            survey={studentActiveSurvey}
            batch={studentActiveBatch}
            onClose={() => {
              setStudentActiveBatch(null)
              setStudentActiveSurvey(null)
            }}
            onSuccess={() => {
              reloadStudent()
              reloadSurveys()
            }}
          />
        )}
      </div>
    )
  }

  // -------------------------------------------------------------------------
  // ADMIN VIEW (Super Admin & Branch Admin)
  // -------------------------------------------------------------------------
  const totalReviews = scorecards?.reduce((sum, sc) => sum + sc.total_reviews, 0) || 0
  const avgOverallScore = scorecards?.length
    ? (scorecards.reduce((sum, sc) => sum + sc.overall_score, 0) / scorecards.length).toFixed(2)
    : '0.00'

  return (
    <div className="page">
      <div className="page-header">
        <div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <span className="pill pill-purple">Surat Coaching Quality</span>
            <span className="pill pill-blue">Faculty Governance</span>
          </div>
          <h2>Faculty Reviews & Student Feedback</h2>
          <p className="subtitle">
            Term-wise student evaluations, faculty scorecards, and teaching performance leaderboard
          </p>
        </div>

        <div style={{ display: 'flex', gap: '10px' }}>
          <button
            type="button"
            className="btn btn-primary"
            onClick={() => setShowCreateSurveyModal(true)}
          >
            <Icon name="plus" size={16} /> New Feedback Cycle
          </button>
        </div>
      </div>

      {/* Survey Selector & KPI Stat Cards */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '14px', marginBottom: '20px' }}>
        {/* Survey Selection Card */}
        <div className="card" style={{ padding: '16px' }}>
          <div style={{ fontSize: '12px', color: '#64748b', fontWeight: 600, textTransform: 'uppercase' }}>
            Active Survey Drive
          </div>
          <select
            className="input"
            value={selectedSurveyId || ''}
            onChange={(e) => setSelectedSurveyId(Number(e.target.value))}
            style={{ width: '100%', marginTop: '8px', fontWeight: 600 }}
          >
            {surveys?.map((s) => (
              <option key={s.id} value={s.id}>
                {s.title} ({s.status.toUpperCase()})
              </option>
            ))}
          </select>
          {activeSurvey && (
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: '10px' }}>
              <span className={`pill ${activeSurvey.status === 'active' ? 'pill-green' : 'pill-red'}`}>
                {activeSurvey.status}
              </span>
              <button
                type="button"
                className="btn btn-secondary"
                style={{ fontSize: '11px', padding: '2px 8px' }}
                onClick={() => handleToggleSurveyStatus(activeSurvey)}
              >
                {activeSurvey.status === 'active' ? 'Close Survey' : 'Reactivate'}
              </button>
            </div>
          )}
        </div>

        {/* Total Reviews Card */}
        <div className="card" style={{ padding: '16px' }}>
          <div style={{ fontSize: '12px', color: '#64748b', fontWeight: 600, textTransform: 'uppercase' }}>
            Student Reviews
          </div>
          <div style={{ fontSize: '28px', fontWeight: 700, color: '#0f172a', marginTop: '4px' }}>
            {totalReviews}
          </div>
          <div style={{ fontSize: '12px', color: '#64748b', marginTop: '4px' }}>
            Across {scorecards?.length || 0} evaluated faculty members
          </div>
        </div>

        {/* Average Rating KPI */}
        <div className="card" style={{ padding: '16px' }}>
          <div style={{ fontSize: '12px', color: '#64748b', fontWeight: 600, textTransform: 'uppercase' }}>
            Institute Average Rating
          </div>
          <div style={{ display: 'flex', alignItems: 'baseline', gap: '6px', marginTop: '4px' }}>
            <span style={{ fontSize: '28px', fontWeight: 700, color: '#0f172a' }}>{avgOverallScore}</span>
            <span style={{ fontSize: '14px', color: '#64748b' }}>/ 5.00</span>
          </div>
          <div style={{ fontSize: '12px', color: '#16a34a', fontWeight: 600, marginTop: '4px' }}>
            ★ High Quality Benchmark (≥ 4.50 target)
          </div>
        </div>

        {/* Dates & Timeline */}
        <div className="card" style={{ padding: '16px' }}>
          <div style={{ fontSize: '12px', color: '#64748b', fontWeight: 600, textTransform: 'uppercase' }}>
            Survey Timeline
          </div>
          <div style={{ fontSize: '14px', fontWeight: 600, color: '#0f172a', marginTop: '6px' }}>
            {activeSurvey ? `${fmtDate(activeSurvey.start_date)} — ${fmtDate(activeSurvey.end_date)}` : 'N/A'}
          </div>
          <div style={{ fontSize: '12px', color: '#64748b', marginTop: '4px' }}>
            Academic Term: <strong>{activeSurvey?.term || 'Term 1'}</strong>
          </div>
        </div>
      </div>

      {/* Faculty Leaderboard & Performance Table */}
      <div className="card" style={{ overflow: 'hidden' }}>
        <div style={{ padding: '16px 20px', borderBottom: '1px solid #e2e8f0', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <div>
            <h3 style={{ margin: 0, fontSize: '16px' }}>Faculty Teaching Performance Leaderboard</h3>
            <p style={{ margin: '2px 0 0', fontSize: '13px', color: '#64748b' }}>
              Ranked by weighted average across Concept Clarity, Pace, Doubt Resolution, DPPs & Engagement
            </p>
          </div>
          <span className="pill pill-blue">{scorecards?.length || 0} Faculty Members</span>
        </div>

        {(!scorecards || scorecards.length === 0) ? (
          <div className="empty-state" style={{ padding: '40px', textAlign: 'center' }}>
            <p>No student feedback submissions recorded yet for this survey.</p>
          </div>
        ) : (
          <div className="table-responsive">
            <table className="table">
              <thead>
                <tr>
                  <th style={{ width: '60px' }}>Rank</th>
                  <th>Faculty & Subject</th>
                  <th>Campus</th>
                  <th>Batches</th>
                  <th>Reviews</th>
                  <th>Overall Score</th>
                  <th>Criteria Breakdown</th>
                  <th>Pace Satisfaction</th>
                  <th style={{ textAlign: 'right' }}>Actions</th>
                </tr>
              </thead>
              <tbody>
                {scorecards.map((sc, idx) => {
                  const rank = idx + 1
                  const rankBadge = rank === 1 ? '🥇' : rank === 2 ? '🥈' : rank === 3 ? '🥉' : `#${rank}`
                  const totalPace = Object.values(sc.pace_sentiment || {}).reduce((a, b) => a + b, 0)
                  const justRightPct = totalPace > 0 ? Math.round(((sc.pace_sentiment?.just_right || 0) / totalPace) * 100) : 100

                  return (
                    <tr key={sc.faculty_id}>
                      <td style={{ fontWeight: 700, fontSize: '15px' }}>
                        {rankBadge}
                      </td>
                      <td>
                        <strong>{sc.faculty_name}</strong>
                        <div style={{ fontSize: '12px', color: '#64748b' }}>{sc.subject}</div>
                      </td>
                      <td>
                        <span className="pill pill-purple">{sc.branch_name}</span>
                      </td>
                      <td>
                        <div style={{ fontSize: '12px', color: '#334155', maxWidth: '200px' }}>
                          {sc.batches?.join(', ') || 'General'}
                        </div>
                      </td>
                      <td>
                        <strong>{sc.total_reviews}</strong>
                      </td>
                      <td>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                          <span style={{ fontSize: '16px', fontWeight: 700, color: '#0f172a' }}>
                            {sc.overall_score?.toFixed(2)}
                          </span>
                          <span style={{ color: '#f59e0b', fontSize: '14px' }}>★</span>
                          <span className={`pill ${sc.overall_score >= 4.5 ? 'pill-green' : 'pill-blue'}`} style={{ fontSize: '11px' }}>
                            {sc.overall_score >= 4.5 ? 'Top Rated' : 'Very Good'}
                          </span>
                        </div>
                      </td>
                      <td>
                        <div style={{ display: 'flex', gap: '6px', fontSize: '11px' }}>
                          <span title="Concept Clarity" style={{ background: '#f1f5f9', padding: '2px 5px', borderRadius: '4px' }}>
                            💡 {sc.concept_clarity_avg?.toFixed(1)}
                          </span>
                          <span title="Doubt Resolution" style={{ background: '#f1f5f9', padding: '2px 5px', borderRadius: '4px' }}>
                            ❓ {sc.doubt_solving_avg?.toFixed(1)}
                          </span>
                          <span title="Material & DPPs" style={{ background: '#f1f5f9', padding: '2px 5px', borderRadius: '4px' }}>
                            📄 {sc.material_quality_avg?.toFixed(1)}
                          </span>
                        </div>
                      </td>
                      <td>
                        <span className="pill pill-green">
                          {justRightPct}% Just Right
                        </span>
                      </td>
                      <td style={{ textAlign: 'right' }}>
                        <button
                          type="button"
                          className="btn btn-secondary"
                          style={{ fontSize: '12px', padding: '4px 10px' }}
                          onClick={() => setSelectedScorecard(sc)}
                        >
                          Full Scorecard
                        </button>
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Modal: Full Scorecard Details */}
      {selectedScorecard && (
        <FacultyScorecardModal
          scorecard={selectedScorecard}
          onClose={() => setSelectedScorecard(null)}
        />
      )}

      {/* Modal: Create Feedback Survey Cycle */}
      {showCreateSurveyModal && (
        <div className="modal-backdrop" onClick={() => setShowCreateSurveyModal(false)}>
          <div className="modal-card" style={{ maxWidth: '520px' }} onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <div>
                <span className="pill pill-purple">Quality Governance</span>
                <h3 style={{ margin: '4px 0 0' }}>Launch Feedback Survey Cycle</h3>
              </div>
              <button className="icon-btn" onClick={() => setShowCreateSurveyModal(false)}>&times;</button>
            </div>

            <form onSubmit={handleCreateSurvey} style={{ padding: '0 20px 20px' }}>
              <div className="form-group" style={{ marginBottom: '14px' }}>
                <label style={{ display: 'block', fontSize: '13px', fontWeight: 600, marginBottom: '4px' }}>
                  Survey Title *
                </label>
                <input
                  type="text"
                  className="input"
                  value={newSurveyTitle}
                  onChange={(e) => setNewSurveyTitle(e.target.value)}
                  placeholder="e.g. Term 2 Faculty & Teaching Quality Review 2026-27"
                  required
                  style={{ width: '100%' }}
                />
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px', marginBottom: '14px' }}>
                <div className="form-group">
                  <label style={{ display: 'block', fontSize: '13px', fontWeight: 600, marginBottom: '4px' }}>
                    Term / Cycle *
                  </label>
                  <select
                    className="input"
                    value={newSurveyTerm}
                    onChange={(e) => setNewSurveyTerm(e.target.value)}
                    style={{ width: '100%' }}
                  >
                    <option value="Term 1">Term 1</option>
                    <option value="Mid-Term">Mid-Term</option>
                    <option value="Term 2">Term 2</option>
                    <option value="Pre-Board">Pre-Board</option>
                    <option value="Annual">Annual Review</option>
                  </select>
                </div>

                <div className="form-group">
                  <label style={{ display: 'block', fontSize: '13px', fontWeight: 600, marginBottom: '4px' }}>
                    Academic Year
                  </label>
                  <input
                    type="text"
                    className="input"
                    value="2026-2027"
                    disabled
                    style={{ width: '100%', background: '#f8fafc' }}
                  />
                </div>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px', marginBottom: '14px' }}>
                <div className="form-group">
                  <label style={{ display: 'block', fontSize: '13px', fontWeight: 600, marginBottom: '4px' }}>
                    Start Date *
                  </label>
                  <input
                    type="date"
                    className="input"
                    value={newSurveyStartDate}
                    onChange={(e) => setNewSurveyStartDate(e.target.value)}
                    required
                    style={{ width: '100%' }}
                  />
                </div>

                <div className="form-group">
                  <label style={{ display: 'block', fontSize: '13px', fontWeight: 600, marginBottom: '4px' }}>
                    End Date *
                  </label>
                  <input
                    type="date"
                    className="input"
                    value={newSurveyEndDate}
                    onChange={(e) => setNewSurveyEndDate(e.target.value)}
                    required
                    style={{ width: '100%' }}
                  />
                </div>
              </div>

              <div className="form-group" style={{ marginBottom: '20px' }}>
                <label style={{ display: 'block', fontSize: '13px', fontWeight: 600, marginBottom: '4px' }}>
                  Student Instructions / Description
                </label>
                <textarea
                  rows={2}
                  className="input"
                  value={newSurveyDesc}
                  onChange={(e) => setNewSurveyDesc(e.target.value)}
                  placeholder="Confidential student evaluation of teaching clarity, pace, doubt resolution, and study material..."
                  style={{ width: '100%', resize: 'vertical' }}
                />
              </div>

              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px' }}>
                <button
                  type="button"
                  className="btn btn-secondary"
                  onClick={() => setShowCreateSurveyModal(false)}
                  disabled={savingSurvey}
                >
                  Cancel
                </button>
                <button type="submit" className="btn btn-primary" disabled={savingSurvey}>
                  {savingSurvey ? 'Launching Survey...' : 'Launch Survey Drive'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  )
}
