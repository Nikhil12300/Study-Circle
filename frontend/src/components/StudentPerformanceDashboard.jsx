import { useState, useMemo } from 'react'
import { api } from '../api.js'
import {
  Avatar,
  Badge,
  Button,
  Empty,
  ErrorNote,
  Field,
  Icon,
  Loading,
  ProgressBar,
  fmtDate,
  useAsync,
} from '../ui.jsx'

export function TrajectoryLineChart({ points = [] }) {
  const W = 640
  const H = 220
  const pad = { l: 40, r: 24, t: 24, b: 34 }

  if (!points || points.length === 0) {
    return (
      <div style={{ padding: '24px', textAlign: 'center', color: '#64748b' }}>
        No chronological examination data available to plot trajectory.
      </div>
    )
  }

  const chartW = W - pad.l - pad.r
  const chartH = H - pad.t - pad.b
  const stepX = points.length > 1 ? chartW / (points.length - 1) : chartW / 2

  const getY = (val) => {
    if (val === null || val === undefined) return null
    const clamped = Math.max(0, Math.min(100, val))
    return pad.t + chartH - (clamped / 100) * chartH
  }

  // Build SVG path strings
  const studentCoords = points
    .map((p, i) => {
      const y = getY(p.student_avg_pct)
      return y !== null ? { x: pad.l + (points.length > 1 ? i * stepX : chartW / 2), y, val: p.student_avg_pct } : null
    })
    .filter(Boolean)

  const cohortCoords = points
    .map((p, i) => {
      const y = getY(p.cohort_avg_pct)
      return y !== null ? { x: pad.l + (points.length > 1 ? i * stepX : chartW / 2), y, val: p.cohort_avg_pct } : null
    })
    .filter(Boolean)

  const studentPath = studentCoords.length > 1
    ? studentCoords.reduce((acc, pt, i) => (i === 0 ? `M ${pt.x} ${pt.y}` : `${acc} L ${pt.x} ${pt.y}`), '')
    : ''

  const cohortPath = cohortCoords.length > 1
    ? cohortCoords.reduce((acc, pt, i) => (i === 0 ? `M ${pt.x} ${pt.y}` : `${acc} L ${pt.x} ${pt.y}`), '')
    : ''

  return (
    <div>
      <svg
        viewBox={`0 0 ${W} ${H}`}
        style={{ width: '100%', height: 'auto', overflow: 'visible', fontFamily: 'system-ui, sans-serif' }}
      >
        {/* Background Grid Lines */}
        {[0, 33, 50, 75, 100].map((level) => {
          const y = getY(level)
          return (
            <g key={level}>
              <line
                x1={pad.l}
                x2={W - pad.r}
                y1={y}
                y2={y}
                stroke={level === 33 ? 'rgba(239, 68, 68, 0.4)' : level === 75 ? 'rgba(34, 197, 94, 0.4)' : 'rgba(203, 213, 225, 0.6)'}
                strokeDasharray={level === 33 || level === 75 ? '4,4' : 'none'}
                strokeWidth={1}
              />
              <text
                x={pad.l - 6}
                y={y + 3}
                fontSize={9}
                textAnchor="end"
                fill={level === 33 ? '#ef4444' : level === 75 ? '#10b981' : '#94a3b8'}
                fontWeight={level === 75 || level === 33 ? 700 : 500}
              >
                {level}%
              </text>
            </g>
          )
        })}

        {/* Month Labels along X-Axis */}
        {points.map((p, i) => {
          const x = pad.l + (points.length > 1 ? i * stepX : chartW / 2)
          return (
            <text
              key={p.month_key}
              x={x}
              y={H - 10}
              fontSize={10}
              textAnchor="middle"
              fill="#64748b"
              fontWeight={600}
            >
              {p.month_label}
            </text>
          )
        })}

        {/* Cohort Average Path (Dashed Slate) */}
        {cohortPath && (
          <path
            d={cohortPath}
            fill="none"
            stroke="#94a3b8"
            strokeWidth={2}
            strokeDasharray="5,4"
          />
        )}
        {cohortCoords.map((pt, i) => (
          <circle key={`co-${i}`} cx={pt.x} cy={pt.y} r={3} fill="#94a3b8" />
        ))}

        {/* Student Trajectory Path (Vibrant Indigo) */}
        {studentPath && (
          <path
            d={studentPath}
            fill="none"
            stroke="#4f46e5"
            strokeWidth={3}
          />
        )}
        {studentCoords.map((pt, i) => (
          <g key={`st-${i}`}>
            <circle cx={pt.x} cy={pt.y} r={5} fill="#ffffff" stroke="#4f46e5" strokeWidth={2.5} />
            <text
              x={pt.x}
              y={pt.y - 9}
              fontSize={10}
              textAnchor="middle"
              fill="#4f46e5"
              fontWeight={800}
            >
              {pt.val}%
            </text>
          </g>
        ))}
      </svg>

      {/* Chart Legend */}
      <div style={{ display: 'flex', gap: '16px', justifyContent: 'center', marginTop: '6px', fontSize: '11px' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
          <span style={{ display: 'inline-block', width: '14px', height: '3px', background: '#4f46e5', borderRadius: '2px' }} />
          <strong>Student Performance Trajectory</strong>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
          <span style={{ display: 'inline-block', width: '14px', height: '2px', background: '#94a3b8', borderBottom: '1px dashed #64748b' }} />
          <span style={{ color: '#64748b' }}>Peer Cohort Benchmark</span>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
          <span style={{ width: '8px', height: '8px', background: '#10b981', borderRadius: '50%' }} />
          <span style={{ color: '#166534' }}>Distinction (75%)</span>
        </div>
      </div>
    </div>
  )
}

export function StudentPerformanceDashboard({ studentId, isMe = false, showHeader = true }) {
  const url = isMe ? '/reports/students/me/trends' : `/reports/students/${studentId}/trends`
  const { data: trends, loading, error, reload } = useAsync(() => (studentId || isMe ? api.get(url) : Promise.resolve(null)), [url, studentId, isMe])

  if (loading) {
    return <Loading label="Calculating historical score trajectory and predictive board model..." />
  }

  if (error) {
    return <ErrorNote error={error} onRetry={reload} />
  }

  if (!trends) {
    return <Empty title="Select a student to view performance trends" />
  }

  const pb = trends.predictive_board
  const qs = trends.quartile_standing

  return (
    <div style={{ display: 'grid', gap: '16px' }}>
      {/* Header Info */}
      {showHeader && (
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            background: 'var(--panel)',
            border: '1px solid var(--border)',
            borderRadius: 'var(--radius)',
            padding: '14px 18px',
            flexWrap: 'wrap',
            gap: '10px',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
            <Avatar name={trends.student_name} size={42} />
            <div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <span style={{ fontSize: '1.1rem', fontWeight: 800 }}>{trends.student_name}</span>
                <span className="badge badge-neutral">{trends.admission_no}</span>
                <span className="badge badge-neutral">Class {trends.class_level}</span>
              </div>
              <div className="muted" style={{ fontSize: '0.8rem', marginTop: '2px' }}>
                {trends.branch_name} • {trends.total_tests_taken} Periodic Tests Evaluated
              </div>
            </div>
          </div>

          <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
            <span
              className="badge badge-ok"
              style={{ fontWeight: 800, fontSize: '0.78rem', padding: '4px 10px' }}
            >
              {qs.badge_label}
            </span>
            <span
              className="badge badge-neutral"
              style={{ fontSize: '0.78rem', padding: '4px 10px' }}
            >
              {qs.percentile_rank}th Percentile (Rank #{qs.cohort_rank} of {qs.cohort_total})
            </span>
          </div>
        </div>
      )}

      {/* Predictive Board Exam Projection Banner */}
      <div
        style={{
          background: 'linear-gradient(135deg, rgba(79, 70, 229, 0.08), rgba(99, 102, 241, 0.03))',
          border: '1.5px solid rgba(79, 70, 229, 0.35)',
          borderRadius: 'var(--radius)',
          padding: '16px 20px',
        }}
      >
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '10px', flexWrap: 'wrap', gap: '8px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <span
              style={{
                background: '#4f46e5',
                color: '#ffffff',
                fontWeight: 800,
                fontSize: '0.72rem',
                padding: '2px 8px',
                borderRadius: '4px',
                letterSpacing: '0.04em',
              }}
            >
              PREDICTIVE AI MODEL
            </span>
            <span style={{ fontWeight: 800, fontSize: '0.94rem', color: '#1e1b4b' }}>
              Projected CBSE Board Exam Result
            </span>
          </div>

          <div style={{ display: 'flex', gap: '6px' }}>
            <span
              style={{
                fontSize: '0.74rem',
                fontWeight: 750,
                background: '#eff6ff',
                color: '#1d4ed8',
                border: '1px solid #bfdbfe',
                padding: '2px 8px',
                borderRadius: '4px',
              }}
            >
              {pb.confidence_level}
            </span>
            <span
              style={{
                fontSize: '0.74rem',
                fontWeight: 750,
                background: '#f0fdf4',
                color: '#15803d',
                border: '1px solid #bbf7d0',
                padding: '2px 8px',
                borderRadius: '4px',
              }}
            >
              Consistency: {pb.consistency_score}/100
            </span>
          </div>
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '14px', alignItems: 'center' }}>
          <div>
            <div style={{ display: 'flex', alignItems: 'baseline', gap: '8px' }}>
              <span
                style={{
                  fontSize: '2.4rem',
                  fontWeight: 900,
                  lineHeight: 1,
                  color:
                    pb.projected_percentage >= 85
                      ? '#059669'
                      : pb.projected_percentage >= 70
                      ? '#2563eb'
                      : '#d97706',
                }}
              >
                {pb.projected_percentage}%
              </span>
              <span style={{ fontSize: '1.1rem', fontWeight: 800, color: '#4f46e5' }}>
                Grade {pb.projected_grade}
              </span>
            </div>

            <div style={{ fontWeight: 700, fontSize: '0.84rem', color: '#334155', marginTop: '4px' }}>
              {pb.tier_label}
            </div>

            <div className="muted" style={{ fontSize: '0.78rem', marginTop: '2px' }}>
              Expected Range: <strong>{pb.range_min}% – {pb.range_max}%</strong>
            </div>
          </div>

          <div>
            <div style={{ fontSize: '0.76rem', fontWeight: 700, color: '#475569', marginBottom: '4px' }}>
              Key Trajectory Drivers & Predictive Signals:
            </div>
            <ul style={{ margin: 0, paddingLeft: '16px', fontSize: '0.76rem', color: '#334155', lineHeight: 1.45 }}>
              {pb.key_drivers.map((drv, i) => (
                <li key={i} style={{ marginBottom: '3px' }}>{drv}</li>
              ))}
            </ul>
          </div>
        </div>
      </div>

      {/* Month-over-Month Trajectory Chart */}
      <div
        style={{
          background: 'var(--panel)',
          border: '1px solid var(--border)',
          borderRadius: 'var(--radius)',
          padding: '16px 20px',
        }}
      >
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '14px' }}>
          <div>
            <h4 style={{ margin: 0, fontSize: '0.94rem' }}>Month-over-Month Score Trajectory</h4>
            <div className="muted" style={{ fontSize: '0.76rem' }}>
              Comparing student average against peer cohort over test timelines
            </div>
          </div>
          <span className="badge badge-neutral">{trends.trajectory_points.length} Timeline Windows</span>
        </div>

        <TrajectoryLineChart points={trends.trajectory_points} />
      </div>

      {/* Subject Mastery & Comparative Bars */}
      <div
        style={{
          background: 'var(--panel)',
          border: '1px solid var(--border)',
          borderRadius: 'var(--radius)',
          padding: '16px 20px',
        }}
      >
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '14px' }}>
          <div>
            <h4 style={{ margin: 0, fontSize: '0.94rem' }}>Subject Mastery & Peer Comparison</h4>
            <div className="muted" style={{ fontSize: '0.76rem' }}>
              Student score vs Peer Cohort Average vs Highest Achieved in Batch
            </div>
          </div>
          <span className="badge badge-neutral">{trends.subject_mastery.length} Subjects Evaluated</span>
        </div>

        {trends.subject_mastery.length === 0 ? (
          <Empty title="No graded subjects">
            Subject breakdown will appear as soon as marks are entered.
          </Empty>
        ) : (
          <div style={{ display: 'grid', gap: '12px' }}>
            {trends.subject_mastery.map((sub, idx) => {
              const trajTone = sub.trajectory === 'improving' ? 'ok' : sub.trajectory === 'declining' ? 'bad' : 'neutral'
              const trajIcon = sub.trajectory === 'improving' ? '↗' : sub.trajectory === 'declining' ? '↘' : '→'

              return (
                <div
                  key={idx}
                  style={{
                    background: 'var(--panel-subtle)',
                    border: '1px solid var(--border)',
                    borderRadius: 'var(--radius)',
                    padding: '12px 14px',
                  }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '6px' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                      <span style={{ fontWeight: 750, fontSize: '0.92rem' }}>{sub.subject}</span>
                      <span className={`badge badge-${trajTone}`} style={{ fontSize: '0.70rem' }}>
                        {trajIcon} {sub.trajectory.toUpperCase()}
                      </span>
                      <span className="badge badge-neutral" style={{ fontSize: '0.70rem' }}>
                        {sub.tests_taken} test(s)
                      </span>
                    </div>

                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                      <span style={{ fontWeight: 800, fontSize: '1rem', color: sub.student_avg_pct >= 75 ? 'var(--ok)' : 'var(--text)' }}>
                        {sub.student_avg_pct}%
                      </span>
                      <span className="muted" style={{ fontSize: '0.76rem' }}>
                        (Batch Avg: {sub.cohort_avg_pct}% • Top: {sub.highest_pct}%)
                      </span>
                    </div>
                  </div>

                  {/* Visual Comparative Horizontal Bars */}
                  <div style={{ position: 'relative', height: '12px', background: '#e2e8f0', borderRadius: '999px', overflow: 'hidden' }}>
                    {/* Student Bar */}
                    <div
                      style={{
                        position: 'absolute',
                        left: 0,
                        top: 0,
                        bottom: 0,
                        width: `${Math.min(100, Math.max(0, sub.student_avg_pct))}%`,
                        background: sub.student_avg_pct >= 85 ? '#10b981' : sub.student_avg_pct >= 70 ? '#3b82f6' : '#f59e0b',
                        borderRadius: '999px',
                        zIndex: 2,
                      }}
                    />
                    {/* Cohort Marker */}
                    <div
                      style={{
                        position: 'absolute',
                        left: `${Math.min(99, Math.max(0, sub.cohort_avg_pct))}%`,
                        top: 0,
                        bottom: 0,
                        width: '3px',
                        background: '#0f172a',
                        zIndex: 3,
                      }}
                      title={`Batch Average: ${sub.cohort_avg_pct}%`}
                    />
                  </div>
                </div>
              )
            })}
          </div>
        )}
      </div>
    </div>
  )
}

export function StudentComparisonView({ studentId1, studentId2 }) {
  const { data, loading, error, reload } = useAsync(
    () => (studentId1 && studentId2 ? api.get('/reports/students/compare', { student_id_1: studentId1, student_id_2: studentId2 }) : Promise.resolve(null)),
    [studentId1, studentId2]
  )

  if (!studentId1 || !studentId2) {
    return <Empty title="Select two students to compare their academic trajectory side-by-side" />
  }

  if (loading) {
    return <Loading label="Calculating comparative metrics and board projections..." />
  }

  if (error) {
    return <ErrorNote error={error} onRetry={reload} />
  }

  if (!data) return null

  const s1 = data.student_1
  const s2 = data.student_2
  const subjects = data.common_subjects || []

  return (
    <div style={{ display: 'grid', gap: '16px' }}>
      {/* Side by Side Top Cards */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', gap: '16px' }}>
        {/* Student 1 */}
        <div
          style={{
            background: 'var(--panel)',
            border: '2px solid rgba(79, 70, 229, 0.4)',
            borderRadius: 'var(--radius)',
            padding: '16px',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '12px', marginBottom: '14px' }}>
            <Avatar name={s1.student_name} size={42} />
            <div>
              <div style={{ fontWeight: 800, fontSize: '1.05rem', color: '#4338ca' }}>{s1.student_name}</div>
              <div className="muted" style={{ fontSize: '0.8rem' }}>
                Adm: {s1.admission_no} • Class {s1.class_level}
              </div>
            </div>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px' }}>
            <div style={{ background: 'var(--surface-alt)', padding: '10px', borderRadius: 'var(--radius)' }}>
              <div className="muted" style={{ fontSize: '0.74rem' }}>Cumulative Average</div>
              <div style={{ fontSize: '1.3rem', fontWeight: 800, color: s1.cumulative_avg_pct >= s2.cumulative_avg_pct ? 'var(--ok)' : 'var(--text)' }}>
                {s1.cumulative_avg_pct}%
              </div>
            </div>
            <div style={{ background: 'var(--surface-alt)', padding: '10px', borderRadius: 'var(--radius)' }}>
              <div className="muted" style={{ fontSize: '0.74rem' }}>Projected Board %</div>
              <div style={{ fontSize: '1.3rem', fontWeight: 800, color: '#4f46e5' }}>
                {s1.projected_board_pct}% ({s1.projected_grade})
              </div>
            </div>
            <div style={{ background: 'var(--surface-alt)', padding: '10px', borderRadius: 'var(--radius)' }}>
              <div className="muted" style={{ fontSize: '0.74rem' }}>Attendance Rate</div>
              <div style={{ fontSize: '1.1rem', fontWeight: 700, color: (s1.attendance_pct || 0) < 75 ? 'var(--bad)' : 'var(--text)' }}>
                {s1.attendance_pct !== null ? `${s1.attendance_pct}%` : '—'}
              </div>
            </div>
            <div style={{ background: 'var(--surface-alt)', padding: '10px', borderRadius: 'var(--radius)' }}>
              <div className="muted" style={{ fontSize: '0.74rem' }}>Cohort Percentile</div>
              <div style={{ fontSize: '1.1rem', fontWeight: 700 }}>
                {s1.percentile_rank}th (#{s1.cohort_rank})
              </div>
            </div>
          </div>
        </div>

        {/* Student 2 */}
        <div
          style={{
            background: 'var(--panel)',
            border: '2px solid rgba(16, 185, 129, 0.4)',
            borderRadius: 'var(--radius)',
            padding: '16px',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '12px', marginBottom: '14px' }}>
            <Avatar name={s2.student_name} size={42} />
            <div>
              <div style={{ fontWeight: 800, fontSize: '1.05rem', color: '#047857' }}>{s2.student_name}</div>
              <div className="muted" style={{ fontSize: '0.8rem' }}>
                Adm: {s2.admission_no} • Class {s2.class_level}
              </div>
            </div>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px' }}>
            <div style={{ background: 'var(--surface-alt)', padding: '10px', borderRadius: 'var(--radius)' }}>
              <div className="muted" style={{ fontSize: '0.74rem' }}>Cumulative Average</div>
              <div style={{ fontSize: '1.3rem', fontWeight: 800, color: s2.cumulative_avg_pct >= s1.cumulative_avg_pct ? 'var(--ok)' : 'var(--text)' }}>
                {s2.cumulative_avg_pct}%
              </div>
            </div>
            <div style={{ background: 'var(--surface-alt)', padding: '10px', borderRadius: 'var(--radius)' }}>
              <div className="muted" style={{ fontSize: '0.74rem' }}>Projected Board %</div>
              <div style={{ fontSize: '1.3rem', fontWeight: 800, color: '#059669' }}>
                {s2.projected_board_pct}% ({s2.projected_grade})
              </div>
            </div>
            <div style={{ background: 'var(--surface-alt)', padding: '10px', borderRadius: 'var(--radius)' }}>
              <div className="muted" style={{ fontSize: '0.74rem' }}>Attendance Rate</div>
              <div style={{ fontSize: '1.1rem', fontWeight: 700, color: (s2.attendance_pct || 0) < 75 ? 'var(--bad)' : 'var(--text)' }}>
                {s2.attendance_pct !== null ? `${s2.attendance_pct}%` : '—'}
              </div>
            </div>
            <div style={{ background: 'var(--surface-alt)', padding: '10px', borderRadius: 'var(--radius)' }}>
              <div className="muted" style={{ fontSize: '0.74rem' }}>Cohort Percentile</div>
              <div style={{ fontSize: '1.1rem', fontWeight: 700 }}>
                {s2.percentile_rank}th (#{s2.cohort_rank})
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Common Subjects Comparison Table */}
      <div
        style={{
          background: 'var(--panel)',
          border: '1px solid var(--border)',
          borderRadius: 'var(--radius)',
          padding: '16px 20px',
        }}
      >
        <h4 style={{ margin: '0 0 12px', fontSize: '0.96rem' }}>Subject-by-Subject Side-by-Side Comparison</h4>
        {subjects.length === 0 ? (
          <div className="muted" style={{ fontSize: '0.84rem' }}>No common subjects evaluated between these two students yet.</div>
        ) : (
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Subject</th>
                  <th style={{ color: '#4338ca' }}>{s1.student_name}</th>
                  <th style={{ color: '#047857' }}>{s2.student_name}</th>
                  <th>Difference</th>
                  <th>Leading</th>
                </tr>
              </thead>
              <tbody>
                {subjects.map((sub) => {
                  const sc1 = s1.subject_scores[sub] !== undefined ? s1.subject_scores[sub] : null
                  const sc2 = s2.subject_scores[sub] !== undefined ? s2.subject_scores[sub] : null
                  const diff = sc1 !== null && sc2 !== null ? +(sc1 - sc2).toFixed(1) : null

                  return (
                    <tr key={sub}>
                      <td style={{ fontWeight: 650 }}>{sub}</td>
                      <td>
                        <span style={{ fontWeight: 750, color: sc1 !== null && sc2 !== null && sc1 > sc2 ? '#4338ca' : 'inherit' }}>
                          {sc1 !== null ? `${sc1}%` : '—'}
                        </span>
                      </td>
                      <td>
                        <span style={{ fontWeight: 750, color: sc1 !== null && sc2 !== null && sc2 > sc1 ? '#047857' : 'inherit' }}>
                          {sc2 !== null ? `${sc2}%` : '—'}
                        </span>
                      </td>
                      <td>
                        {diff !== null ? (
                          <span style={{ fontWeight: 700, color: diff > 0 ? '#4338ca' : diff < 0 ? '#047857' : 'var(--muted)' }}>
                            {diff > 0 ? `+${diff}%` : `${diff}%`}
                          </span>
                        ) : '—'}
                      </td>
                      <td>
                        {diff !== null ? (
                          diff > 0 ? (
                            <span className="badge badge-neutral" style={{ color: '#4338ca', borderColor: '#818cf8' }}>
                              {s1.student_name.split(' ')[0]} (+{diff}%)
                            </span>
                          ) : diff < 0 ? (
                            <span className="badge badge-neutral" style={{ color: '#047857', borderColor: '#34d399' }}>
                              {s2.student_name.split(' ')[0]} (+{Math.abs(diff)}%)
                            </span>
                          ) : (
                            <span className="badge badge-neutral">Tied</span>
                          )
                        ) : '—'}
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  )
}
