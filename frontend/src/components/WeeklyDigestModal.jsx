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
  Modal,
  fmtDate,
  useAsync,
} from '../ui.jsx'
import { cleanPhone } from './FeeReceipt.jsx'

export function WeeklyDigestModal({ initialBatchId, branchId, onClose }) {
  const [activeTab, setActiveTab] = useState('digest') // 'digest' or 'history'
  const [selectedBatchId, setSelectedBatchId] = useState(initialBatchId || '')

  const todayStr = new Date().toLocaleDateString('sv-SE')
  const defaultStartStr = new Date(Date.now() - 6 * 86400000).toLocaleDateString('sv-SE')

  const [weekStart, setWeekStart] = useState(defaultStartStr)
  const [weekEnd, setWeekEnd] = useState(todayStr)
  const [customNote, setCustomNote] = useState('')
  const [channel, setChannel] = useState('whatsapp') // 'whatsapp', 'sms'
  const [expandedStudentId, setExpandedStudentId] = useState(null)
  const [broadcasting, setBroadcasting] = useState(false)
  const [broadcastResult, setBroadcastResult] = useState(null)
  const [dispatchingStudentId, setDispatchingStudentId] = useState(null)
  const [copiedId, setCopiedId] = useState(null)

  // Load batches for selector
  const { data: batches } = useAsync(() => api.get('/batches', { branch_id: branchId }), [branchId])

  // Load digest preview
  const previewParams = useMemo(() => {
    const p = {
      week_start: weekStart,
      week_end: weekEnd,
    }
    if (selectedBatchId) p.batch_id = selectedBatchId
    if (customNote.trim()) p.custom_note = customNote.trim()
    return p
  }, [selectedBatchId, weekStart, weekEnd, customNote])

  const {
    data: preview,
    loading: previewLoading,
    error: previewError,
    reload: reloadPreview,
  } = useAsync(
    () => api.get('/digests/preview', previewParams),
    [previewParams]
  )

  // Load history
  const historyParams = useMemo(() => {
    const p = { limit: 50 }
    if (selectedBatchId) p.batch_id = selectedBatchId
    return p
  }, [selectedBatchId])

  const {
    data: history,
    loading: historyLoading,
    error: historyError,
    reload: reloadHistory,
  } = useAsync(
    () => api.get('/digests/history', historyParams),
    [historyParams]
  )

  const handleCopyMessage = (studentId, text) => {
    navigator.clipboard.writeText(text)
    setCopiedId(studentId)
    setTimeout(() => setCopiedId(null), 2500)
  }

  const handleShareWhatsAppDirect = (url) => {
    if (!url) return
    window.open(url, '_blank')
  }

  const handleSingleDispatch = async (student) => {
    setDispatchingStudentId(student.student_id)
    try {
      await api.post('/digests/dispatch', {
        student_ids: [student.student_id],
        batch_id: selectedBatchId ? Number(selectedBatchId) : null,
        week_start: weekStart,
        week_end: weekEnd,
        channel: channel,
        custom_note: customNote.trim() || undefined,
      })
      // If whatsapp, also open the link
      if (channel === 'whatsapp' && student.whatsapp_url) {
        window.open(student.whatsapp_url, '_blank')
      }
      reloadPreview()
      reloadHistory()
    } catch (err) {
      alert(err.message || 'Failed to dispatch weekly digest')
    } finally {
      setDispatchingStudentId(null)
    }
  }

  const handleBatchBroadcast = async () => {
    if (!preview?.students?.length) return
    const count = preview.students.length
    if (
      !window.confirm(
        `Dispatch weekly academic performance digest to ${count} parent(s) via ${channel.toUpperCase()}?`
      )
    ) {
      return
    }

    setBroadcasting(true)
    setBroadcastResult(null)
    try {
      const res = await api.post('/digests/dispatch', {
        batch_id: selectedBatchId ? Number(selectedBatchId) : null,
        student_ids: preview.students.map((s) => s.student_id),
        week_start: weekStart,
        week_end: weekEnd,
        channel: channel,
        custom_note: customNote.trim() || undefined,
      })
      setBroadcastResult(res)
      reloadPreview()
      reloadHistory()
    } catch (err) {
      alert(err.message || 'Broadcast failed')
    } finally {
      setBroadcasting(false)
    }
  }

  return (
    <Modal
      title="Weekly Student Academic Digest (WhatsApp & SMS)"
      onClose={onClose}
    >
      {/* Navigation Tabs */}
      <div
        style={{
          display: 'flex',
          gap: '8px',
          borderBottom: '1px solid var(--border)',
          paddingBottom: '12px',
          marginBottom: '16px',
        }}
      >
        <button
          type="button"
          onClick={() => setActiveTab('digest')}
          className={`btn ${activeTab === 'digest' ? 'btn-primary' : 'btn-secondary'}`}
          style={{ padding: '6px 14px', fontSize: '0.84rem' }}
        >
          <Icon name="award" size={14} />
          <span>Weekly Digest Dispatch</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('history')}
          className={`btn ${activeTab === 'history' ? 'btn-primary' : 'btn-secondary'}`}
          style={{ padding: '6px 14px', fontSize: '0.84rem' }}
        >
          <Icon name="calendar" size={14} />
          <span>Audit Log & History</span>
        </button>
      </div>

      {activeTab === 'digest' && (
        <div>
          {/* Controls & Configuration Bar */}
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))',
              gap: '12px',
              background: 'var(--panel-subtle)',
              padding: '14px',
              borderRadius: 'var(--radius)',
              border: '1px solid var(--border)',
              marginBottom: '16px',
            }}
          >
            <Field label="Batch">
              <select
                value={selectedBatchId}
                onChange={(e) => setSelectedBatchId(e.target.value)}
              >
                <option value="">All Batches in Branch</option>
                {(batches || []).map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.name} (Class {b.class_level})
                  </option>
                ))}
              </select>
            </Field>

            <Field label="Week Start">
              <input
                type="date"
                value={weekStart}
                onChange={(e) => setWeekStart(e.target.value)}
              />
            </Field>

            <Field label="Week End">
              <input
                type="date"
                value={weekEnd}
                onChange={(e) => setWeekEnd(e.target.value)}
              />
            </Field>

            <Field label="Delivery Channel">
              <select
                value={channel}
                onChange={(e) => setChannel(e.target.value)}
              >
                <option value="whatsapp">WhatsApp (Rich Text)</option>
                <option value="sms">SMS Text</option>
              </select>
            </Field>

            <div style={{ gridColumn: '1 / -1' }}>
              <Field label="Custom Faculty Announcement Note (Appended to All Digests)">
                <input
                  type="text"
                  placeholder="e.g. CBSE Term Prelim Mock Exams begin next Monday. Revise electrostatics formula sheet."
                  value={customNote}
                  onChange={(e) => setCustomNote(e.target.value)}
                />
              </Field>
            </div>
          </div>

          {/* Broadcast Result Banner */}
          {broadcastResult && (
            <div
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                padding: '12px 16px',
                background: 'rgba(34, 197, 94, 0.1)',
                border: '1px solid rgba(34, 197, 94, 0.3)',
                borderRadius: 'var(--radius)',
                marginBottom: '16px',
              }}
            >
              <div>
                <strong style={{ color: 'var(--ok)' }}>
                  ✓ Successfully Dispatched to {broadcastResult.dispatched_count} Parent(s)
                </strong>
                <div className="muted" style={{ fontSize: '0.78rem' }}>
                  Weekly academic digests recorded to notification history log.
                </div>
              </div>
              <Button variant="secondary" onClick={() => setBroadcastResult(null)}>
                Dismiss
              </Button>
            </div>
          )}

          {/* KPI Summary Tiles */}
          {preview && (
            <div
              style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(auto-fit, minmax(130px, 1fr))',
                gap: '10px',
                marginBottom: '16px',
              }}
            >
              <div
                style={{
                  background: 'var(--panel)',
                  padding: '10px 14px',
                  borderRadius: 'var(--radius)',
                  border: '1px solid var(--border)',
                }}
              >
                <div className="muted" style={{ fontSize: '0.72rem', fontWeight: 700 }}>
                  STUDENTS
                </div>
                <div style={{ fontSize: '1.3rem', fontWeight: 850, marginTop: '2px' }}>
                  {preview.total_students}
                </div>
                <div className="muted" style={{ fontSize: '0.72rem' }}>Targeted Ward(s)</div>
              </div>

              <div
                style={{
                  background: 'var(--panel)',
                  padding: '10px 14px',
                  borderRadius: 'var(--radius)',
                  border: '1px solid var(--border)',
                }}
              >
                <div className="muted" style={{ fontSize: '0.72rem', fontWeight: 700 }}>
                  WEEKLY ATTENDANCE
                </div>
                <div
                  style={{
                    fontSize: '1.3rem',
                    fontWeight: 850,
                    color: preview.avg_attendance_pct >= 75 ? 'var(--ok)' : 'var(--bad)',
                    marginTop: '2px',
                  }}
                >
                  {preview.avg_attendance_pct}%
                </div>
                <div className="muted" style={{ fontSize: '0.72rem' }}>Cohort Average</div>
              </div>

              <div
                style={{
                  background: 'var(--panel)',
                  padding: '10px 14px',
                  borderRadius: 'var(--radius)',
                  border: '1px solid var(--border)',
                }}
              >
                <div className="muted" style={{ fontSize: '0.72rem', fontWeight: 700 }}>
                  TESTS CONDUCTED
                </div>
                <div style={{ fontSize: '1.3rem', fontWeight: 850, color: 'var(--accent)', marginTop: '2px' }}>
                  {preview.total_tests_conducted}
                </div>
                <div className="muted" style={{ fontSize: '0.72rem' }}>In this 7-day window</div>
              </div>

              <div
                style={{
                  background: 'var(--panel)',
                  padding: '10px 14px',
                  borderRadius: 'var(--radius)',
                  border: '1px solid var(--border)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                <Button
                  variant="primary"
                  onClick={handleBatchBroadcast}
                  busy={broadcasting}
                  disabled={previewLoading || !preview.students.length}
                >
                  <Icon name="whatsapp" size={16} />
                  <span>Broadcast All ({preview.total_students})</span>
                </Button>
              </div>
            </div>
          )}

          <ErrorNote error={previewError} />
          {previewLoading && <Loading label="Compiling weekly student progress reports..." />}

          {/* Student Cards List */}
          {preview && preview.students.length === 0 && (
            <Empty title="No students found">
              No active students found in the selected batch or date range.
            </Empty>
          )}

          {preview && preview.students.length > 0 && (
            <div style={{ display: 'grid', gap: '10px', maxHeight: '55vh', overflowY: 'auto' }}>
              {preview.students.map((st) => {
                const isExpanded = expandedStudentId === st.student_id
                const attTone =
                  st.attendance.percentage >= 90
                    ? 'ok'
                    : st.attendance.percentage >= 75
                    ? 'neutral'
                    : 'bad'

                return (
                  <div
                    key={st.student_id}
                    style={{
                      background: 'var(--panel)',
                      border: '1px solid var(--border)',
                      borderRadius: 'var(--radius)',
                      padding: '12px 14px',
                    }}
                  >
                    {/* Header Row */}
                    <div
                      style={{
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'flex-start',
                        flexWrap: 'wrap',
                        gap: '8px',
                      }}
                    >
                      <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                        <Avatar name={st.student_name} size={36} />
                        <div>
                          <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                            <span style={{ fontWeight: 750, fontSize: '0.94rem' }}>
                              {st.student_name}
                            </span>
                            <span className="badge badge-neutral" style={{ fontSize: '0.72rem' }}>
                              {st.admission_no}
                            </span>
                            <span className="badge badge-neutral" style={{ fontSize: '0.72rem' }}>
                              Class {st.class_level}
                            </span>
                          </div>
                          <div className="muted" style={{ fontSize: '0.76rem', marginTop: '2px' }}>
                            Parent: <strong>{st.guardian_name || 'Guardian'}</strong> ({st.guardian_phone || 'No phone'})
                          </div>
                        </div>
                      </div>

                      <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                        {st.last_sent_at ? (
                          <span
                            className="badge badge-ok"
                            style={{ fontSize: '0.72rem' }}
                            title={`Dispatched on ${fmtDate(st.last_sent_at)}`}
                          >
                            ✓ Sent ({st.last_channel})
                          </span>
                        ) : (
                          <span className="badge badge-neutral" style={{ fontSize: '0.72rem' }}>
                            Pending
                          </span>
                        )}

                        <Button
                          variant="secondary"
                          style={{ padding: '5px 10px', fontSize: '0.76rem' }}
                          onClick={() => setExpandedStudentId(isExpanded ? null : st.student_id)}
                        >
                          {isExpanded ? 'Hide Preview' : 'Preview Message'}
                        </Button>

                        <Button
                          variant="primary"
                          style={{ padding: '5px 12px', fontSize: '0.76rem' }}
                          busy={dispatchingStudentId === st.student_id}
                          onClick={() => handleSingleDispatch(st)}
                        >
                          <Icon name="whatsapp" size={14} />
                          <span>Dispatch</span>
                        </Button>
                      </div>
                    </div>

                    {/* Quick Metrics Badges */}
                    <div
                      style={{
                        display: 'flex',
                        flexWrap: 'wrap',
                        gap: '8px',
                        marginTop: '10px',
                        fontSize: '0.76rem',
                      }}
                    >
                      <span className={`badge badge-${attTone}`}>
                        Attended {st.attendance.present + st.attendance.late}/{st.attendance.total_classes} ({st.attendance.percentage}%) • {st.attendance.status_label}
                      </span>

                      {st.weekly_exams.length > 0 ? (
                        <span className="badge badge-ok">
                          {st.weekly_exams.length} Test(s) Scored
                        </span>
                      ) : (
                        <span className="badge badge-neutral">No Tests This Week</span>
                      )}

                      {st.upcoming_exams.length > 0 && (
                        <span className="badge badge-neutral" style={{ border: '1px dashed var(--border)' }}>
                          ⏳ {st.upcoming_exams.length} Upcoming Test(s)
                        </span>
                      )}
                    </div>

                    {/* Expanded Preview Bubble */}
                    {isExpanded && (
                      <div
                        style={{
                          marginTop: '12px',
                          padding: '12px 14px',
                          background: '#f0fdf4',
                          border: '1.5px solid #86efac',
                          borderRadius: '8px',
                          color: '#0f172a',
                          fontFamily: 'monospace, system-ui',
                          fontSize: '0.80rem',
                          whiteSpace: 'pre-wrap',
                          position: 'relative',
                        }}
                      >
                        <div
                          style={{
                            display: 'flex',
                            justifyContent: 'space-between',
                            alignItems: 'center',
                            borderBottom: '1px solid #bbf7d0',
                            paddingBottom: '6px',
                            marginBottom: '8px',
                            fontFamily: 'system-ui',
                            fontSize: '0.74rem',
                            fontWeight: 750,
                            color: '#166534',
                          }}
                        >
                          <span>WhatsApp Direct Parent Message</span>
                          <div style={{ display: 'flex', gap: '6px' }}>
                            <Button
                              variant="secondary"
                              style={{ padding: '2px 8px', fontSize: '0.72rem' }}
                              onClick={() => handleCopyMessage(st.student_id, st.whatsapp_message)}
                            >
                              {copiedId === st.student_id ? '✓ Copied' : 'Copy Text'}
                            </Button>
                            <Button
                              variant="primary"
                              style={{ padding: '2px 8px', fontSize: '0.72rem' }}
                              onClick={() => handleShareWhatsAppDirect(st.whatsapp_url)}
                            >
                              Open in WhatsApp
                            </Button>
                          </div>
                        </div>

                        <div>{st.whatsapp_message}</div>
                      </div>
                    )}
                  </div>
                )
              })}
            </div>
          )}
        </div>
      )}

      {/* History Tab */}
      {activeTab === 'history' && (
        <div>
          <ErrorNote error={historyError} />
          {historyLoading && <Loading label="Loading weekly digest dispatch history..." />}

          {history && history.length === 0 && (
            <Empty title="No dispatch history yet">
              Dispatched weekly academic digests to parents will appear in this audit log.
            </Empty>
          )}

          {history && history.length > 0 && (
            <div style={{ maxHeight: '60vh', overflowY: 'auto', border: '1px solid var(--border)', borderRadius: 'var(--radius)' }}>
              <table className="data-table" style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.82rem' }}>
                <thead>
                  <tr style={{ background: 'var(--panel-subtle)', borderBottom: '1px solid var(--border)', textAlign: 'left' }}>
                    <th style={{ padding: '10px 12px' }}>Student</th>
                    <th style={{ padding: '10px 12px' }}>Week Covered</th>
                    <th style={{ padding: '10px 12px' }}>Channel</th>
                    <th style={{ padding: '10px 12px' }}>Recipient</th>
                    <th style={{ padding: '10px 12px' }}>Weekly Summary</th>
                    <th style={{ padding: '10px 12px' }}>Sent By</th>
                    <th style={{ padding: '10px 12px' }}>Timestamp</th>
                  </tr>
                </thead>
                <tbody>
                  {history.map((h) => (
                    <tr key={h.id} style={{ borderBottom: '1px solid var(--border)' }}>
                      <td style={{ padding: '8px 12px', fontWeight: 650 }}>
                        <div>{h.student_name}</div>
                        <div className="muted" style={{ fontSize: '0.72rem' }}>{h.admission_no} • {h.batch_name}</div>
                      </td>
                      <td style={{ padding: '8px 12px' }}>
                        {fmtDate(h.week_start)} – {fmtDate(h.week_end)}
                      </td>
                      <td style={{ padding: '8px 12px' }}>
                        <span className={`badge badge-${h.channel === 'whatsapp' ? 'ok' : 'neutral'}`} style={{ textTransform: 'uppercase', fontSize: '0.70rem' }}>
                          {h.channel}
                        </span>
                      </td>
                      <td style={{ padding: '8px 12px' }}>
                        <div>{h.recipient_name}</div>
                        <div className="muted" style={{ fontSize: '0.72rem' }}>{h.recipient_phone}</div>
                      </td>
                      <td style={{ padding: '8px 12px' }}>
                        <div style={{ color: 'var(--ok)', fontWeight: 650 }}>Att: {h.attendance_summary}</div>
                        <div className="muted" style={{ fontSize: '0.72rem' }}>{h.exams_summary}</div>
                      </td>
                      <td style={{ padding: '8px 12px', color: 'var(--text-secondary)' }}>
                        {h.sent_by_name}
                      </td>
                      <td style={{ padding: '8px 12px', color: 'var(--text-secondary)', whiteSpace: 'nowrap' }}>
                        {fmtDate(h.created_at)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      <div className="modal-actions" style={{ marginTop: '16px' }}>
        <Button variant="secondary" onClick={onClose}>
          Close
        </Button>
      </div>
    </Modal>
  )
}
