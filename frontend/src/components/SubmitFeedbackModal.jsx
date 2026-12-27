import { useState } from 'react'
import { api } from '../api.js'
import { Icon } from '../ui.jsx'

const CRITERIA_LIST = [
  {
    key: 'concept_clarity',
    label: 'Concept Clarity & Derivations',
    desc: 'Explains foundational theory, CBSE formulas, and numerical derivations clearly.',
  },
  {
    key: 'teaching_pace',
    label: 'Teaching Pace & Syllabus Coverage',
    desc: 'Speed of lectures matches the CBSE roadmap without rushing chapters.',
  },
  {
    key: 'doubt_solving',
    label: 'Doubt Resolution & Approachability',
    desc: 'Patiently solves doubts in class and encourages student questions.',
  },
  {
    key: 'material_quality',
    label: 'Study Material, DPPs & Worksheets',
    desc: 'Quality and relevance of homework sheets, PYQs, and revision notes.',
  },
  {
    key: 'discipline_engagement',
    label: 'Classroom Engagement & Motivation',
    desc: 'Keeps students attentive, engaged, and motivated for board exams.',
  },
]

function StarRating({ value, onChange }) {
  return (
    <div style={{ display: 'inline-flex', gap: '4px' }}>
      {[1, 2, 3, 4, 5].map((star) => {
        const active = star <= value
        return (
          <button
            key={star}
            type="button"
            onClick={() => onChange(star)}
            style={{
              background: 'none',
              border: 'none',
              cursor: 'pointer',
              padding: '2px',
              color: active ? '#f59e0b' : '#cbd5e1',
              display: 'flex',
              alignItems: 'center',
            }}
            title={`${star} Star${star > 1 ? 's' : ''}`}
          >
            <svg width="22" height="22" viewBox="0 0 24 24" fill={active ? 'currentColor' : 'none'} stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M12 2l3.09 6.26L22 9.27l-5 4.87 1.18 6.88L12 17.77l-6.18 3.25L7 14.14 2 9.27l6.91-1.01L12 2z" />
            </svg>
          </button>
        )
      })}
    </div>
  )
}

export default function SubmitFeedbackModal({ survey, batch, onClose, onSuccess }) {
  const [ratings, setRatings] = useState({
    concept_clarity: 5,
    teaching_pace: 5,
    doubt_solving: 5,
    material_quality: 5,
    discipline_engagement: 5,
  })
  const [paceFeedback, setPaceFeedback] = useState('just_right')
  const [strengths, setStrengths] = useState('')
  const [suggestions, setSuggestions] = useState('')
  const [isAnonymous, setIsAnonymous] = useState(true)
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState('')

  const overallScore = (
    Object.values(ratings).reduce((a, b) => a + b, 0) / 5.0
  ).toFixed(1)

  const handleRatingChange = (key, val) => {
    setRatings((prev) => ({ ...prev, [key]: val }))
  }

  const handleSubmit = async (e) => {
    e.preventDefault()
    setError('')
    setSubmitting(true)

    try {
      await api.post('/feedback', {
        survey_id: survey.id,
        batch_id: batch.batch_id,
        concept_clarity: ratings.concept_clarity,
        teaching_pace: ratings.teaching_pace,
        doubt_solving: ratings.doubt_solving,
        material_quality: ratings.material_quality,
        discipline_engagement: ratings.discipline_engagement,
        pace_feedback: paceFeedback,
        strengths: strengths.trim(),
        suggestions: suggestions.trim(),
        is_anonymous: isAnonymous,
      })
      onSuccess?.()
      onClose()
    } catch (err) {
      setError(err?.message || 'Failed to submit feedback')
      setSubmitting(false)
    }
  }

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-card" style={{ maxWidth: '680px', width: '95%' }} onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              <span className="pill pill-blue">Student Review</span>
              <span className="pill pill-purple">{batch.class_level}th {batch.subject}</span>
            </div>
            <h3 style={{ margin: '6px 0 2px' }}>Faculty Evaluation</h3>
            <p style={{ margin: 0, fontSize: '13px', color: '#64748b' }}>
              Batch: <strong>{batch.batch_name}</strong> &bull; Faculty: <strong>{batch.faculty_name}</strong>
            </p>
          </div>
          <button className="icon-btn" onClick={onClose}>&times;</button>
        </div>

        {error && <div className="banner banner-error" style={{ margin: '16px' }}>{error}</div>}

        <form onSubmit={handleSubmit} style={{ padding: '0 20px 20px' }}>
          {/* Anonymity Banner */}
          <div style={{
            background: '#f0fdf4',
            border: '1px solid #bbf7d0',
            borderRadius: '8px',
            padding: '12px 14px',
            marginBottom: '18px',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: '12px',
          }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
              <div style={{
                background: '#16a34a',
                color: '#fff',
                width: '32px',
                height: '32px',
                borderRadius: '50%',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
              }}>
                <Icon name="shield" size={18} />
              </div>
              <div>
                <strong style={{ fontSize: '13px', color: '#166534' }}>100% Confidential & Anonymous</strong>
                <p style={{ margin: 0, fontSize: '12px', color: '#15803d' }}>
                  Your subject teacher will never see your name or admission number.
                </p>
              </div>
            </div>
            <label style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '12px', color: '#166534', cursor: 'pointer' }}>
              <input
                type="checkbox"
                checked={isAnonymous}
                onChange={(e) => setIsAnonymous(e.target.checked)}
              />
              Keep Anonymous
            </label>
          </div>

          {/* Overall Live Score Preview */}
          <div style={{
            background: '#f8fafc',
            border: '1px solid #e2e8f0',
            borderRadius: '8px',
            padding: '12px 16px',
            marginBottom: '20px',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
          }}>
            <div>
              <span style={{ fontSize: '12px', color: '#64748b', fontWeight: 600, textTransform: 'uppercase' }}>
                Overall Teaching Rating
              </span>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginTop: '2px' }}>
                <span style={{ fontSize: '26px', fontWeight: 700, color: '#0f172a' }}>{overallScore}</span>
                <span style={{ fontSize: '14px', color: '#64748b' }}>/ 5.0</span>
                <span className="pill pill-green">
                  {overallScore >= 4.5 ? 'Exceptional' : overallScore >= 4.0 ? 'Very Good' : overallScore >= 3.0 ? 'Satisfactory' : 'Needs Focus'}
                </span>
              </div>
            </div>
            <div style={{ display: 'flex', gap: '2px' }}>
              {[1, 2, 3, 4, 5].map((i) => (
                <span key={i} style={{ color: i <= Math.round(overallScore) ? '#f59e0b' : '#cbd5e1', fontSize: '20px' }}>★</span>
              ))}
            </div>
          </div>

          {/* Rating Criteria Matrix */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: '14px', marginBottom: '22px' }}>
            {CRITERIA_LIST.map((crit) => (
              <div
                key={crit.key}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  padding: '10px 14px',
                  borderRadius: '6px',
                  background: '#ffffff',
                  border: '1px solid #f1f5f9',
                }}
              >
                <div style={{ maxWidth: '65%' }}>
                  <div style={{ fontSize: '13px', fontWeight: 600, color: '#1e293b' }}>{crit.label}</div>
                  <div style={{ fontSize: '11px', color: '#64748b', marginTop: '2px' }}>{crit.desc}</div>
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                  <StarRating
                    value={ratings[crit.key]}
                    onChange={(val) => handleRatingChange(crit.key, val)}
                  />
                  <span style={{ minWidth: '24px', fontSize: '13px', fontWeight: 700, color: '#475569', textAlign: 'right' }}>
                    {ratings[crit.key]}
                  </span>
                </div>
              </div>
            ))}
          </div>

          {/* Teaching Pace Sentiment */}
          <div className="form-group" style={{ marginBottom: '16px' }}>
            <label style={{ display: 'block', fontSize: '13px', fontWeight: 600, marginBottom: '6px', color: '#334155' }}>
              Lecture Speed / Pace
            </label>
            <div style={{ display: 'flex', gap: '10px' }}>
              {[
                { id: 'too_fast', label: '⚡ A bit too fast', desc: 'Need slower explanation' },
                { id: 'just_right', label: '🎯 Just right', desc: 'Optimal speed' },
                { id: 'too_slow', label: '🐢 A bit too slow', desc: 'Can pace up' },
              ].map((p) => {
                const selected = paceFeedback === p.id
                return (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => setPaceFeedback(p.id)}
                    style={{
                      flex: 1,
                      padding: '10px 8px',
                      borderRadius: '8px',
                      border: `1.5px solid ${selected ? '#2563eb' : '#e2e8f0'}`,
                      background: selected ? '#eff6ff' : '#ffffff',
                      color: selected ? '#1e40af' : '#475569',
                      cursor: 'pointer',
                      textAlign: 'center',
                      transition: 'all 0.15s ease',
                    }}
                  >
                    <div style={{ fontSize: '13px', fontWeight: 600 }}>{p.label}</div>
                    <div style={{ fontSize: '11px', color: selected ? '#3b82f6' : '#94a3b8', marginTop: '2px' }}>{p.desc}</div>
                  </button>
                )
              })}
            </div>
          </div>

          {/* Comments: Strengths & Suggestions */}
          <div className="form-group" style={{ marginBottom: '14px' }}>
            <label style={{ display: 'block', fontSize: '13px', fontWeight: 600, marginBottom: '4px', color: '#334155' }}>
              What does this faculty do best? (Key Strengths)
            </label>
            <textarea
              rows={2}
              className="input"
              value={strengths}
              onChange={(e) => setStrengths(e.target.value)}
              placeholder="e.g. Excellent explanation of physics derivations; very patient during doubt resolution..."
              style={{ width: '100%', resize: 'vertical', fontSize: '13px' }}
            />
          </div>

          <div className="form-group" style={{ marginBottom: '20px' }}>
            <label style={{ display: 'block', fontSize: '13px', fontWeight: 600, marginBottom: '4px', color: '#334155' }}>
              Constructive suggestions for improvement
            </label>
            <textarea
              rows={2}
              className="input"
              value={suggestions}
              onChange={(e) => setSuggestions(e.target.value)}
              placeholder="e.g. Would appreciate more CBSE previous year questions practice and weekly formula sheets..."
              style={{ width: '100%', resize: 'vertical', fontSize: '13px' }}
            />
          </div>

          {/* Modal Actions */}
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px' }}>
            <button type="button" className="btn btn-secondary" onClick={onClose} disabled={submitting}>
              Cancel
            </button>
            <button type="submit" className="btn btn-primary" disabled={submitting}>
              {submitting ? 'Submitting Review...' : 'Submit Confidential Feedback'}
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}
