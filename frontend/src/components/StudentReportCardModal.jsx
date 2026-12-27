import { api } from '../api.js'
import { Button, ErrorNote, Icon, Loading, Modal, fmtDate, inr, useAsync } from '../ui.jsx'
import { cleanPhone } from './FeeReceipt.jsx'

export function StudentReportCardModal({ studentId, isMe = false, onClose }) {
  const url = isMe ? '/students/me/report-card' : `/students/${studentId}/report-card`
  const { data: rep, loading, error } = useAsync(() => api.get(url), [url])

  const handlePrint = () => {
    window.print()
  }

  const handleShareWhatsApp = () => {
    if (!rep) return
    if (rep.ai_analytics?.whatsapp_url) {
      window.open(rep.ai_analytics.whatsapp_url, '_blank')
      return
    }
    const text =
      `*Study Circle CBSE Student Progress Report Card*\n\n` +
      `Student: *${rep.student.full_name}* (${rep.student.admission_no})\n` +
      `Class: Class ${rep.student.class_level} • ${rep.student.branch_name}\n` +
      `Academic Session: ${rep.academic_session}\n\n` +
      `*Academic Highlights:*\n` +
      `• Aggregate Percentage: *${rep.overall.aggregate_percentage}%*\n` +
      `• Overall CBSE Grade: *${rep.overall.overall_grade}*\n` +
      `• Result Status: *${rep.overall.result_status}*\n` +
      `• Tests Taken / Cleared: ${rep.overall.tests_taken} / ${rep.overall.tests_passed}\n\n` +
      `*Roll Call Attendance:*\n` +
      `• Presence: *${rep.attendance.percentage}%* (${rep.attendance.board_eligible ? 'Eligible for CBSE Board Exams' : 'Attendance Shortage (<75%)'})\n\n` +
      `For detailed subject marks, please view the official transcript portal.\n` +
      `Branch Desk: ${rep.student.branch_phone}\n\n` +
      `- Study Circle Management`

    const phone = cleanPhone(rep.student.guardian_phone)
    const waUrl = phone
      ? `https://api.whatsapp.com/send?phone=${phone}&text=${encodeURIComponent(text)}`
      : `https://api.whatsapp.com/send?text=${encodeURIComponent(text)}`
    window.open(waUrl, '_blank')
  }

  return (
    <Modal
      title={rep ? `Report Card • ${rep.student.full_name} (${rep.student.admission_no})` : 'CBSE Student Progress Report Card'}
      onClose={onClose}
    >
      {loading && <Loading label="Generating official CBSE transcript..." />}
      <ErrorNote error={error} />

      {rep && (
        <div className="report-card-container">
          {/* Action Toolbar on Screen */}
          <div className="no-print" style={{ display: 'flex', gap: '8px', justifyContent: 'flex-end', marginBottom: '16px' }}>
            <Button variant="secondary" onClick={handleShareWhatsApp}>
              <Icon name="whatsapp" size={16} />
              <span>Share Parent WhatsApp</span>
            </Button>
            <Button variant="primary" onClick={handlePrint}>
              <Icon name="printer" size={16} />
              <span>Print / Save PDF</span>
            </Button>
          </div>

          {/* Printable Official Report Card Sheet */}
          <div
            className="printable-report-card"
            style={{
              background: '#ffffff',
              color: '#0f172a',
              border: '2px solid #0f172a',
              borderRadius: '8px',
              padding: '24px 28px',
              fontFamily: 'system-ui, -apple-system, sans-serif',
              boxShadow: '0 4px 12px rgba(0,0,0,0.06)',
            }}
          >
            {/* Institute Header Banner */}
            <div
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'flex-start',
                borderBottom: '2px solid #0f172a',
                paddingBottom: '14px',
                marginBottom: '16px',
              }}
            >
              <div>
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                  <span style={{ fontSize: '1.5rem', fontWeight: 900, letterSpacing: '-0.02em', color: '#0f172a' }}>
                    STUDY CIRCLE
                  </span>
                  <span
                    style={{
                      fontSize: '0.72rem',
                      fontWeight: 750,
                      background: '#0f172a',
                      color: '#ffffff',
                      padding: '2px 8px',
                      borderRadius: '4px',
                      textTransform: 'uppercase',
                    }}
                  >
                    CBSE Institute
                  </span>
                </div>
                <div style={{ fontSize: '0.92rem', fontWeight: 700, color: '#334155', marginTop: '2px' }}>
                  {rep.student.branch_name}
                </div>
                <div style={{ fontSize: '0.78rem', color: '#64748b' }}>
                  {rep.student.branch_address} • Phone: {rep.student.branch_phone}
                </div>
              </div>

              <div style={{ textAlign: 'right' }}>
                <span
                  style={{
                    display: 'inline-block',
                    background: '#ecfdf5',
                    border: '1px solid #10b981',
                    color: '#065f46',
                    fontWeight: 800,
                    fontSize: '0.82rem',
                    padding: '4px 12px',
                    borderRadius: '4px',
                    letterSpacing: '0.04em',
                  }}
                >
                  PROGRESS REPORT CARD
                </span>
                <div style={{ fontSize: '0.8rem', fontWeight: 700, marginTop: '6px', color: '#0f172a' }}>
                  Session: {rep.academic_session}
                </div>
                <div style={{ fontSize: '0.74rem', color: '#64748b' }}>
                  Date: <strong>{fmtDate(rep.generated_on)}</strong>
                </div>
              </div>
            </div>

            {/* Student & Guardian Profile Grid */}
            <div
              style={{
                display: 'grid',
                gridTemplateColumns: '1.2fr 1fr',
                gap: '12px',
                background: '#f8fafc',
                border: '1px solid #cbd5e1',
                borderRadius: '6px',
                padding: '12px 16px',
                marginBottom: '16px',
                fontSize: '0.85rem',
              }}
            >
              <div>
                <div style={{ color: '#64748b', fontSize: '0.72rem', textTransform: 'uppercase', fontWeight: 700 }}>
                  Student Credentials
                </div>
                <div style={{ fontWeight: 800, fontSize: '1.05rem', color: '#0f172a', marginTop: '2px' }}>
                  {rep.student.full_name}
                </div>
                <div style={{ color: '#334155', marginTop: '2px' }}>
                  Admission No: <strong>{rep.student.admission_no}</strong> • Class: <strong>Class {rep.student.class_level}</strong>
                </div>
                <div style={{ color: '#64748b', fontSize: '0.78rem' }}>
                  Batches: {rep.student.enrolled_batches.join(', ') || 'General Batch'}
                </div>
              </div>

              <div>
                <div style={{ color: '#64748b', fontSize: '0.72rem', textTransform: 'uppercase', fontWeight: 700 }}>
                  Parent / Guardian Details
                </div>
                <div style={{ fontWeight: 750, fontSize: '0.95rem', color: '#0f172a', marginTop: '2px' }}>
                  {rep.student.guardian_name || 'Guardian'}
                </div>
                <div style={{ color: '#334155', marginTop: '2px' }}>
                  Contact Phone: <strong>{rep.student.guardian_phone || '—'}</strong>
                </div>
                <div style={{ color: '#64748b', fontSize: '0.78rem' }}>
                  Branch Code: <strong>{rep.student.branch_code}</strong> • Surat Center
                </div>
              </div>
            </div>

            {/* Attendance & Eligibility Banner */}
            <div
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                background: rep.attendance.board_eligible ? '#f0fdf4' : '#fef2f2',
                border: `1px solid ${rep.attendance.board_eligible ? '#86efac' : '#fecaca'}`,
                borderRadius: '6px',
                padding: '10px 14px',
                marginBottom: '16px',
                fontSize: '0.84rem',
              }}
            >
              <div>
                <span style={{ fontWeight: 750, color: rep.attendance.board_eligible ? '#166534' : '#991b1b' }}>
                  CBSE Roll Call Attendance: {rep.attendance.percentage}%
                </span>
                <span style={{ color: '#475569', marginLeft: '8px' }}>
                  ({rep.attendance.present + rep.attendance.late} attended / {rep.attendance.total_classes} total lectures)
                </span>
              </div>
              <div>
                <span
                  style={{
                    display: 'inline-block',
                    padding: '3px 10px',
                    borderRadius: '4px',
                    fontWeight: 750,
                    fontSize: '0.78rem',
                    background: rep.attendance.board_eligible ? '#15803d' : '#b91c1c',
                    color: '#ffffff',
                  }}
                >
                  {rep.attendance.board_eligible ? 'Eligible for CBSE Board Exams (≥75%)' : 'Attendance Shortage (<75%)'}
                </span>
              </div>
            </div>

            {/* Scholastic Evaluation Marks Table */}
            <div style={{ marginBottom: '16px' }}>
              <div style={{ fontSize: '0.82rem', fontWeight: 800, textTransform: 'uppercase', color: '#0f172a', marginBottom: '6px' }}>
                Part I: Scholastic Performance in Periodic Tests & Exams
              </div>

              <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.82rem' }}>
                <thead>
                  <tr style={{ background: '#0f172a', color: '#ffffff', textAlign: 'left' }}>
                    <th style={{ padding: '8px 10px', borderRadius: '4px 0 0 0' }}>Subject & Particulars</th>
                    <th style={{ padding: '8px 10px' }}>Type</th>
                    <th style={{ padding: '8px 10px' }}>Date</th>
                    <th style={{ padding: '8px 10px', textAlign: 'right' }}>Max</th>
                    <th style={{ padding: '8px 10px', textAlign: 'right' }}>Scored</th>
                    <th style={{ padding: '8px 10px', textAlign: 'right' }}>%</th>
                    <th style={{ padding: '8px 10px', textAlign: 'center' }}>CBSE Grade</th>
                    <th style={{ padding: '8px 10px', textAlign: 'right' }}>Batch Avg</th>
                    <th style={{ padding: '8px 10px', borderRadius: '0 4px 0 0' }}>Teacher Remarks</th>
                  </tr>
                </thead>
                <tbody>
                  {rep.scholastic.map((item, idx) => (
                    <tr
                      key={item.exam_id}
                      style={{
                        borderBottom: '1px solid #e2e8f0',
                        background: idx % 2 === 0 ? '#ffffff' : '#f8fafc',
                      }}
                    >
                      <td style={{ padding: '8px 10px', fontWeight: 650, color: '#0f172a' }}>
                        <div>{item.subject}</div>
                        <div style={{ fontSize: '0.72rem', color: '#64748b' }}>{item.title}</div>
                      </td>
                      <td style={{ padding: '8px 10px', textTransform: 'capitalize', color: '#475569' }}>
                        {item.exam_type.replace('_', ' ')}
                      </td>
                      <td style={{ padding: '8px 10px', color: '#475569' }}>{fmtDate(item.exam_date)}</td>
                      <td style={{ padding: '8px 10px', textAlign: 'right', color: '#475569' }}>{item.total_marks}</td>
                      <td
                        style={{
                          padding: '8px 10px',
                          textAlign: 'right',
                          fontWeight: 750,
                          color: item.is_absent ? '#b91c1c' : '#0f172a',
                        }}
                      >
                        {item.is_absent ? 'Absent' : item.marks_obtained !== null ? item.marks_obtained : '—'}
                      </td>
                      <td style={{ padding: '8px 10px', textAlign: 'right', fontWeight: 700 }}>
                        {item.percentage !== null && !item.is_absent ? `${item.percentage}%` : '—'}
                      </td>
                      <td style={{ padding: '8px 10px', textAlign: 'center' }}>
                        <span
                          style={{
                            fontWeight: 800,
                            padding: '2px 6px',
                            borderRadius: '4px',
                            fontSize: '0.78rem',
                            background: ['A1', 'A2', 'B1'].includes(item.grade)
                              ? '#dcfce7'
                              : ['B2', 'C1', 'C2', 'D'].includes(item.grade)
                              ? '#fef3c7'
                              : '#fee2e2',
                            color: ['A1', 'A2', 'B1'].includes(item.grade)
                              ? '#166534'
                              : ['B2', 'C1', 'C2', 'D'].includes(item.grade)
                              ? '#92400e'
                              : '#991b1b',
                          }}
                        >
                          {item.grade || '—'}
                        </span>
                      </td>
                      <td style={{ padding: '8px 10px', textAlign: 'right', color: '#64748b' }}>
                        {item.batch_avg !== null ? `${item.batch_avg}` : '—'}
                      </td>
                      <td style={{ padding: '8px 10px', color: '#475569', fontSize: '0.75rem' }}>
                        {item.remarks || 'Satisfactory'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* Overall Aggregate Highlights */}
            <div
              style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(3, 1fr)',
                gap: '12px',
                background: '#f1f5f9',
                border: '1px solid #cbd5e1',
                borderRadius: '6px',
                padding: '12px 14px',
                marginBottom: '16px',
                fontSize: '0.84rem',
              }}
            >
              <div>
                <div style={{ color: '#64748b', fontSize: '0.72rem', textTransform: 'uppercase', fontWeight: 700 }}>
                  Cumulative Aggregate
                </div>
                <div style={{ fontSize: '1.2rem', fontWeight: 850, color: '#0f172a', marginTop: '2px' }}>
                  {rep.overall.aggregate_percentage}%
                </div>
                <div style={{ fontSize: '0.74rem', color: '#475569' }}>
                  Total Scored: <strong>{rep.overall.total_scored}</strong> / {rep.overall.total_max_marks}
                </div>
              </div>

              <div>
                <div style={{ color: '#64748b', fontSize: '0.72rem', textTransform: 'uppercase', fontWeight: 700 }}>
                  Overall CBSE Grade
                </div>
                <div style={{ fontSize: '1.2rem', fontWeight: 850, color: '#059669', marginTop: '2px' }}>
                  Grade {rep.overall.overall_grade}
                </div>
                <div style={{ fontSize: '0.74rem', color: '#475569' }}>
                  Status: <strong>{rep.overall.result_status}</strong>
                </div>
              </div>

              <div>
                <div style={{ color: '#64748b', fontSize: '0.72rem', textTransform: 'uppercase', fontWeight: 700 }}>
                  Test Assessment Track
                </div>
                <div style={{ fontSize: '1.1rem', fontWeight: 800, color: '#0f172a', marginTop: '2px' }}>
                  {rep.overall.tests_passed} / {rep.overall.tests_taken} Cleared
                </div>
                <div style={{ fontSize: '0.74rem', color: '#64748b' }}>
                  Absent: {rep.overall.tests_absent} {rep.overall.tests_absent === 1 ? 'test' : 'tests'}
                </div>
              </div>
            </div>

            {/* AI Performance & Board Exam Readiness Analytics */}
            {rep.ai_analytics && (
              <div
                style={{
                  background: '#f8fafc',
                  border: '1.5px solid #0f172a',
                  borderRadius: '6px',
                  padding: '14px 16px',
                  marginBottom: '16px',
                  fontSize: '0.82rem',
                }}
              >
                {/* Header Badge */}
                <div
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    borderBottom: '1px solid #cbd5e1',
                    paddingBottom: '8px',
                    marginBottom: '12px',
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                    <span
                      style={{
                        background: '#0f172a',
                        color: '#ffffff',
                        padding: '2px 8px',
                        borderRadius: '4px',
                        fontSize: '0.72rem',
                        fontWeight: 800,
                        letterSpacing: '0.04em',
                      }}
                    >
                      AI DIAGNOSTIC REPORT
                    </span>
                    <span style={{ fontWeight: 800, color: '#0f172a', fontSize: '0.88rem' }}>
                      CBSE Board Exam Readiness & Cohort Standing
                    </span>
                  </div>

                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                    <span
                      style={{
                        background: '#e0e7ff',
                        color: '#3730a3',
                        fontWeight: 800,
                        fontSize: '0.75rem',
                        padding: '2px 8px',
                        borderRadius: '4px',
                      }}
                    >
                      {rep.ai_analytics.percentile_rank}th Percentile
                    </span>
                    <span style={{ fontSize: '0.75rem', color: '#475569' }}>
                      (Rank #{rep.ai_analytics.batch_rank} of {rep.ai_analytics.batch_total_students} in Class {rep.student.class_level})
                    </span>
                  </div>
                </div>

                {/* Readiness Meter & Tier */}
                <div
                  style={{
                    display: 'grid',
                    gridTemplateColumns: '1.3fr 2fr',
                    gap: '14px',
                    alignItems: 'center',
                    background: '#ffffff',
                    border: '1px solid #e2e8f0',
                    borderRadius: '6px',
                    padding: '12px 14px',
                    marginBottom: '12px',
                  }}
                >
                  <div>
                    <div style={{ fontSize: '0.70rem', color: '#64748b', textTransform: 'uppercase', fontWeight: 700 }}>
                      CBSE Board Exam Readiness
                    </div>
                    <div style={{ display: 'flex', alignItems: 'baseline', gap: '6px', marginTop: '2px' }}>
                      <span
                        style={{
                          fontSize: '1.8rem',
                          fontWeight: 900,
                          lineHeight: 1,
                          color:
                            rep.ai_analytics.readiness_score >= 88
                              ? '#059669'
                              : rep.ai_analytics.readiness_score >= 75
                              ? '#2563eb'
                              : rep.ai_analytics.readiness_score >= 55
                              ? '#d97706'
                              : '#dc2626',
                        }}
                      >
                        {rep.ai_analytics.readiness_score}
                      </span>
                      <span style={{ fontSize: '0.9rem', color: '#64748b', fontWeight: 600 }}>/ 100</span>
                    </div>

                    <div style={{ marginTop: '4px' }}>
                      <span
                        style={{
                          display: 'inline-block',
                          fontSize: '0.74rem',
                          fontWeight: 750,
                          padding: '2px 8px',
                          borderRadius: '4px',
                          background:
                            rep.ai_analytics.readiness_score >= 88
                              ? '#ecfdf5'
                              : rep.ai_analytics.readiness_score >= 75
                              ? '#eff6ff'
                              : rep.ai_analytics.readiness_score >= 55
                              ? '#fffbeb'
                              : '#fef2f2',
                          color:
                            rep.ai_analytics.readiness_score >= 88
                              ? '#065f46'
                              : rep.ai_analytics.readiness_score >= 75
                              ? '#1e40af'
                              : rep.ai_analytics.readiness_score >= 55
                              ? '#92400e'
                              : '#991b1b',
                          border: `1px solid ${
                            rep.ai_analytics.readiness_score >= 88
                              ? '#a7f3d0'
                              : rep.ai_analytics.readiness_score >= 75
                              ? '#bfdbfe'
                              : rep.ai_analytics.readiness_score >= 55
                              ? '#fde68a'
                              : '#fecaca'
                          }`,
                        }}
                      >
                        {rep.ai_analytics.readiness_tier}
                      </span>
                    </div>
                  </div>

                  <div>
                    <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.72rem', color: '#64748b', marginBottom: '4px' }}>
                      <span>Formula: 70% Exam Marks + 30% Roll Call Attendance</span>
                      <span><strong>{rep.ai_analytics.readiness_score}%</strong></span>
                    </div>
                    <div
                      style={{
                        height: '10px',
                        background: '#e2e8f0',
                        borderRadius: '999px',
                        overflow: 'hidden',
                        position: 'relative',
                      }}
                    >
                      <div
                        style={{
                          width: `${Math.min(Math.max(rep.ai_analytics.readiness_score, 0), 100)}%`,
                          height: '100%',
                          background:
                            rep.ai_analytics.readiness_score >= 88
                              ? 'linear-gradient(90deg, #10b981, #059669)'
                              : rep.ai_analytics.readiness_score >= 75
                              ? 'linear-gradient(90deg, #3b82f6, #2563eb)'
                              : rep.ai_analytics.readiness_score >= 55
                              ? 'linear-gradient(90deg, #f59e0b, #d97706)'
                              : 'linear-gradient(90deg, #ef4444, #dc2626)',
                          borderRadius: '999px',
                        }}
                      />
                    </div>
                    <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.68rem', color: '#94a3b8', marginTop: '4px' }}>
                      <span>Critical (&lt;55%)</span>
                      <span>Targeted (55-74%)</span>
                      <span>Ready (75-87%)</span>
                      <span>Exemplary (90%+)</span>
                    </div>
                  </div>
                </div>

                {/* Subject Trajectory Breakdown */}
                {rep.ai_analytics.subject_breakdown?.length > 0 && (
                  <div style={{ marginBottom: '12px' }}>
                    <div style={{ fontSize: '0.74rem', fontWeight: 800, textTransform: 'uppercase', color: '#0f172a', marginBottom: '6px' }}>
                      Subject Trajectory & Trend Analysis
                    </div>
                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: '8px' }}>
                      {rep.ai_analytics.subject_breakdown.map((sub, i) => (
                        <div
                          key={i}
                          style={{
                            background: '#ffffff',
                            border: '1px solid #e2e8f0',
                            borderRadius: '4px',
                            padding: '8px 10px',
                          }}
                        >
                          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                            <span style={{ fontWeight: 750, color: '#0f172a', fontSize: '0.78rem' }}>{sub.subject}</span>
                            <span
                              style={{
                                fontSize: '0.68rem',
                                fontWeight: 800,
                                padding: '1px 5px',
                                borderRadius: '3px',
                                background:
                                  sub.trend === 'improving'
                                    ? '#dcfce7'
                                    : sub.trend === 'declining'
                                    ? '#fee2e2'
                                    : '#f1f5f9',
                                color:
                                  sub.trend === 'improving'
                                    ? '#15803d'
                                    : sub.trend === 'declining'
                                    ? '#b91c1c'
                                    : '#475569',
                              }}
                            >
                              {sub.trend === 'improving' ? '↗ Improving' : sub.trend === 'declining' ? '↘ Focus' : '→ Steady'}
                            </span>
                          </div>
                          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: '4px', fontSize: '0.74rem' }}>
                            <span style={{ color: '#64748b' }}>Score: <strong>{sub.marks_scored}/{sub.marks_max}</strong></span>
                            <span style={{ fontWeight: 750, color: '#0f172a' }}>{sub.percentage}% (Gr {sub.grade})</span>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {/* AI Diagnostic Insights Grid: Strengths, Growth Areas, Faculty Roadmap */}
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px' }}>
                  {/* Strengths */}
                  <div
                    style={{
                      background: '#f0fdf4',
                      border: '1px solid #bbf7d0',
                      borderRadius: '6px',
                      padding: '10px 12px',
                    }}
                  >
                    <div style={{ fontWeight: 800, fontSize: '0.76rem', color: '#166534', display: 'flex', alignItems: 'center', gap: '4px', marginBottom: '6px' }}>
                      <span>✓</span>
                      <span>Demonstrated Academic Strengths</span>
                    </div>
                    <ul style={{ margin: 0, paddingLeft: '16px', fontSize: '0.75rem', color: '#14532d', lineHeight: 1.4 }}>
                      {rep.ai_analytics.strengths.map((str, i) => (
                        <li key={i} style={{ marginBottom: '4px' }}>{str}</li>
                      ))}
                    </ul>
                  </div>

                  {/* Growth Areas */}
                  <div
                    style={{
                      background: '#fffbeb',
                      border: '1px solid #fde68a',
                      borderRadius: '6px',
                      padding: '10px 12px',
                    }}
                  >
                    <div style={{ fontWeight: 800, fontSize: '0.76rem', color: '#92400e', display: 'flex', alignItems: 'center', gap: '4px', marginBottom: '6px' }}>
                      <span>⚠</span>
                      <span>Target Growth & Focus Areas</span>
                    </div>
                    <ul style={{ margin: 0, paddingLeft: '16px', fontSize: '0.75rem', color: '#78350f', lineHeight: 1.4 }}>
                      {rep.ai_analytics.growth_areas.map((ga, i) => (
                        <li key={i} style={{ marginBottom: '4px' }}>{ga}</li>
                      ))}
                    </ul>
                  </div>
                </div>

                {/* Faculty Recommendations Roadmap */}
                {rep.ai_analytics.faculty_recommendations?.length > 0 && (
                  <div
                    style={{
                      background: '#f8fafc',
                      border: '1px solid #cbd5e1',
                      borderRadius: '6px',
                      padding: '10px 12px',
                      marginTop: '10px',
                    }}
                  >
                    <div style={{ fontWeight: 800, fontSize: '0.76rem', color: '#1e3a8a', display: 'flex', alignItems: 'center', gap: '4px', marginBottom: '6px' }}>
                      <span>📋</span>
                      <span>CBSE Faculty Action Plan & Strategic Roadmap</span>
                    </div>
                    <div style={{ display: 'grid', gap: '4px' }}>
                      {rep.ai_analytics.faculty_recommendations.map((rec, i) => (
                        <div key={i} style={{ display: 'flex', gap: '6px', fontSize: '0.74rem', color: '#334155', lineHeight: 1.35 }}>
                          <span style={{ fontWeight: 800, color: '#2563eb' }}>{i + 1}.</span>
                          <span>{rec}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* Grading Scale Legend */}
            <div
              style={{
                background: '#ffffff',
                border: '1px solid #e2e8f0',
                borderRadius: '6px',
                padding: '8px 12px',
                marginBottom: '20px',
                fontSize: '0.70rem',
                color: '#64748b',
                display: 'flex',
                justifyContent: 'space-between',
                flexWrap: 'wrap',
                gap: '6px',
              }}
            >
              <span><strong>CBSE Scale:</strong></span>
              <span>A1 (91–100%)</span>
              <span>A2 (81–90%)</span>
              <span>B1 (71–80%)</span>
              <span>B2 (61–70%)</span>
              <span>C1 (51–60%)</span>
              <span>C2 (41–50%)</span>
              <span>D (33–40% Pass)</span>
              <span>E (Needs Improvement)</span>
            </div>

            {/* Signatures & Validation Footer */}
            <div
              style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(3, 1fr)',
                gap: '24px',
                textAlign: 'center',
                paddingTop: '20px',
              }}
            >
              <div>
                <div style={{ borderBottom: '1px dashed #64748b', marginBottom: '6px' }}></div>
                <div style={{ fontSize: '0.78rem', fontWeight: 750, color: '#0f172a' }}>
                  Faculty Mentor In-Charge
                </div>
                <div style={{ fontSize: '0.70rem', color: '#64748b' }}>Study Circle Faculty Desk</div>
              </div>

              <div>
                <div style={{ borderBottom: '1px dashed #64748b', marginBottom: '6px' }}></div>
                <div style={{ fontSize: '0.78rem', fontWeight: 750, color: '#0f172a' }}>
                  Academic Director / Branch Head
                </div>
                <div style={{ fontSize: '0.70rem', color: '#64748b' }}>{rep.student.branch_name}</div>
              </div>

              <div>
                <div style={{ borderBottom: '1px dashed #64748b', marginBottom: '6px' }}></div>
                <div style={{ fontSize: '0.78rem', fontWeight: 750, color: '#0f172a' }}>
                  Parent / Guardian Signature
                </div>
                <div style={{ fontSize: '0.70rem', color: '#64748b' }}>Acknowledged by Guardian</div>
              </div>
            </div>
          </div>

          <div className="modal-actions no-print" style={{ marginTop: '16px' }}>
            <Button variant="secondary" onClick={onClose}>
              Close
            </Button>
          </div>
        </div>
      )}
    </Modal>
  )
}
