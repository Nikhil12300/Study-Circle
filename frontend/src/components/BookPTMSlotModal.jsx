import { useState } from 'react'
import { api } from '../api.js'
import { fmtDate, Icon } from '../ui.jsx'

export default function BookPTMSlotModal({ event, faculty, slots, student, onClose, onSuccess }) {
  const [selectedSlotId, setSelectedSlotId] = useState(null)
  const [parentName, setParentName] = useState(student?.guardian_name || '')
  const [parentPhone, setParentPhone] = useState(student?.guardian_phone || '')
  const [parentNotes, setParentNotes] = useState('')
  const [booking, setBooking] = useState(false)
  const [error, setError] = useState('')

  // Filter slots for this specific faculty
  const facultySlots = slots.filter((s) => s.faculty_id === faculty.id)
  const availableSlots = facultySlots.filter((s) => s.status === 'available')
  const selectedSlot = facultySlots.find((s) => s.id === selectedSlotId)

  const handleBook = async (e) => {
    e.preventDefault()
    if (!selectedSlotId) {
      setError('Please select a 15-minute time slot.')
      return
    }
    setError('')
    setBooking(true)

    try {
      await api.post(`/ptm/slots/${selectedSlotId}/book`, {
        parent_name: parentName.trim(),
        parent_phone: parentPhone.trim(),
        parent_notes: parentNotes.trim(),
      })
      onSuccess?.()
      onClose()
    } catch (err) {
      setError(err?.message || 'Failed to book meeting slot')
      setBooking(false)
    }
  }

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-card" style={{ maxWidth: '640px', width: '95%', maxHeight: '90vh', overflowY: 'auto' }} onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              <span className="pill pill-blue">1-on-1 PTM Booking</span>
              <span className="pill pill-purple">{faculty.subject || 'CBSE'}</span>
            </div>
            <h3 style={{ margin: '6px 0 2px' }}>Book Appointment with {faculty.name}</h3>
            <p style={{ margin: 0, fontSize: '13px', color: '#64748b' }}>
              {event.title} &bull; <strong>{fmtDate(event.event_date)}</strong>
            </p>
          </div>
          <button className="icon-btn" onClick={onClose}>&times;</button>
        </div>

        {error && <div className="banner banner-error" style={{ margin: '16px' }}>{error}</div>}

        <form onSubmit={handleBook} style={{ padding: '0 20px 20px' }}>
          {/* Step 1: Slot Selection */}
          <div style={{ marginBottom: '20px' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '10px' }}>
              <label style={{ fontSize: '13px', fontWeight: 700, color: '#1e293b' }}>
                Select a 15-Minute Time Slot ({availableSlots.length} available)
              </label>
              <span style={{ fontSize: '11px', color: '#64748b' }}>15 mins / meeting</span>
            </div>

            {facultySlots.length === 0 ? (
              <p style={{ color: '#64748b', fontStyle: 'italic', fontSize: '13px' }}>
                No slots generated yet for this faculty member.
              </p>
            ) : (
              <div style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(auto-fill, minmax(95px, 1fr))',
                gap: '8px',
                maxHeight: '200px',
                overflowY: 'auto',
                padding: '4px',
              }}>
                {facultySlots.map((slot) => {
                  const isAvail = slot.status === 'available'
                  const isSel = selectedSlotId === slot.id

                  return (
                    <button
                      key={slot.id}
                      type="button"
                      disabled={!isAvail}
                      onClick={() => setSelectedSlotId(slot.id)}
                      style={{
                        padding: '8px 4px',
                        borderRadius: '6px',
                        border: isSel
                          ? '2px solid #2563eb'
                          : isAvail
                          ? '1px solid #cbd5e1'
                          : '1px dashed #e2e8f0',
                        background: isSel
                          ? '#eff6ff'
                          : isAvail
                          ? '#ffffff'
                          : '#f1f5f9',
                        color: isSel
                          ? '#1e40af'
                          : isAvail
                          ? '#0f172a'
                          : '#94a3b8',
                        cursor: isAvail ? 'pointer' : 'not-allowed',
                        textAlign: 'center',
                        fontSize: '12px',
                        fontWeight: isSel ? 700 : 500,
                        transition: 'all 0.15s ease',
                      }}
                    >
                      <div>{slot.start_time}</div>
                      <div style={{ fontSize: '10px', color: isAvail ? (isSel ? '#2563eb' : '#16a34a') : '#94a3b8' }}>
                        {isAvail ? 'Open' : 'Booked'}
                      </div>
                    </button>
                  )
                })}
              </div>
            )}
          </div>

          {/* Selected Slot Information */}
          {selectedSlot && (
            <div style={{
              background: '#f8fafc',
              border: '1px solid #e2e8f0',
              borderRadius: '8px',
              padding: '12px 16px',
              marginBottom: '18px',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
            }}>
              <div>
                <span style={{ fontSize: '11px', color: '#64748b', textTransform: 'uppercase', fontWeight: 600 }}>
                  Selected Appointment Time
                </span>
                <div style={{ fontSize: '15px', fontWeight: 700, color: '#0f172a' }}>
                  {selectedSlot.start_time} — {selectedSlot.end_time} &bull; {selectedSlot.room_name}
                </div>
              </div>
              <span className="pill pill-green">Confirmed Slot</span>
            </div>
          )}

          {/* Parent Details */}
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px', marginBottom: '14px' }}>
            <div className="form-group">
              <label style={{ display: 'block', fontSize: '13px', fontWeight: 600, marginBottom: '4px', color: '#334155' }}>
                Parent / Guardian Name *
              </label>
              <input
                type="text"
                className="input"
                value={parentName}
                onChange={(e) => setParentName(e.target.value)}
                placeholder="e.g. Ramesh Patel"
                required
                style={{ width: '100%', fontSize: '13px' }}
              />
            </div>

            <div className="form-group">
              <label style={{ display: 'block', fontSize: '13px', fontWeight: 600, marginBottom: '4px', color: '#334155' }}>
                Contact Phone *
              </label>
              <input
                type="tel"
                className="input"
                value={parentPhone}
                onChange={(e) => setParentPhone(e.target.value)}
                placeholder="e.g. 98250 12345"
                required
                style={{ width: '100%', fontSize: '13px' }}
              />
            </div>
          </div>

          {/* Parent Discussion Agenda */}
          <div className="form-group" style={{ marginBottom: '20px' }}>
            <label style={{ display: 'block', fontSize: '13px', fontWeight: 600, marginBottom: '4px', color: '#334155' }}>
              Discussion Agenda / Key Questions for Teacher
            </label>
            <textarea
              rows={3}
              className="input"
              value={parentNotes}
              onChange={(e) => setParentNotes(e.target.value)}
              placeholder="e.g. Review student's mock test score in physics derivations, formula recall, and attendance punctuality..."
              style={{ width: '100%', resize: 'vertical', fontSize: '13px' }}
            />
            <span style={{ fontSize: '11px', color: '#64748b' }}>
              Shared with the teacher prior to the meeting to ensure targeted academic guidance.
            </span>
          </div>

          {/* Modal Actions */}
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px' }}>
            <button type="button" className="btn btn-secondary" onClick={onClose} disabled={booking}>
              Cancel
            </button>
            <button
              type="submit"
              className="btn btn-primary"
              disabled={booking || !selectedSlotId}
            >
              {booking ? 'Confirming Appointment...' : 'Confirm 1-on-1 PTM Slot'}
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}
