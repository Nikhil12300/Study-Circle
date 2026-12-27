import { useState, useMemo } from 'react'
import { api } from '../api.js'
import {
  Avatar,
  Badge,
  Button,
  Empty,
  ErrorNote,
  Icon,
  Loading,
  Modal,
  fmtDate,
  useAsync,
} from '../ui.jsx'

export function AttendanceAlertsModal({ batchId, branchId, date, initialTab = 'daily', onClose }) {
  const [activeTab, setActiveTab] = useState(initialTab) // 'daily' or 'defaulters'

  // Daily Alerts State
  const dailyUrl = batchId ? '/attendance/alerts' : '/attendance/branch-alerts'
  const dailyParams = batchId
    ? { batch_id: batchId, on_date: date }
    : { branch_id: branchId, on_date: date }

  const {
    data: alerts,
    loading: alertsLoading,
    error: alertsError,
    reload: reloadAlerts,
  } = useAsync(() => api.get(dailyUrl, dailyParams), [dailyUrl, batchId, branchId, date])

  const [filterStatus, setFilterStatus] = useState('all') // 'all', 'absent', 'late'
  const [customNotes, setCustomNotes] = useState({})
  const [editingId, setEditingId] = useState(null)
  const [copiedId, setCopiedId] = useState(null)
  const [broadcastingDaily, setBroadcastingDaily] = useState(false)
  const [dailyBroadcastResult, setDailyBroadcastResult] = useState(null)

  // Defaulters State
  const [riskFilter, setRiskFilter] = useState('all') // 'all', 'critical', 'warning', 'defaulters_only'
  const [defaulterSearch, setDefaulterSearch] = useState('')
  const [notifyingStudentId, setNotifyingStudentId] = useState(null)
  const [defaulterResult, setDefaulterResult] = useState(null)
  const [previewDefaulterId, setPreviewDefaulterId] = useState(null)

  const {
    data: defaulters,
    loading: defaultersLoading,
    error: defaultersError,
    reload: reloadDefaulters,
  } = useAsync(async () => {
    let url = '/attendance/defaulters?risk_level=all'
    if (branchId) url += `&branch_id=${branchId}`
    return (await api.get(url)) || []
  }, [branchId])

  const { data: defaulterSummary, reload: reloadDefSummary } = useAsync(async () => {
    let url = '/attendance/defaulters/summary'
    if (branchId) url += `?branch_id=${branchId}`
    return await api.get(url)
  }, [branchId])

  // Daily filtered list
  const filteredAlerts = useMemo(() => {
    if (!alerts) return []
    if (filterStatus === 'absent') return alerts.filter((a) => a.status === 'absent')
    if (filterStatus === 'late') return alerts.filter((a) => a.status === 'late')
    return alerts
  }, [alerts, filterStatus])

  const absentCount = useMemo(() => (alerts || []).filter((a) => a.status === 'absent').length, [alerts])
  const lateCount = useMemo(() => (alerts || []).filter((a) => a.status === 'late').length, [alerts])
  const dailyPendingCount = useMemo(() => (alerts || []).filter((a) => !a.alert_sent_at).length, [alerts])

  // Defaulters filtered list
  const filteredDefaulters = useMemo(() => {
    if (!defaulters) return []
    return defaulters.filter((d) => {
      if (riskFilter === 'critical' && d.risk_level !== 'critical') return false
      if (riskFilter === 'warning' && d.risk_level !== 'warning') return false
      if (riskFilter === 'defaulters_only' && !d.is_cbse_defaulter) return false

      if (defaulterSearch.trim()) {
        const q = defaulterSearch.toLowerCase()
        const match =
          d.student_name.toLowerCase().includes(q) ||
          d.admission_no.toLowerCase().includes(q) ||
          d.guardian_name.toLowerCase().includes(q) ||
          d.guardian_phone.includes(q) ||
          d.class_level.toLowerCase().includes(q)
        if (!match) return false
      }
      return true
    })
  }, [defaulters, riskFilter, defaulterSearch])

  // Actions: Daily single dispatch
  const handleDispatchDaily = async (item, channel = 'whatsapp') => {
    const custom = customNotes[item.record_id]
    const destUrl = channel === 'whatsapp' ? item.whatsapp_url : item.sms_url

    // Open native application
    window.open(destUrl, '_blank', 'noopener,noreferrer')

    try {
      await api.post(`/attendance/alerts/${item.record_id}/dispatch`, {
        channel,
        custom_note: custom || null,
      })
      await reloadAlerts()
    } catch (err) {
      console.error('Failed to log alert dispatch:', err)
    }
  }

  // Actions: Daily batch broadcast
  const handleBroadcastDaily = async (channel = 'whatsapp') => {
    if (!window.confirm(`Broadcast ${channel.toUpperCase()} alerts to all pending students for ${fmtDate(date)}?`)) {
      return
    }
    setBroadcastingDaily(true)
    setDailyBroadcastResult(null)
    try {
      const payload = {
        batch_id: batchId || null,
        branch_id: branchId || null,
        on_date: date,
        channel,
        force_all: false,
      }
      const res = await api.post('/attendance/alerts/broadcast', payload)
      setDailyBroadcastResult(`✓ Dispatched ${res.dispatched_count} ${channel.toUpperCase()} alert(s) successfully!`)
      await reloadAlerts()
    } catch (err) {
      alert(err?.message || 'Failed to broadcast alerts')
    } finally {
      setBroadcastingDaily(false)
    }
  }

  // Actions: Defaulter notification dispatch
  const handleNotifyDefaulter = async (item, channel = 'whatsapp') => {
    setNotifyingStudentId(item.student_id)
    setDefaulterResult(null)
    const destUrl = channel === 'whatsapp' ? item.whatsapp_url : item.sms_url
    window.open(destUrl, '_blank', 'noopener,noreferrer')

    try {
      await api.post(`/attendance/defaulters/${item.student_id}/notify`, { channel })
      setDefaulterResult(`✓ Official Defaulter Warning Letter dispatched to ${item.guardian_name}!`)
      await reloadDefaulters()
      await reloadDefSummary()
    } catch (err) {
      alert(err?.message || 'Failed to dispatch defaulter notice')
    } finally {
      setNotifyingStudentId(null)
    }
  }

  const handleCopy = (id, message) => {
    navigator.clipboard.writeText(message)
    setCopiedId(id)
    setTimeout(() => setCopiedId(null), 2500)
  }

  return (
    <Modal
      title={
        activeTab === 'daily'
          ? `Daily Roll Call Attendance Gateway • ${fmtDate(date)}`
          : '🚨 CBSE Attendance Defaulters Gateway (<75%)'
      }
      onClose={onClose}
    >
      <div style={{ display: 'flex', flexDirection: 'column', gap: '14px', maxWidth: '780px' }}>
        {/* Navigation Tabs Header */}
        <div style={{ display: 'flex', borderBottom: '1px solid #e2e8f0', gap: '8px' }}>
          <button
            type="button"
            className="chip"
            style={{
              padding: '8px 16px',
              fontSize: '13px',
              fontWeight: 650,
              cursor: 'pointer',
              borderBottom: activeTab === 'daily' ? '3px solid #2563eb' : '3px solid transparent',
              background: activeTab === 'daily' ? '#eff6ff' : 'transparent',
              color: activeTab === 'daily' ? '#1d4ed8' : '#64748b',
              borderRadius: '6px 6px 0 0',
            }}
            onClick={() => setActiveTab('daily')}
          >
            📋 Daily Roll Call Alerts ({alerts?.length || 0})
          </button>

          <button
            type="button"
            className="chip"
            style={{
              padding: '8px 16px',
              fontSize: '13px',
              fontWeight: 650,
              cursor: 'pointer',
              borderBottom: activeTab === 'defaulters' ? '3px solid #dc2626' : '3px solid transparent',
              background: activeTab === 'defaulters' ? '#fef2f2' : 'transparent',
              color: activeTab === 'defaulters' ? '#b91c1c' : '#64748b',
              borderRadius: '6px 6px 0 0',
            }}
            onClick={() => setActiveTab('defaulters')}
          >
            🚨 CBSE Defaulters Gateway ({defaulterSummary?.total_defaulters ?? '...'})
          </button>
        </div>

        {/* ------------------------------------------------------------- */}
        {/* TAB 1: DAILY ROLL CALL ALERTS                                 */}
        {/* ------------------------------------------------------------- */}
        {activeTab === 'daily' && (
          <>
            <ErrorNote error={alertsError} onRetry={reloadAlerts} />

            {/* Broadcast Action Bar */}
            <div
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                flexWrap: 'wrap',
                gap: '12px',
                padding: '12px 16px',
                background: '#f8fafc',
                border: '1px solid #e2e8f0',
                borderRadius: '8px',
              }}
            >
              <div>
                <div style={{ fontWeight: 700, fontSize: '13px', color: '#0f172a' }}>
                  {batchId && alerts?.[0] ? `${alerts[0].batch_name} (${alerts[0].subject})` : 'Branch Roll Call Alerts'}
                </div>
                <div style={{ fontSize: '12px', color: '#64748b', marginTop: '2px' }}>
                  Date: <strong>{fmtDate(date)}</strong> &bull; Total: <strong>{alerts?.length || 0}</strong> &bull; Pending: <strong>{dailyPendingCount}</strong>
                </div>
              </div>

              {/* Broadcast actions */}
              <div style={{ display: 'flex', gap: '8px' }}>
                <button
                  type="button"
                  className="btn btn-primary"
                  style={{
                    background: '#16a34a',
                    borderColor: '#15803d',
                    fontSize: '11px',
                    padding: '5px 12px',
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '6px',
                  }}
                  disabled={broadcastingDaily || dailyPendingCount === 0}
                  onClick={() => handleBroadcastDaily('whatsapp')}
                >
                  <Icon name="whatsapp" size={14} />
                  <span>Broadcast WhatsApp ({dailyPendingCount})</span>
                </button>

                <button
                  type="button"
                  className="btn btn-secondary"
                  style={{ fontSize: '11px', padding: '5px 12px' }}
                  disabled={broadcastingDaily || dailyPendingCount === 0}
                  onClick={() => handleBroadcastDaily('sms')}
                >
                  📱 Broadcast SMS ({dailyPendingCount})
                </button>
              </div>
            </div>

            {dailyBroadcastResult && (
              <div style={{ padding: '8px 12px', background: '#ecfdf5', border: '1px solid #a7f3d0', borderRadius: '6px', color: '#065f46', fontSize: '12px' }}>
                {dailyBroadcastResult}
              </div>
            )}

            {/* Status Filter Chips */}
            <div style={{ display: 'flex', gap: '8px' }}>
              <button
                type="button"
                className={`pill ${filterStatus === 'all' ? 'pill-blue' : ''}`}
                style={{ cursor: 'pointer', border: filterStatus === 'all' ? 'none' : '1px solid #cbd5e1', background: filterStatus === 'all' ? undefined : '#fff', color: filterStatus === 'all' ? undefined : '#475569' }}
                onClick={() => setFilterStatus('all')}
              >
                All Alerts ({alerts?.length || 0})
              </button>
              <button
                type="button"
                className={`pill ${filterStatus === 'absent' ? 'pill-red' : ''}`}
                style={{ cursor: 'pointer', border: filterStatus === 'absent' ? 'none' : '1px solid #cbd5e1', background: filterStatus === 'absent' ? undefined : '#fff', color: filterStatus === 'absent' ? undefined : '#475569' }}
                onClick={() => setFilterStatus('absent')}
              >
                Absent ({absentCount})
              </button>
              <button
                type="button"
                className={`pill ${filterStatus === 'late' ? 'pill-amber' : ''}`}
                style={{ cursor: 'pointer', border: filterStatus === 'late' ? 'none' : '1px solid #cbd5e1', background: filterStatus === 'late' ? undefined : '#fff', color: filterStatus === 'late' ? undefined : '#475569' }}
                onClick={() => setFilterStatus('late')}
              >
                Late ({lateCount})
              </button>
            </div>

            {alertsLoading && <Loading label="Loading attendance alerts list..." />}

            {!alertsLoading && filteredAlerts.length === 0 && (
              <Empty title="No absent or late students!">
                All students enrolled in this roll call were present on {fmtDate(date)}.
              </Empty>
            )}

            {/* Daily Alerts List */}
            {filteredAlerts.length > 0 && (
              <div style={{ maxHeight: '420px', overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: '10px' }}>
                {filteredAlerts.map((item) => {
                  const isSent = Boolean(item.alert_sent_at)
                  const isEditing = editingId === item.record_id
                  const customNote = customNotes[item.record_id] || ''

                  return (
                    <div
                      key={item.record_id}
                      style={{
                        padding: '12px 14px',
                        background: isSent ? '#f8fafc' : '#ffffff',
                        border: isSent ? '1px solid #e2e8f0' : '1px solid #bfdbfe',
                        borderRadius: '8px',
                        boxShadow: '0 1px 3px rgba(0,0,0,0.03)',
                        display: 'flex',
                        flexDirection: 'column',
                        gap: '8px',
                      }}
                    >
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: '8px' }}>
                        <div>
                          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                            <span style={{ fontWeight: 700, fontSize: '14px', color: '#0f172a' }}>{item.student_name}</span>
                            <span className={`pill ${item.status === 'absent' ? 'pill-red' : 'pill-amber'}`} style={{ fontSize: '11px', textTransform: 'uppercase' }}>
                              {item.status}
                            </span>
                            {isSent ? (
                              <span className="pill pill-green" style={{ fontSize: '11px' }}>
                                ✓ {item.alert_channel?.toUpperCase() || 'SENT'} Dispatched
                              </span>
                            ) : (
                              <span className="pill pill-amber" style={{ fontSize: '11px' }}>
                                ⏳ Pending Alert
                              </span>
                            )}
                          </div>

                          <div style={{ fontSize: '12px', color: '#64748b', marginTop: '2px' }}>
                            Adm: <strong>{item.admission_no}</strong> &bull; Class: <strong>{item.class_level}</strong> &bull; Guardian: <strong>{item.guardian_name || 'Parent'}</strong> (📞 +{item.guardian_phone || 'N/A'})
                          </div>
                        </div>

                        {/* Action buttons */}
                        <div style={{ display: 'flex', gap: '6px', alignItems: 'center' }}>
                          <button
                            type="button"
                            className="btn btn-secondary"
                            onClick={() => handleCopy(item.record_id, item.formatted_message)}
                            style={{ fontSize: '11px', padding: '4px 8px' }}
                            title="Copy text"
                          >
                            <Icon name="copy" size={13} />
                            <span>{copiedId === item.record_id ? '✓' : 'Copy'}</span>
                          </button>

                          <button
                            type="button"
                            className="btn btn-secondary"
                            onClick={() => handleDispatchDaily(item, 'sms')}
                            style={{ fontSize: '11px', padding: '4px 10px' }}
                          >
                            📱 SMS
                          </button>

                          <button
                            type="button"
                            className="btn btn-primary"
                            onClick={() => handleDispatchDaily(item, 'whatsapp')}
                            style={{
                              padding: '4px 10px',
                              fontSize: '11px',
                              background: '#16a34a',
                              borderColor: '#15803d',
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: '4px',
                            }}
                          >
                            <Icon name="whatsapp" size={14} />
                            <span>WhatsApp</span>
                          </button>
                        </div>
                      </div>

                      {/* Message preview */}
                      <div style={{ background: '#f8fafc', padding: '8px 10px', borderRadius: '6px', fontSize: '12px', fontFamily: 'monospace', whiteSpace: 'pre-wrap', color: '#334155' }}>
                        {item.formatted_message}
                        {customNote && (
                          <div style={{ color: '#2563eb', marginTop: '4px', fontWeight: 650 }}>
                            Teacher's Note: {customNote}
                          </div>
                        )}
                      </div>

                      <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
                        <button
                          type="button"
                          className="link"
                          onClick={() => setEditingId(isEditing ? null : item.record_id)}
                          style={{ fontSize: '11px' }}
                        >
                          {isEditing ? 'Done Editing' : '+ Add Custom Note'}
                        </button>
                      </div>

                      {isEditing && (
                        <input
                          type="text"
                          placeholder="Add custom note to message..."
                          value={customNote}
                          onChange={(e) => setCustomNotes({ ...customNotes, [item.record_id]: e.target.value })}
                          style={{ width: '100%', padding: '6px 8px', fontSize: '12px' }}
                        />
                      )}
                    </div>
                  )
                })}
              </div>
            )}
          </>
        )}

        {/* ------------------------------------------------------------- */}
        {/* TAB 2: CBSE ATTENDANCE DEFAULTERS GATEWAY (<75%)              */}
        {/* ------------------------------------------------------------- */}
        {activeTab === 'defaulters' && (
          <>
            <ErrorNote error={defaultersError} onRetry={reloadDefaulters} />

            {/* Defaulter Metrics Bar */}
            {defaulterSummary && (
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(160px, 1fr))', gap: '10px' }}>
                <div style={{ padding: '12px', background: '#fef2f2', border: '1px solid #fecaca', borderRadius: '8px', textAlign: 'center' }}>
                  <div style={{ fontSize: '11px', color: '#991b1b', fontWeight: 600, textTransform: 'uppercase' }}>
                    Total Defaulters (&lt;75%)
                  </div>
                  <div style={{ fontSize: '24px', fontWeight: 700, color: '#dc2626', marginTop: '2px' }}>
                    {defaulterSummary.total_defaulters}
                  </div>
                  <div style={{ fontSize: '11px', color: '#7f1d1d' }}>CBSE Board Risk</div>
                </div>

                <div style={{ padding: '12px', background: '#fff1f2', border: '1px solid #ffe4e6', borderRadius: '8px', textAlign: 'center' }}>
                  <div style={{ fontSize: '11px', color: '#9f1239', fontWeight: 600, textTransform: 'uppercase' }}>
                    Critical Risk (&lt;60%)
                  </div>
                  <div style={{ fontSize: '24px', fontWeight: 700, color: '#e11d48', marginTop: '2px' }}>
                    {defaulterSummary.critical_risk_count}
                  </div>
                  <div style={{ fontSize: '11px', color: '#881337' }}>Immediate Action</div>
                </div>

                <div style={{ padding: '12px', background: '#fffbeb', border: '1px solid #fef3c7', borderRadius: '8px', textAlign: 'center' }}>
                  <div style={{ fontSize: '11px', color: '#92400e', fontWeight: 600, textTransform: 'uppercase' }}>
                    Warning (60-74%)
                  </div>
                  <div style={{ fontSize: '24px', fontWeight: 700, color: '#d97706', marginTop: '2px' }}>
                    {defaulterSummary.warning_risk_count}
                  </div>
                  <div style={{ fontSize: '11px', color: '#78350f' }}>Borderline Attendance</div>
                </div>

                <div style={{ padding: '12px', background: '#f0fdf4', border: '1px solid #bbf7d0', borderRadius: '8px', textAlign: 'center' }}>
                  <div style={{ fontSize: '11px', color: '#166534', fontWeight: 600, textTransform: 'uppercase' }}>
                    Notified Today
                  </div>
                  <div style={{ fontSize: '24px', fontWeight: 700, color: '#16a34a', marginTop: '2px' }}>
                    {defaulterSummary.notified_today_count}
                  </div>
                  <div style={{ fontSize: '11px', color: '#14532d' }}>Logged Alerts</div>
                </div>
              </div>
            )}

            {defaulterResult && (
              <div style={{ padding: '8px 12px', background: '#ecfdf5', border: '1px solid #a7f3d0', borderRadius: '6px', color: '#065f46', fontSize: '12px' }}>
                {defaulterResult}
              </div>
            )}

            {/* Filter Pills & Search */}
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '10px' }}>
              <div style={{ display: 'flex', gap: '6px' }}>
                <button
                  type="button"
                  className={`pill ${riskFilter === 'all' ? 'pill-blue' : ''}`}
                  style={{ cursor: 'pointer', border: riskFilter === 'all' ? 'none' : '1px solid #cbd5e1', background: riskFilter === 'all' ? undefined : '#fff', color: riskFilter === 'all' ? undefined : '#475569' }}
                  onClick={() => setRiskFilter('all')}
                >
                  All Active ({defaulters?.length || 0})
                </button>
                <button
                  type="button"
                  className={`pill ${riskFilter === 'critical' ? 'pill-red' : ''}`}
                  style={{ cursor: 'pointer', border: riskFilter === 'critical' ? 'none' : '1px solid #cbd5e1', background: riskFilter === 'critical' ? undefined : '#fff', color: riskFilter === 'critical' ? undefined : '#475569' }}
                  onClick={() => setRiskFilter('critical')}
                >
                  Critical (&lt;60%)
                </button>
                <button
                  type="button"
                  className={`pill ${riskFilter === 'warning' ? 'pill-amber' : ''}`}
                  style={{ cursor: 'pointer', border: riskFilter === 'warning' ? 'none' : '1px solid #cbd5e1', background: riskFilter === 'warning' ? undefined : '#fff', color: riskFilter === 'warning' ? undefined : '#475569' }}
                  onClick={() => setRiskFilter('warning')}
                >
                  Warning (60-74%)
                </button>
                <button
                  type="button"
                  className={`pill ${riskFilter === 'defaulters_only' ? 'pill-purple' : ''}`}
                  style={{ cursor: 'pointer', border: riskFilter === 'defaulters_only' ? 'none' : '1px solid #cbd5e1', background: riskFilter === 'defaulters_only' ? undefined : '#fff', color: riskFilter === 'defaulters_only' ? undefined : '#475569' }}
                  onClick={() => setRiskFilter('defaulters_only')}
                >
                  All Defaulters (&lt;75%)
                </button>
              </div>

              <input
                type="text"
                placeholder="Search student, parent, roll no…"
                value={defaulterSearch}
                onChange={(e) => setDefaulterSearch(e.target.value)}
                style={{ fontSize: '12px', padding: '6px 10px', width: '210px' }}
              />
            </div>

            {defaultersLoading && <Loading label="Analyzing CBSE attendance records & streaks..." />}

            {!defaultersLoading && filteredDefaulters.length === 0 && (
              <Empty title="No students match this defaulter filter">
                All students meet the 75% CBSE attendance requirement or match your search criteria.
              </Empty>
            )}

            {/* Defaulters Cards List */}
            {filteredDefaulters.length > 0 && (
              <div style={{ maxHeight: '420px', overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: '10px' }}>
                {filteredDefaulters.map((d) => {
                  const isPreviewing = previewDefaulterId === d.student_id
                  const isCritical = d.risk_level === 'critical'
                  const isWarning = d.risk_level === 'warning'

                  return (
                    <div
                      key={d.student_id}
                      style={{
                        padding: '12px 14px',
                        background: isCritical ? '#fffdfd' : '#ffffff',
                        border: isCritical ? '1px solid #fca5a5' : isWarning ? '1px solid #fed7aa' : '1px solid #e2e8f0',
                        borderRadius: '8px',
                        boxShadow: '0 1px 3px rgba(0,0,0,0.03)',
                        display: 'flex',
                        flexDirection: 'column',
                        gap: '8px',
                      }}
                    >
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '8px' }}>
                        <div>
                          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                            <span style={{ fontWeight: 700, fontSize: '14px', color: '#0f172a' }}>{d.student_name}</span>
                            <span style={{ fontSize: '12px', color: '#64748b' }}>
                              (Adm: {d.admission_no} &bull; Class {d.class_level})
                            </span>
                            <span
                              className={`pill ${isCritical ? 'pill-red' : isWarning ? 'pill-amber' : 'pill-green'}`}
                              style={{ fontSize: '11px', fontWeight: 700 }}
                            >
                              {d.attendance_pct}% ATTENDANCE
                            </span>
                            {d.consecutive_absent_streak >= 2 && (
                              <span className="pill pill-purple" style={{ fontSize: '11px' }}>
                                🔥 {d.consecutive_absent_streak} Days Streak
                              </span>
                            )}
                          </div>

                          <div style={{ fontSize: '12px', color: '#475569', marginTop: '3px' }}>
                            Attended: <strong>{d.attended_classes} / {d.total_classes}</strong> &bull; Absent: <strong style={{ color: '#dc2626' }}>{d.absent_count} classes</strong> &bull; Parent: <strong>{d.guardian_name}</strong> (📞 +{d.guardian_phone || 'N/A'})
                          </div>

                          {d.last_notification_sent_at && (
                            <div style={{ fontSize: '11px', color: '#16a34a', marginTop: '2px' }}>
                              ✓ Notice Dispatched: {new Date(d.last_notification_sent_at).toLocaleDateString()}
                            </div>
                          )}
                        </div>

                        {/* Dispatch actions */}
                        <div style={{ display: 'flex', gap: '6px', alignItems: 'center' }}>
                          <button
                            type="button"
                            className="btn btn-secondary"
                            onClick={() => setPreviewDefaulterId(isPreviewing ? null : d.student_id)}
                            style={{ fontSize: '11px', padding: '4px 8px' }}
                          >
                            {isPreviewing ? 'Hide Letter' : 'Preview Letter'}
                          </button>

                          <button
                            type="button"
                            className="btn btn-secondary"
                            disabled={notifyingStudentId === d.student_id}
                            onClick={() => handleNotifyDefaulter(d, 'sms')}
                            style={{ fontSize: '11px', padding: '4px 10px' }}
                          >
                            📱 SMS Notice
                          </button>

                          <button
                            type="button"
                            className="btn btn-primary"
                            disabled={notifyingStudentId === d.student_id}
                            onClick={() => handleNotifyDefaulter(d, 'whatsapp')}
                            style={{
                              padding: '4px 12px',
                              fontSize: '11px',
                              background: '#16a34a',
                              borderColor: '#15803d',
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: '4px',
                            }}
                          >
                            <Icon name="whatsapp" size={14} />
                            <span>Send Warning Letter</span>
                          </button>
                        </div>
                      </div>

                      {/* Letter Preview Accordion */}
                      {isPreviewing && (
                        <div style={{ padding: '10px 12px', background: '#f8fafc', borderRadius: '6px', fontSize: '12px', fontFamily: 'monospace', whiteSpace: 'pre-wrap', color: '#1e293b', borderLeft: '3px solid #dc2626' }}>
                          {d.whatsapp_message}
                        </div>
                      )}
                    </div>
                  )
                })}
              </div>
            )}
          </>
        )}

        <div className="modal-actions" style={{ marginTop: '8px' }}>
          <Button variant="secondary" onClick={onClose}>
            Close
          </Button>
        </div>
      </div>
    </Modal>
  )
}
export default AttendanceAlertsModal
