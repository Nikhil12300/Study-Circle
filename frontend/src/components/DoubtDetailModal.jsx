import { useState } from 'react'
import { api } from '../api.js'
import { useAuth } from '../auth.jsx'
import { Avatar, Badge, ErrorNote, Icon, Modal, fmtDate, useSubmit } from '../ui.jsx'

export function DoubtDetailModal({ doubt, onClose, onUpdated }) {
  const { user, isAdmin } = useAuth()
  const [replies, setReplies] = useState(doubt.replies || [])
  const [status, setStatus] = useState(doubt.status)
  const [replyText, setReplyText] = useState('')
  const [waData, setWaData] = useState(null)
  const [loadingWa, setLoadingWa] = useState(false)

  const isFacultyOrAdmin = isAdmin || user?.role === 'faculty'
  const isAuthor = user?.role === 'student' && doubt.student_name?.toLowerCase().includes(user?.full_name?.toLowerCase().split(' ')[0])

  // Post reply / solution
  const { busy: postingReply, error: replyError, submit: handlePostReply } = useSubmit(async (e) => {
    e.preventDefault()
    if (!replyText.trim()) return

    const newReply = await api.post(`/doubts/${doubt.id}/replies`, {
      reply_text: replyText.trim(),
    })

    setReplies((prev) => [...prev, newReply])
    setReplyText('')

    if (isFacultyOrAdmin && status === 'open') {
      setStatus('answered')
    }
    onUpdated?.({ ...doubt, replies: [...replies, newReply], status: isFacultyOrAdmin ? 'answered' : status })
  })

  // Update status (mark resolved or reopen)
  const handleStatusChange = async (newStatus) => {
    try {
      const updated = await api.patch(`/doubts/${doubt.id}`, { status: newStatus })
      setStatus(updated.status)
      onUpdated?.(updated)
    } catch (err) {
      alert(err.message || 'Failed to update status')
    }
  }

  // Fetch WhatsApp notification alert
  const handleLoadWhatsAppAlert = async () => {
    setLoadingWa(true)
    try {
      const data = await api.get(`/doubts/${doubt.id}/whatsapp-solution`)
      setWaData(data)
    } catch (err) {
      alert(err.message || 'Failed to generate WhatsApp alert')
    } finally {
      setLoadingWa(false)
    }
  }

  return (
    <Modal
      title={
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
          <span>{doubt.subject} Doubt #{doubt.id}</span>
          <span className={`badge ${status === 'resolved' ? 'badge-ok' : status === 'answered' ? 'badge-neutral' : 'badge-warn'}`}>
            {status.toUpperCase()}
          </span>
          {doubt.urgency === 'urgent' && (
            <span className="badge badge-bad">⚠️ URGENT</span>
          )}
        </div>
      }
      onClose={onClose}
    >
      <div className="doubt-detail-container" style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
        {/* Header Info */}
        <div style={{ background: 'var(--surface-alt)', padding: '14px', borderRadius: 'var(--radius)', border: '1px solid var(--line)' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: '8px' }}>
            <div>
              <h3 style={{ margin: '0 0 4px', fontSize: '1.05rem', color: 'var(--text)' }}>
                {doubt.title}
              </h3>
              <div className="muted" style={{ fontSize: '0.82rem', display: 'flex', gap: '8px', flexWrap: 'wrap', alignItems: 'center' }}>
                <span><strong>Batch:</strong> {doubt.batch_name} (Class {doubt.class_level})</span>
                <span>•</span>
                <span><strong>Student:</strong> {doubt.student_name}</span>
                {doubt.chapter_title && (
                  <>
                    <span>•</span>
                    <span style={{ color: 'var(--brand-blue)' }}><strong>Chapter:</strong> {doubt.chapter_title}</span>
                  </>
                )}
                <span>•</span>
                <span>{fmtDate(doubt.created_at)}</span>
              </div>
            </div>

            <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
              <a
                href={doubt.whatsapp_share_url}
                target="_blank"
                rel="noreferrer"
                className="btn btn-secondary"
                style={{ padding: '4px 10px', fontSize: '0.78rem', color: '#16a34a', display: 'inline-flex', alignItems: 'center', gap: '4px' }}
                title="Share Doubt to WhatsApp Batch Group"
              >
                <Icon name="whatsapp" size={14} />
                <span>Share</span>
              </a>

              {/* Status Action Buttons */}
              {status !== 'resolved' ? (
                <button
                  type="button"
                  className="btn btn-primary"
                  style={{ padding: '4px 12px', fontSize: '0.78rem' }}
                  onClick={() => handleStatusChange('resolved')}
                >
                  <Icon name="checkCircle" size={14} />
                  <span>Mark Resolved</span>
                </button>
              ) : (
                <button
                  type="button"
                  className="btn btn-secondary"
                  style={{ padding: '4px 12px', fontSize: '0.78rem' }}
                  onClick={() => handleStatusChange('open')}
                >
                  <Icon name="clock" size={14} />
                  <span>Reopen Doubt</span>
                </button>
              )}
            </div>
          </div>

          {/* Problem Statement */}
          <div style={{ marginTop: '12px', fontSize: '0.92rem', lineHeight: '1.5', whiteSpace: 'pre-wrap', color: 'var(--text)' }}>
            {doubt.question}
          </div>

          {doubt.image_url && (
            <div style={{ marginTop: '10px' }}>
              <a href={doubt.image_url} target="_blank" rel="noreferrer" className="link" style={{ fontSize: '0.82rem' }}>
                📎 View Attached Question / Diagram Link →
              </a>
            </div>
          )}
        </div>

        {/* WhatsApp Notification Alert Card for Faculty/Admin */}
        {isFacultyOrAdmin && (
          <div style={{ background: 'rgba(34, 197, 94, 0.06)', border: '1px solid rgba(34, 197, 94, 0.25)', padding: '12px 14px', borderRadius: 'var(--radius)', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '10px' }}>
            <div>
              <div style={{ fontWeight: 650, fontSize: '0.88rem', color: '#15803d', display: 'flex', alignItems: 'center', gap: '6px' }}>
                <Icon name="whatsapp" size={16} />
                <span>WhatsApp Student / Parent Alert Dispatch</span>
              </div>
              <div className="muted" style={{ fontSize: '0.78rem', marginTop: '2px' }}>
                Send student & guardian an instant WhatsApp notification once doubt has been resolved.
              </div>
            </div>

            {waData ? (
              <a
                href={waData.whatsapp_url}
                target="_blank"
                rel="noreferrer"
                className="btn btn-primary"
                style={{ background: '#16a34a', borderColor: '#16a34a', fontSize: '0.8rem', padding: '6px 12px', display: 'inline-flex', alignItems: 'center', gap: '6px' }}
              >
                <Icon name="whatsapp" size={15} />
                <span>Open WhatsApp ({waData.student_name})</span>
              </a>
            ) : (
              <button
                type="button"
                className="btn btn-secondary"
                style={{ fontSize: '0.8rem', padding: '6px 12px' }}
                onClick={handleLoadWhatsAppAlert}
                disabled={loadingWa}
              >
                {loadingWa ? 'Generating...' : 'Prepare WhatsApp Alert'}
              </button>
            )}
          </div>
        )}

        {/* Threaded Discussion & Faculty Solutions */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <h4 style={{ margin: 0, fontSize: '0.95rem' }}>
              Discussion & Faculty Solutions ({replies.length})
            </h4>
          </div>

          {replies.length === 0 ? (
            <div style={{ padding: '24px', textAlign: 'center', background: 'var(--surface-alt)', borderRadius: 'var(--radius)', color: 'var(--text-soft)' }}>
              <Icon name="clock" size={24} style={{ opacity: 0.5, marginBottom: '6px' }} />
              <div style={{ fontWeight: 600, fontSize: '0.9rem' }}>No responses yet</div>
              <div style={{ fontSize: '0.8rem' }}>Subject faculty will review and post a step-by-step hint shortly.</div>
            </div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
              {replies.map((r) => {
                const isFaculty = r.is_faculty_answer || r.author_role === 'faculty' || r.author_role === 'super_admin'
                return (
                  <div
                    key={r.id}
                    style={{
                      background: isFaculty ? 'rgba(16, 185, 129, 0.05)' : 'var(--panel)',
                      border: `1px solid ${isFaculty ? 'rgba(16, 185, 129, 0.3)' : 'var(--line)'}`,
                      borderRadius: 'var(--radius)',
                      padding: '12px 14px',
                    }}
                  >
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px' }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                        <Avatar name={r.author_name} size={22} />
                        <span style={{ fontWeight: 650, fontSize: '0.88rem' }}>{r.author_name}</span>
                        {isFaculty ? (
                          <span className="badge badge-ok" style={{ fontSize: '0.7rem' }}>
                            ✓ Faculty Verified Answer
                          </span>
                        ) : (
                          <span className="badge badge-neutral" style={{ fontSize: '0.7rem' }}>
                            Student
                          </span>
                        )}
                      </div>
                      <span className="muted" style={{ fontSize: '0.75rem' }}>
                        {fmtDate(r.created_at)}
                      </span>
                    </div>

                    <div style={{ fontSize: '0.9rem', lineHeight: '1.5', whiteSpace: 'pre-wrap', color: 'var(--text)' }}>
                      {r.reply_text}
                    </div>
                  </div>
                )
              })}
            </div>
          )}
        </div>

        {/* Composer for Faculty / Student */}
        <form onSubmit={handlePostReply} style={{ marginTop: '8px' }}>
          <ErrorNote error={replyError} />
          <div style={{ fontWeight: 600, fontSize: '0.86rem', marginBottom: '6px' }}>
            {isFacultyOrAdmin ? 'Post Faculty Solution / Hint:' : 'Post a follow-up reply:'}
          </div>
          <textarea
            rows={3}
            value={replyText}
            onChange={(e) => setReplyText(e.target.value)}
            placeholder={
              isFacultyOrAdmin
                ? 'Type explanation, derivation steps, formula references, or clarification...'
                : 'Ask a clarifying question or thank the teacher...'
            }
            required
            style={{ width: '100%', marginBottom: '8px' }}
          />

          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px' }}>
            <button
              type="submit"
              className="btn btn-primary"
              disabled={postingReply || !replyText.trim()}
              style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}
            >
              <Icon name="check" size={14} />
              <span>{isFacultyOrAdmin ? 'Submit Solution' : 'Submit Reply'}</span>
            </button>
          </div>
        </form>
      </div>
    </Modal>
  )
}
