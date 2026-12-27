import { useState } from 'react'
import { api } from '../api.js'
import { useAuth } from '../auth.jsx'
import { fmtDate, Icon, Loading, useAsync } from '../ui.jsx'
import BookPTMSlotModal from '../components/BookPTMSlotModal.jsx'
import PTMDiscussionModal from '../components/PTMDiscussionModal.jsx'
import PTMRemindersModal from '../components/PTMRemindersModal.jsx'
import PTMActionItemsTracker from '../components/PTMActionItemsTracker.jsx'

export default function PTM() {
  const { user, isAdmin, isSuper, branches, branchFilter } = useAuth()

  // State
  const [activeViewTab, setActiveViewTab] = useState('slots') // 'slots' | 'actions'
  const [selectedEventId, setSelectedEventId] = useState(null)
  const [statusFilter, setStatusFilter] = useState('all') // 'all', 'booked', 'available', 'completed'
  const [facultyFilter, setFacultyFilter] = useState('all')

  // Modals
  const [showCreateModal, setShowCreateModal] = useState(false)
  const [showGenSlotsModal, setShowGenSlotsModal] = useState(false)
  const [showRemindersModal, setShowRemindersModal] = useState(false)
  const [bookingFaculty, setBookingFaculty] = useState(null)
  const [activeDiscussionSlot, setActiveDiscussionSlot] = useState(null)

  // Create event form state
  const [newEventTitle, setNewEventTitle] = useState('')
  const [newEventDate, setNewEventDate] = useState('')
  const [newEventStartTime, setNewEventStartTime] = useState('09:00')
  const [newEventEndTime, setNewEventEndTime] = useState('13:00')
  const [newEventDesc, setNewEventDesc] = useState('')
  const [savingEvent, setSavingEvent] = useState(false)
  const [genRoomPrefix, setGenRoomPrefix] = useState('Consultation Desk')
  const [generatingSlots, setGeneratingSlots] = useState(false)

  // Fetch PTM events
  const { data: events, loading: eventsLoading, reload: reloadEvents } = useAsync(async () => {
    let url = '/ptm/events'
    if (branchFilter) url += `?branch_id=${branchFilter}`
    const list = await api.get(url)
    if (list?.length > 0 && !selectedEventId) {
      setSelectedEventId(list[0].id)
    }
    return list || []
  }, [branchFilter])

  const activeEvent = events?.find((e) => e.id === (selectedEventId || events?.[0]?.id))

  // Fetch slots for active event
  const { data: slots, loading: slotsLoading, reload: reloadSlots } = useAsync(async () => {
    if (!activeEvent) return []
    return (await api.get(`/ptm/events/${activeEvent.id}/slots`)) || []
  }, [activeEvent?.id])

  // Fetch my appointments (for student or faculty)
  const { data: myAppointments, loading: apptsLoading, reload: reloadMyAppts } = useAsync(async () => {
    return (await api.get('/ptm/my-appointments')) || []
  }, [])

  // Fetch student profile & enrolled batches if student
  const { data: studentProfile } = useAsync(async () => {
    if (user?.role !== 'student') return null
    return await api.get('/students/me')
  }, [user?.role])

  const { data: batches } = useAsync(async () => {
    if (user?.role !== 'student') return []
    return (await api.get('/batches')) || []
  }, [user?.role])

  // Handlers
  const handleCreateEvent = async (e) => {
    e.preventDefault()
    if (!newEventTitle || !newEventDate) return
    setSavingEvent(true)
    try {
      const created = await api.post('/ptm/events', {
        title: newEventTitle.trim(),
        description: newEventDesc.trim(),
        event_date: newEventDate,
        start_time: newEventStartTime,
        end_time: newEventEndTime,
        slot_duration_minutes: 15,
        status: 'upcoming',
      })
      setShowCreateModal(false)
      setNewEventTitle('')
      setNewEventDesc('')
      await reloadEvents()
      setSelectedEventId(created.id)
    } catch (err) {
      alert(err?.message || 'Failed to create PTM event')
    } finally {
      setSavingEvent(false)
    }
  }

  const handleGenerateSlots = async (e) => {
    e.preventDefault()
    if (!activeEvent) return
    setGeneratingSlots(true)
    try {
      const res = await api.post(`/ptm/events/${activeEvent.id}/generate-slots`, {
        room_prefix: genRoomPrefix.trim() || 'Meeting Cabin',
      })
      setShowGenSlotsModal(false)
      alert(`Successfully generated ${res.created_slots} slots across ${res.faculty_count} faculty members!`)
      await reloadSlots()
      await reloadEvents()
    } catch (err) {
      alert(err?.message || 'Failed to generate slots')
    } finally {
      setGeneratingSlots(false)
    }
  }

  const handleCancelSlot = async (slotId) => {
    if (!confirm('Are you sure you want to cancel this meeting appointment?')) return
    try {
      await api.post(`/ptm/slots/${slotId}/cancel`)
      await reloadSlots()
      await reloadMyAppts()
      await reloadEvents()
    } catch (err) {
      alert(err?.message || 'Failed to cancel appointment')
    }
  }

  if (eventsLoading || (activeEvent && slotsLoading)) {
    return <div className="page"><Loading label="Loading Parent-Teacher Meeting Scheduler..." /></div>
  }

  // -------------------------------------------------------------------------
  // STUDENT / PARENT VIEW
  // -------------------------------------------------------------------------
  if (user?.role === 'student') {
    // Unique faculty list from enrolled batches
    const enrolledFaculty = []
    const seenFacIds = new Set()
    for (const b of (batches || [])) {
      if (b.faculty_id && !seenFacIds.has(b.faculty_id)) {
        seenFacIds.add(b.faculty_id)
        enrolledFaculty.push({
          id: b.faculty_id,
          name: b.faculty_name || 'Subject Teacher',
          subject: b.subject,
          batchName: b.name,
        })
      }
    }

    return (
      <div className="page">
        <div className="page-header">
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              <span className="pill pill-green">Parent-Teacher Meet (PTM)</span>
              <span className="pill pill-blue">1-on-1 Consultation</span>
            </div>
            <h2>PTM Slot Booking & Teacher Appointments</h2>
            <p className="subtitle">
              Book a 15-minute one-on-one session with your ward’s subject teachers to discuss exam progress, attendance, and CBSE roadmap.
            </p>
          </div>
        </div>

        {/* View Switcher: Slots vs Action Plan */}
        <div style={{ display: 'flex', gap: '8px', marginBottom: '20px', borderBottom: '1px solid var(--border)', paddingBottom: '12px' }}>
          <button
            type="button"
            className={`btn ${activeViewTab === 'slots' ? 'btn-primary' : 'btn-secondary'}`}
            style={{ fontSize: '13px' }}
            onClick={() => setActiveViewTab('slots')}
          >
            📅 Consultation Slots & Teacher Appointments
          </button>
          <button
            type="button"
            className={`btn ${activeViewTab === 'actions' ? 'btn-primary' : 'btn-secondary'}`}
            style={{ fontSize: '13px' }}
            onClick={() => setActiveViewTab('actions')}
          >
            🎯 PTM Action Plan & Follow-up Tasks
          </button>
        </div>

        {activeViewTab === 'actions' ? (
          <PTMActionItemsTracker
            isStudentPortal={true}
            onOpenSlot={(slotId) => {
              const s = (slots || []).find((x) => x.id === slotId) || myAppointments.find((x) => x.id === slotId)
              if (s) setActiveDiscussionSlot(s)
            }}
          />
        ) : (
          <>
            {/* Active PTM Event Banner */}
            {activeEvent ? (
          <div style={{
            background: 'linear-gradient(135deg, #1e293b 0%, #0f172a 100%)',
            color: '#ffffff',
            borderRadius: '12px',
            padding: '24px',
            marginBottom: '24px',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            boxShadow: '0 4px 12px rgba(0,0,0,0.1)',
          }}>
            <div>
              <span className="pill pill-purple" style={{ background: 'rgba(255,255,255,0.15)', color: '#e2e8f0' }}>
                Next Upcoming PTM Day
              </span>
              <h3 style={{ margin: '8px 0 4px', fontSize: '20px', color: '#f8fafc' }}>{activeEvent.title}</h3>
              <p style={{ margin: 0, fontSize: '13px', color: '#94a3b8' }}>
                {activeEvent.description || 'One-on-one consultation with subject teachers.'}
              </p>
              <div style={{ display: 'flex', gap: '16px', marginTop: '12px', fontSize: '13px', color: '#cbd5e1' }}>
                <span>📅 <strong>{fmtDate(activeEvent.event_date)}</strong></span>
                <span>⏰ <strong>{activeEvent.start_time} — {activeEvent.end_time}</strong></span>
                <span>📍 <strong>{activeEvent.branch_name} Campus</strong></span>
              </div>
            </div>

            <div style={{
              background: 'rgba(255,255,255,0.08)',
              padding: '16px 20px',
              borderRadius: '10px',
              textAlign: 'center',
            }}>
              <div style={{ fontSize: '24px', fontWeight: 700, color: '#38bdf8' }}>15 Mins</div>
              <div style={{ fontSize: '12px', color: '#94a3b8', marginTop: '2px' }}>Per Teacher Slot</div>
            </div>
          </div>
        ) : (
          <div className="card empty-state" style={{ padding: '30px', textAlign: 'center', marginBottom: '20px' }}>
            <p>No active PTM event scheduled at this moment.</p>
          </div>
        )}

        {/* Section 1: My Confirmed Appointments */}
        <div style={{ marginBottom: '26px' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '12px' }}>
            <h3 style={{ margin: 0, fontSize: '16px' }}>My Confirmed PTM Appointments ({myAppointments.length})</h3>
            <span className="pill pill-blue">Digital Consultation Pass</span>
          </div>

          {myAppointments.length === 0 ? (
            <div className="card" style={{ padding: '24px', textAlign: 'center', color: '#64748b', fontSize: '13px' }}>
              No appointments booked yet. Choose a subject teacher below to reserve a 15-minute slot.
            </div>
          ) : (
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(320px, 1fr))', gap: '14px' }}>
              {myAppointments.map((appt) => (
                <div
                  key={appt.id}
                  style={{
                    background: '#ffffff',
                    border: '1px solid #bbf7d0',
                    borderRadius: '10px',
                    padding: '16px',
                    boxShadow: '0 2px 4px rgba(0,0,0,0.04)',
                    display: 'flex',
                    flexDirection: 'column',
                    justifyContent: 'space-between',
                  }}
                >
                  <div>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px' }}>
                      <span className="pill pill-green">✓ Confirmed Slot</span>
                      <span style={{ fontSize: '12px', fontWeight: 700, color: '#0f172a' }}>
                        ⏰ {appt.start_time} — {appt.end_time}
                      </span>
                    </div>

                    <h4 style={{ margin: '0 0 2px', fontSize: '16px', color: '#0f172a' }}>{appt.faculty_name}</h4>
                    <p style={{ margin: '0 0 10px', fontSize: '13px', color: '#64748b' }}>
                      Subject: <strong>{appt.faculty_subject}</strong> &bull; Venue: <strong>{appt.room_name}</strong>
                    </p>

                    <div style={{ fontSize: '12px', color: '#475569', background: '#f8fafc', padding: '8px 10px', borderRadius: '6px', marginBottom: '10px' }}>
                      <div>Parent: <strong>{appt.parent_name || 'Guardian'}</strong> ({appt.parent_phone || 'N/A'})</div>
                      {appt.parent_notes && (
                        <div style={{ marginTop: '4px', fontStyle: 'italic' }}>
                          Agenda: &ldquo;{appt.parent_notes}&rdquo;
                        </div>
                      )}
                    </div>

                    {appt.faculty_remarks && (
                      <div style={{ fontSize: '12px', color: '#166534', background: '#f0fdf4', padding: '8px 10px', borderRadius: '6px', marginBottom: '10px' }}>
                        <strong>Teacher Guidance: </strong> &ldquo;{appt.faculty_remarks}&rdquo;
                      </div>
                    )}
                  </div>

                  <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px', marginTop: '6px' }}>
                    <button
                      type="button"
                      className="btn btn-secondary"
                      style={{ fontSize: '12px' }}
                      onClick={() => setActiveDiscussionSlot(appt)}
                    >
                      Consultation Minutes
                    </button>
                    <button
                      type="button"
                      className="btn btn-secondary"
                      style={{ fontSize: '12px', color: '#dc2626', borderColor: '#fca5a5' }}
                      onClick={() => handleCancelSlot(appt.id)}
                    >
                      Cancel Appointment
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Section 2: Bookable Faculty Grid */}
        <div>
          <h3 style={{ margin: '0 0 12px', fontSize: '16px' }}>Your Batch Subject Teachers</h3>
          {enrolledFaculty.length === 0 ? (
            <div className="card" style={{ padding: '24px', textAlign: 'center', color: '#64748b' }}>
              No subject teachers found for your enrolled batches.
            </div>
          ) : (
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(280px, 1fr))', gap: '14px' }}>
              {enrolledFaculty.map((fac) => {
                const facSlots = (slots || []).filter((s) => s.faculty_id === fac.id)
                const openSlots = facSlots.filter((s) => s.status === 'available')
                const alreadyBooked = myAppointments.some((a) => a.faculty_id === fac.id)

                return (
                  <div
                    key={fac.id}
                    className="card"
                    style={{
                      padding: '16px',
                      display: 'flex',
                      flexDirection: 'column',
                      justifyContent: 'space-between',
                    }}
                  >
                    <div>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '6px' }}>
                        <span className="pill pill-purple">{fac.subject}</span>
                        <span className={`pill ${openSlots.length > 0 ? 'pill-green' : 'pill-red'}`}>
                          {openSlots.length} Slots Open
                        </span>
                      </div>
                      <h4 style={{ margin: '4px 0 2px', fontSize: '15px' }}>{fac.name}</h4>
                      <p style={{ margin: 0, fontSize: '12px', color: '#64748b' }}>
                        Batch: {fac.batchName}
                      </p>
                    </div>

                    <div style={{ marginTop: '16px' }}>
                      {alreadyBooked ? (
                        <div style={{ fontSize: '12px', color: '#16a34a', fontWeight: 600, textAlign: 'center', padding: '6px' }}>
                          ✓ Appointment Already Booked
                        </div>
                      ) : openSlots.length === 0 ? (
                        <button type="button" className="btn btn-secondary" disabled style={{ width: '100%', fontSize: '13px' }}>
                          All Slots Booked
                        </button>
                      ) : (
                        <button
                          type="button"
                          className="btn btn-primary"
                          style={{ width: '100%', fontSize: '13px' }}
                          onClick={() => setBookingFaculty(fac)}
                        >
                          Book 15-Min Slot →
                        </button>
                      )}
                    </div>
                  </div>
                )
              })}
            </div>
          )}
        </div>

        {/* Modal: Book Slot */}
        {bookingFaculty && activeEvent && (
          <BookPTMSlotModal
            event={activeEvent}
            faculty={bookingFaculty}
            slots={slots || []}
            student={studentProfile}
            onClose={() => setBookingFaculty(null)}
            onSuccess={() => {
              reloadSlots()
              reloadMyAppts()
              reloadEvents()
            }}
          />
        )}

        {/* Modal: Discussion & Consultation Minutes */}
        {activeDiscussionSlot && (
          <PTMDiscussionModal
            slot={activeDiscussionSlot}
            onClose={() => setActiveDiscussionSlot(null)}
            onSuccess={() => {
              reloadSlots()
              reloadMyAppts()
            }}
          />
        )}
        </>
      )}
    </div>
  )
  }

  // -------------------------------------------------------------------------
  // FACULTY VIEW
  // -------------------------------------------------------------------------
  if (user?.role === 'faculty') {
    const mySlots = (slots || []).filter((s) => s.faculty_id === user.id)
    const bookedSlots = mySlots.filter((s) => s.status === 'booked' || s.status === 'completed')

    return (
      <div className="page">
        <div className="page-header">
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              <span className="pill pill-blue">Faculty Consultation Desk</span>
              <span className="pill pill-purple">1-on-1 Consultations</span>
            </div>
            <h2>My PTM Consultation Schedule</h2>
            <p className="subtitle">
              Review parent appointments, discussion agendas, and log academic action plans.
            </p>
          </div>

          {activeEvent && (
            <button
              type="button"
              className="btn btn-secondary"
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '6px',
                background: '#f0fdf4',
                borderColor: '#bbf7d0',
                color: '#166534',
                fontWeight: 600,
              }}
              onClick={() => setShowRemindersModal(true)}
            >
              <Icon name="whatsapp" size={16} />
              <span>WhatsApp Reminders</span>
            </button>
          )}
        </div>

        {/* View Switcher: Slots vs Action Plan */}
        <div style={{ display: 'flex', gap: '8px', marginBottom: '20px', borderBottom: '1px solid var(--border)', paddingBottom: '12px' }}>
          <button
            type="button"
            className={`btn ${activeViewTab === 'slots' ? 'btn-primary' : 'btn-secondary'}`}
            style={{ fontSize: '13px' }}
            onClick={() => setActiveViewTab('slots')}
          >
            📅 My Consultation Appointments
          </button>
          <button
            type="button"
            className={`btn ${activeViewTab === 'actions' ? 'btn-primary' : 'btn-secondary'}`}
            style={{ fontSize: '13px' }}
            onClick={() => setActiveViewTab('actions')}
          >
            🎯 Action Items & Follow-up Tracker
          </button>
        </div>

        {activeViewTab === 'actions' ? (
          <PTMActionItemsTracker
            onOpenSlot={(slotId) => {
              const s = (slots || []).find((x) => x.id === slotId)
              if (s) setActiveDiscussionSlot(s)
            }}
          />
        ) : (
          <>
          {activeEvent && (
          <div className="card" style={{ padding: '16px 20px', marginBottom: '20px', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <div>
              <span className="pill pill-green">{activeEvent.status.toUpperCase()}</span>
              <h3 style={{ margin: '4px 0 2px', fontSize: '17px' }}>{activeEvent.title}</h3>
              <p style={{ margin: 0, fontSize: '13px', color: '#64748b' }}>
                Date: <strong>{fmtDate(activeEvent.event_date)}</strong> &bull; Timing: <strong>{activeEvent.start_time} — {activeEvent.end_time}</strong>
              </p>
            </div>
            <div style={{ textAlign: 'right' }}>
              <div style={{ fontSize: '20px', fontWeight: 700, color: '#0f172a' }}>
                {bookedSlots.length} / {mySlots.length} Booked
              </div>
              <div style={{ fontSize: '12px', color: '#64748b' }}>Consultations Reserved</div>
            </div>
          </div>
        )}

        <div className="card" style={{ overflow: 'hidden' }}>
          <div style={{ padding: '16px 20px', borderBottom: '1px solid #e2e8f0', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <h3 style={{ margin: 0, fontSize: '15px' }}>Booked Parent Consultations ({bookedSlots.length})</h3>
            <span className="pill pill-purple">{mySlots.length} Total Generated Slots</span>
          </div>

          {bookedSlots.length === 0 ? (
            <div className="empty-state" style={{ padding: '40px', textAlign: 'center' }}>
              <p>No student/parent meetings booked yet for this event.</p>
            </div>
          ) : (
            <div className="table-responsive">
              <table className="table">
                <thead>
                  <tr>
                    <th>Time Slot</th>
                    <th>Room / Desk</th>
                    <th>Student & Roll No</th>
                    <th>Parent & Phone</th>
                    <th>Discussion Agenda</th>
                    <th>Status</th>
                    <th style={{ textAlign: 'right' }}>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {bookedSlots.map((slot) => (
                    <tr key={slot.id}>
                      <td style={{ fontWeight: 700 }}>
                        {slot.start_time} — {slot.end_time}
                      </td>
                      <td>
                        <span className="pill pill-blue">{slot.room_name}</span>
                      </td>
                      <td>
                        <strong>{slot.student_name}</strong>
                        <div style={{ fontSize: '12px', color: '#64748b' }}>
                          {slot.admission_no} {slot.class_level ? `• Class ${slot.class_level}` : ''}
                        </div>
                      </td>
                      <td>
                        <div>{slot.parent_name || 'Guardian'}</div>
                        <div style={{ fontSize: '12px', color: '#64748b' }}>📞 {slot.parent_phone || 'N/A'}</div>
                        {slot.reminder_sent_at ? (
                          <div style={{ fontSize: '11px', color: '#16a34a', fontWeight: 600, marginTop: '2px' }}>
                            ✓ WA Dispatched
                          </div>
                        ) : (
                          <div style={{ fontSize: '11px', color: '#d97706', marginTop: '2px' }}>
                            ⏳ WA Pending
                          </div>
                        )}
                      </td>
                      <td>
                        <div style={{ fontSize: '12px', color: '#334155', maxWidth: '240px' }}>
                          {slot.parent_notes ? `“${slot.parent_notes}”` : <span style={{ fontStyle: 'italic', color: '#94a3b8' }}>General review</span>}
                        </div>
                      </td>
                      <td>
                        <span className={`pill ${slot.status === 'completed' ? 'pill-green' : 'pill-amber'}`}>
                          {slot.status === 'completed' ? '✓ Completed' : 'Booked'}
                        </span>
                      </td>
                      <td style={{ textAlign: 'right' }}>
                        {slot.action_items_count > 0 && (
                          <span
                            className="pill pill-purple"
                            style={{ marginRight: '6px', fontSize: '11px' }}
                            title={`${slot.action_items_count} Action items`}
                          >
                            🎯 {slot.action_items_count}
                          </span>
                        )}
                        <button
                          type="button"
                          className="btn btn-secondary"
                          style={{ fontSize: '12px', padding: '4px 10px' }}
                          onClick={() => setActiveDiscussionSlot(slot)}
                        >
                          {slot.faculty_remarks ? 'Consultation & Action Plan' : 'Log Consultation'}
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
        </>
      )}

        {activeDiscussionSlot && (
          <PTMDiscussionModal
            slot={activeDiscussionSlot}
            onClose={() => setActiveDiscussionSlot(null)}
            onSuccess={() => {
              reloadSlots()
              reloadMyAppts()
            }}
          />
        )}

        {showRemindersModal && activeEvent && (
          <PTMRemindersModal
            event={activeEvent}
            onClose={() => setShowRemindersModal(false)}
            onSuccess={() => {
              reloadSlots()
              reloadMyAppts()
            }}
          />
        )}
      </div>
    )
  }

  // -------------------------------------------------------------------------
  // ADMIN VIEW (Super Admin & Branch Admin)
  // -------------------------------------------------------------------------
  const filteredSlots = (slots || []).filter((s) => {
    if (statusFilter !== 'all' && s.status !== statusFilter) return false
    if (facultyFilter !== 'all' && String(s.faculty_id) !== facultyFilter) return false
    return true
  })

  const uniqueFaculty = Array.from(
    new Map((slots || []).map((s) => [s.faculty_id, { id: s.faculty_id, name: s.faculty_name, subject: s.faculty_subject }])).values()
  )

  const bookedCount = (slots || []).filter((s) => s.status === 'booked' || s.status === 'completed').length
  const availCount = (slots || []).filter((s) => s.status === 'available').length
  const completedCount = (slots || []).filter((s) => s.status === 'completed').length
  const totalSlotsCount = slots?.length || 0
  const bookingRate = totalSlotsCount > 0 ? Math.round((bookedCount / totalSlotsCount) * 100) : 0

  return (
    <div className="page">
      <div className="page-header">
        <div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <span className="pill pill-purple">Parent Engagement</span>
            <span className="pill pill-blue">Surat Coaching Network</span>
          </div>
          <h2>Parent-Teacher Meeting (PTM) Scheduler</h2>
          <p className="subtitle">
            Configure 15-minute 1-on-1 consultation slots, track parent reservations, and review academic action plans.
          </p>
        </div>

        <div style={{ display: 'flex', gap: '10px' }}>
          <button
            type="button"
            className="btn btn-secondary"
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '6px',
              background: '#f0fdf4',
              borderColor: '#bbf7d0',
              color: '#166534',
              fontWeight: 600,
            }}
            onClick={() => setShowRemindersModal(true)}
            disabled={!activeEvent}
          >
            <Icon name="whatsapp" size={16} />
            <span>WhatsApp Reminders</span>
          </button>
          <button
            type="button"
            className="btn btn-secondary"
            onClick={() => setShowGenSlotsModal(true)}
            disabled={!activeEvent}
          >
            ⚡ Auto-Generate Faculty Slots
          </button>
          <button
            type="button"
            className="btn btn-primary"
            onClick={() => setShowCreateModal(true)}
          >
            <Icon name="plus" size={16} /> Host New PTM Day
          </button>
        </div>
      </div>

      {/* View Switcher: Slots vs Action Plan */}
      <div style={{ display: 'flex', gap: '8px', marginBottom: '20px', borderBottom: '1px solid var(--border)', paddingBottom: '12px' }}>
        <button
          type="button"
          className={`btn ${activeViewTab === 'slots' ? 'btn-primary' : 'btn-secondary'}`}
          style={{ fontSize: '13px' }}
          onClick={() => setActiveViewTab('slots')}
        >
          📅 All Branch PTM Consultation Slots
        </button>
        <button
          type="button"
          className={`btn ${activeViewTab === 'actions' ? 'btn-primary' : 'btn-secondary'}`}
          style={{ fontSize: '13px' }}
          onClick={() => setActiveViewTab('actions')}
        >
          🎯 Institute Action Items & Follow-up Tracker
        </button>
      </div>

      {activeViewTab === 'actions' ? (
        <PTMActionItemsTracker
          onOpenSlot={(slotId) => {
            const s = (slots || []).find((x) => x.id === slotId)
            if (s) setActiveDiscussionSlot(s)
          }}
        />
      ) : (
        <>
        {/* KPI Stats Row */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '14px', marginBottom: '20px' }}>
        <div className="card" style={{ padding: '16px' }}>
          <div style={{ fontSize: '12px', color: '#64748b', fontWeight: 600, textTransform: 'uppercase' }}>
            Active PTM Event
          </div>
          <select
            className="input"
            value={selectedEventId || ''}
            onChange={(e) => setSelectedEventId(Number(e.target.value))}
            style={{ width: '100%', marginTop: '6px', fontWeight: 600 }}
          >
            {events?.map((ev) => (
              <option key={ev.id} value={ev.id}>
                {ev.title} ({fmtDate(ev.event_date)})
              </option>
            ))}
          </select>
          <div style={{ fontSize: '12px', color: '#64748b', marginTop: '6px' }}>
            Campus: <strong>{activeEvent?.branch_name}</strong>
          </div>
        </div>

        <div className="card" style={{ padding: '16px' }}>
          <div style={{ fontSize: '12px', color: '#64748b', fontWeight: 600, textTransform: 'uppercase' }}>
            Total Slots Generated
          </div>
          <div style={{ fontSize: '28px', fontWeight: 700, color: '#0f172a', marginTop: '4px' }}>
            {totalSlotsCount}
          </div>
          <div style={{ fontSize: '12px', color: '#64748b', marginTop: '4px' }}>
            {availCount} Available &bull; 15 mins / meeting
          </div>
        </div>

        <div className="card" style={{ padding: '16px' }}>
          <div style={{ fontSize: '12px', color: '#64748b', fontWeight: 600, textTransform: 'uppercase' }}>
            Booked Consultations
          </div>
          <div style={{ fontSize: '28px', fontWeight: 700, color: '#2563eb', marginTop: '4px' }}>
            {bookedCount}
          </div>
          <div style={{ fontSize: '12px', color: '#16a34a', fontWeight: 600, marginTop: '4px' }}>
            {bookingRate}% Reservation Rate
          </div>
        </div>

        <div className="card" style={{ padding: '16px' }}>
          <div style={{ fontSize: '12px', color: '#64748b', fontWeight: 600, textTransform: 'uppercase' }}>
            Completed Discussions
          </div>
          <div style={{ fontSize: '28px', fontWeight: 700, color: '#16a34a', marginTop: '4px' }}>
            {completedCount}
          </div>
          <div style={{ fontSize: '12px', color: '#64748b', marginTop: '4px' }}>
            With logged teacher guidance notes
          </div>
        </div>
      </div>

      {/* Slots Roster Table & Filters */}
      <div className="card" style={{ overflow: 'hidden' }}>
        <div style={{ padding: '16px 20px', borderBottom: '1px solid #e2e8f0', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '10px' }}>
          <div>
            <h3 style={{ margin: 0, fontSize: '15px' }}>Meeting Appointments Schedule</h3>
            <p style={{ margin: '2px 0 0', fontSize: '12px', color: '#64748b' }}>
              Showing {filteredSlots.length} of {totalSlotsCount} consultation slots
            </p>
          </div>

          <div style={{ display: 'flex', gap: '8px' }}>
            {/* Faculty filter */}
            <select
              className="input"
              value={facultyFilter}
              onChange={(e) => setFacultyFilter(e.target.value)}
              style={{ fontSize: '12px', padding: '4px 8px' }}
            >
              <option value="all">All Teachers</option>
              {uniqueFaculty.map((f) => (
                <option key={f.id} value={String(f.id)}>
                  {f.name} ({f.subject})
                </option>
              ))}
            </select>

            {/* Status filter */}
            <select
              className="input"
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              style={{ fontSize: '12px', padding: '4px 8px' }}
            >
              <option value="all">All Statuses</option>
              <option value="booked">Booked</option>
              <option value="available">Available</option>
              <option value="completed">Completed</option>
            </select>
          </div>
        </div>

        {filteredSlots.length === 0 ? (
          <div className="empty-state" style={{ padding: '40px', textAlign: 'center' }}>
            <p>No meeting slots match the selected filters.</p>
          </div>
        ) : (
          <div className="table-responsive">
            <table className="table">
              <thead>
                <tr>
                  <th>Time Slot</th>
                  <th>Faculty & Subject</th>
                  <th>Room</th>
                  <th>Student & Roll No</th>
                  <th>Parent Contact</th>
                  <th>Parent Agenda / Notes</th>
                  <th>Status</th>
                  <th style={{ textAlign: 'right' }}>Actions</th>
                </tr>
              </thead>
              <tbody>
                {filteredSlots.map((slot) => {
                  const isBooked = slot.status === 'booked' || slot.status === 'completed'
                  return (
                    <tr key={slot.id}>
                      <td style={{ fontWeight: 700 }}>
                        {slot.start_time} — {slot.end_time}
                      </td>
                      <td>
                        <strong>{slot.faculty_name}</strong>
                        <div style={{ fontSize: '12px', color: '#64748b' }}>{slot.faculty_subject}</div>
                      </td>
                      <td>
                        <span className="pill pill-purple">{slot.room_name}</span>
                      </td>
                      <td>
                        {isBooked ? (
                          <>
                            <strong>{slot.student_name}</strong>
                            <div style={{ fontSize: '12px', color: '#64748b' }}>
                              {slot.admission_no} {slot.class_level ? `• Class ${slot.class_level}` : ''}
                            </div>
                          </>
                        ) : (
                          <span style={{ color: '#94a3b8', fontStyle: 'italic' }}>Open Slot</span>
                        )}
                      </td>
                      <td>
                        {isBooked ? (
                          <>
                            <div>{slot.parent_name || 'Guardian'}</div>
                            <div style={{ fontSize: '12px', color: '#64748b' }}>📞 {slot.parent_phone || 'N/A'}</div>
                            {slot.reminder_sent_at ? (
                              <div style={{ fontSize: '11px', color: '#16a34a', fontWeight: 600, marginTop: '2px' }}>
                                ✓ WA Dispatched
                              </div>
                            ) : (
                              <div style={{ fontSize: '11px', color: '#d97706', marginTop: '2px' }}>
                                ⏳ WA Pending
                              </div>
                            )}
                          </>
                        ) : (
                          <span style={{ color: '#94a3b8' }}>—</span>
                        )}
                      </td>
                      <td>
                        {slot.parent_notes ? (
                          <div style={{ fontSize: '12px', color: '#334155', maxWidth: '200px' }}>
                            “{slot.parent_notes}”
                          </div>
                        ) : (
                          <span style={{ color: '#94a3b8' }}>—</span>
                        )}
                      </td>
                      <td>
                        <span className={`pill ${slot.status === 'completed' ? 'pill-green' : slot.status === 'booked' ? 'pill-blue' : 'pill-amber'}`}>
                          {slot.status}
                        </span>
                      </td>
                      <td style={{ textAlign: 'right' }}>
                        {isBooked ? (
                          <div style={{ display: 'inline-flex', gap: '6px' }}>
                            <button
                              type="button"
                              className="btn btn-secondary"
                              style={{ fontSize: '11px', padding: '2px 8px' }}
                              onClick={() => setActiveDiscussionSlot(slot)}
                            >
                              Consultation
                            </button>
                            {slot.action_items_count > 0 && (
                              <span className="pill pill-purple" style={{ fontSize: '10px' }} title={`${slot.action_items_count} Action items`}>
                                🎯 {slot.action_items_count}
                              </span>
                            )}
                            <button
                              type="button"
                              className="btn btn-secondary"
                              style={{ fontSize: '11px', padding: '2px 8px', color: '#dc2626' }}
                              onClick={() => handleCancelSlot(slot.id)}
                            >
                              Cancel
                            </button>
                          </div>
                        ) : (
                          <span style={{ fontSize: '12px', color: '#16a34a' }}>Available</span>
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
      </>
      )}

      {/* Modal: Discussion Remarks */}
      {activeDiscussionSlot && (
        <PTMDiscussionModal
          slot={activeDiscussionSlot}
          onClose={() => setActiveDiscussionSlot(null)}
          onSuccess={() => {
            reloadSlots()
            reloadEvents()
          }}
        />
      )}

      {/* Modal: Host New PTM Day */}
      {showCreateModal && (
        <div className="modal-backdrop" onClick={() => setShowCreateModal(false)}>
          <div className="modal-card" style={{ maxWidth: '500px' }} onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <div>
                <span className="pill pill-purple">Surat Event Setup</span>
                <h3 style={{ margin: '4px 0 0' }}>Schedule New PTM Day</h3>
              </div>
              <button className="icon-btn" onClick={() => setShowCreateModal(false)}>&times;</button>
            </div>

            <form onSubmit={handleCreateEvent} style={{ padding: '0 20px 20px' }}>
              <div className="form-group" style={{ marginBottom: '14px' }}>
                <label style={{ display: 'block', fontSize: '13px', fontWeight: 600, marginBottom: '4px' }}>
                  PTM Title *
                </label>
                <input
                  type="text"
                  className="input"
                  value={newEventTitle}
                  onChange={(e) => setNewEventTitle(e.target.value)}
                  placeholder="e.g. Mid-Term 1 Parent-Teacher Consultation Day"
                  required
                  style={{ width: '100%' }}
                />
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px', marginBottom: '14px' }}>
                <div className="form-group">
                  <label style={{ display: 'block', fontSize: '13px', fontWeight: 600, marginBottom: '4px' }}>
                    Event Date *
                  </label>
                  <input
                    type="date"
                    className="input"
                    value={newEventDate}
                    onChange={(e) => setNewEventDate(e.target.value)}
                    required
                    style={{ width: '100%' }}
                  />
                </div>

                <div className="form-group">
                  <label style={{ display: 'block', fontSize: '13px', fontWeight: 600, marginBottom: '4px' }}>
                    Slot Duration
                  </label>
                  <input
                    type="text"
                    className="input"
                    value="15 Minutes"
                    disabled
                    style={{ width: '100%', background: '#f8fafc' }}
                  />
                </div>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px', marginBottom: '14px' }}>
                <div className="form-group">
                  <label style={{ display: 'block', fontSize: '13px', fontWeight: 600, marginBottom: '4px' }}>
                    Start Time *
                  </label>
                  <input
                    type="time"
                    className="input"
                    value={newEventStartTime}
                    onChange={(e) => setNewEventStartTime(e.target.value)}
                    required
                    style={{ width: '100%' }}
                  />
                </div>

                <div className="form-group">
                  <label style={{ display: 'block', fontSize: '13px', fontWeight: 600, marginBottom: '4px' }}>
                    End Time *
                  </label>
                  <input
                    type="time"
                    className="input"
                    value={newEventEndTime}
                    onChange={(e) => setNewEventEndTime(e.target.value)}
                    required
                    style={{ width: '100%' }}
                  />
                </div>
              </div>

              <div className="form-group" style={{ marginBottom: '20px' }}>
                <label style={{ display: 'block', fontSize: '13px', fontWeight: 600, marginBottom: '4px' }}>
                  Description / Parent Notice
                </label>
                <textarea
                  rows={2}
                  className="input"
                  value={newEventDesc}
                  onChange={(e) => setNewEventDesc(e.target.value)}
                  placeholder="One-on-one 15-minute consultations with subject teachers to review exam marks and board exam preparation..."
                  style={{ width: '100%', resize: 'vertical' }}
                />
              </div>

              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px' }}>
                <button
                  type="button"
                  className="btn btn-secondary"
                  onClick={() => setShowCreateModal(false)}
                  disabled={savingEvent}
                >
                  Cancel
                </button>
                <button type="submit" className="btn btn-primary" disabled={savingEvent}>
                  {savingEvent ? 'Saving...' : 'Create PTM Event'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal: Generate Slots */}
      {showGenSlotsModal && activeEvent && (
        <div className="modal-backdrop" onClick={() => setShowGenSlotsModal(false)}>
          <div className="modal-card" style={{ maxWidth: '480px' }} onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <div>
                <span className="pill pill-blue">Auto Slot Generator</span>
                <h3 style={{ margin: '4px 0 0' }}>Generate Faculty Slots</h3>
              </div>
              <button className="icon-btn" onClick={() => setShowGenSlotsModal(false)}>&times;</button>
            </div>

            <form onSubmit={handleGenerateSlots} style={{ padding: '0 20px 20px' }}>
              <p style={{ fontSize: '13px', color: '#475569', margin: '0 0 16px' }}>
                Automatically generates 15-minute appointment slots for all active faculty members in <strong>{activeEvent.branch_name}</strong> from {activeEvent.start_time} to {activeEvent.end_time}.
              </p>

              <div className="form-group" style={{ marginBottom: '20px' }}>
                <label style={{ display: 'block', fontSize: '13px', fontWeight: 600, marginBottom: '4px' }}>
                  Desk / Cabin Room Prefix
                </label>
                <input
                  type="text"
                  className="input"
                  value={genRoomPrefix}
                  onChange={(e) => setGenRoomPrefix(e.target.value)}
                  placeholder="e.g. Consultation Desk, Meeting Cabin"
                  required
                  style={{ width: '100%' }}
                />
              </div>

              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px' }}>
                <button
                  type="button"
                  className="btn btn-secondary"
                  onClick={() => setShowGenSlotsModal(false)}
                  disabled={generatingSlots}
                >
                  Cancel
                </button>
                <button type="submit" className="btn btn-primary" disabled={generatingSlots}>
                  {generatingSlots ? 'Generating...' : '⚡ Generate 15-Min Slots'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {showRemindersModal && activeEvent && (
        <PTMRemindersModal
          event={activeEvent}
          onClose={() => setShowRemindersModal(false)}
          onSuccess={() => {
            reloadSlots()
            reloadEvents()
          }}
        />
      )}
    </div>
  )
}
