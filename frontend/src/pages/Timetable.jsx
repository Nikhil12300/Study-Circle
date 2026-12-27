import { useMemo, useState, useEffect } from 'react'
import { useAuth } from '../auth.jsx'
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
  PageHead,
  StatCard,
  useAsync,
  useSubmit,
} from '../ui.jsx'

const DAYS_OF_WEEK = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday']

function format12h(time24) {
  if (!time24) return ''
  const [hStr, mStr] = time24.split(':')
  let h = parseInt(hStr, 10)
  const ampm = h >= 12 ? 'PM' : 'AM'
  h = h % 12 || 12
  return `${h}:${mStr} ${ampm}`
}

function AddSlotModal({ branchId, rooms, batches, onClose, onCreated }) {
  const [batchId, setBatchId] = useState(batches[0]?.id || '')
  const [dayOfWeek, setDayOfWeek] = useState('Monday')
  const [startTime, setStartTime] = useState('16:00')
  const [endTime, setEndTime] = useState('17:30')
  const [roomName, setRoomName] = useState(rooms[0] || 'Room 101')
  const [customRoom, setCustomRoom] = useState('')
  const [facultyId, setFacultyId] = useState('')

  // Conflict checking state
  const [checking, setChecking] = useState(false)
  const [conflictResult, setConflictResult] = useState(null)

  const selectedBatch = batches.find((b) => b.id === Number(batchId))
  const effectiveRoom = roomName === '__other__' ? customRoom : roomName

  useEffect(() => {
    if (selectedBatch && !facultyId) {
      setFacultyId(selectedBatch.faculty_id ? String(selectedBatch.faculty_id) : '')
    }
  }, [selectedBatch, facultyId])

  // Debounced real-time conflict checker
  useEffect(() => {
    if (!batchId || !dayOfWeek || !startTime || !endTime || !effectiveRoom) return

    let cancelled = false
    const timer = setTimeout(async () => {
      setChecking(true)
      try {
        const payload = {
          batch_id: Number(batchId),
          day_of_week: dayOfWeek,
          start_time: startTime,
          end_time: endTime,
          room_name: effectiveRoom,
          faculty_id: facultyId ? Number(facultyId) : undefined,
        }
        const res = await api.post('/timetable/check-conflict', payload)
        if (!cancelled) {
          setConflictResult(res)
        }
      } catch {
        // ignore background conflict errors
      } finally {
        if (!cancelled) setChecking(false)
      }
    }, 300)

    return () => {
      cancelled = true
      clearTimeout(timer)
    }
  }, [batchId, dayOfWeek, startTime, endTime, effectiveRoom, facultyId])

  const { busy, error, submit } = useSubmit(async () => {
    if (!batchId) throw new Error('Please select a batch')
    if (!effectiveRoom.trim()) throw new Error('Please specify a classroom name')
    if (startTime >= endTime) throw new Error('End time must be after start time')

    const payload = {
      batch_id: Number(batchId),
      day_of_week: dayOfWeek,
      start_time: startTime,
      end_time: endTime,
      room_name: effectiveRoom.trim(),
      faculty_id: facultyId ? Number(facultyId) : undefined,
    }

    const created = await api.post('/timetable', payload)
    onCreated?.(created)
    onClose()
  })

  return (
    <Modal title="Schedule Timetable Slot" onClose={onClose}>
      <form onSubmit={submit} className="form-grid">
        <ErrorNote error={error} />

        <Field label="Target Batch">
          <select value={batchId} onChange={(e) => setBatchId(e.target.value)} required>
            {batches.map((b) => (
              <option key={b.id} value={b.id}>
                {b.name} (Class {b.class_level} • {b.subject})
              </option>
            ))}
          </select>
        </Field>

        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px' }}>
          <Field label="Day of Week">
            <select value={dayOfWeek} onChange={(e) => setDayOfWeek(e.target.value)} required>
              {DAYS_OF_WEEK.map((d) => (
                <option key={d} value={d}>
                  {d}
                </option>
              ))}
            </select>
          </Field>

          <Field label="Classroom / Hall">
            <select
              value={roomName}
              onChange={(e) => {
                setRoomName(e.target.value)
                if (e.target.value !== '__other__') setCustomRoom('')
              }}
              required
            >
              {rooms.map((r) => (
                <option key={r} value={r}>
                  {r}
                </option>
              ))}
              <option value="__other__">+ Custom Room Name…</option>
            </select>
          </Field>
        </div>

        {roomName === '__other__' && (
          <Field label="Custom Classroom Name">
            <input
              type="text"
              placeholder="e.g. Lab 2 / Audio-Visual Hall"
              value={customRoom}
              onChange={(e) => setCustomRoom(e.target.value)}
              required
            />
          </Field>
        )}

        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px' }}>
          <Field label="Lecture Start Time">
            <input
              type="time"
              value={startTime}
              onChange={(e) => setStartTime(e.target.value)}
              required
            />
          </Field>

          <Field label="Lecture End Time">
            <input
              type="time"
              value={endTime}
              onChange={(e) => setEndTime(e.target.value)}
              required
            />
          </Field>
        </div>

        {/* Real-time Conflict Alert Box */}
        {checking ? (
          <div className="note" style={{ fontSize: '0.82rem', padding: '8px 12px' }}>
            Checking room and faculty availability…
          </div>
        ) : conflictResult ? (
          conflictResult.has_conflict ? (
            <div className="note note-bad" style={{ fontSize: '0.85rem', padding: '10px 14px' }}>
              <strong>⚠️ Scheduling Conflict Detected:</strong>
              <ul style={{ margin: '4px 0 0 16px', padding: 0 }}>
                {conflictResult.conflicts.map((c, i) => (
                  <li key={i}>{c}</li>
                ))}
              </ul>
            </div>
          ) : (
            <div className="note note-ok" style={{ fontSize: '0.85rem', padding: '8px 12px', display: 'flex', alignItems: 'center', gap: '8px' }}>
              <Icon name="checkCircle" size={16} />
              <span>Room and faculty are available for this slot.</span>
            </div>
          )
        ) : null}

        <div className="modal-actions" style={{ marginTop: '8px' }}>
          <Button variant="secondary" type="button" onClick={onClose}>
            Cancel
          </Button>
          <Button
            variant="primary"
            type="submit"
            busy={busy}
            disabled={conflictResult?.has_conflict}
          >
            Create Schedule Slot
          </Button>
        </div>
      </form>
    </Modal>
  )
}

export default function Timetable() {
  const { user, isAdmin, isSuper, scope, branches } = useAuth()
  const [selectedDay, setSelectedDay] = useState('all')
  const [selectedRoom, setSelectedRoom] = useState('all')
  const [selectedBatch, setSelectedBatch] = useState('all')
  const [viewMode, setViewMode] = useState('grid') // 'grid' | 'list'
  const [showAddModal, setShowAddModal] = useState(false)
  const [deleteId, setDeleteId] = useState(null)

  // Fetch timetable slots
  const slotsReq = useAsync(
    () => api.get('/timetable', { branch_id: scope }),
    [scope]
  )

  // Fetch branch classrooms
  const roomsReq = useAsync(
    () => api.get('/timetable/rooms', { branch_id: scope }),
    [scope]
  )

  // Fetch batches for creating/filtering slots
  const batchesReq = useAsync(
    () => api.get('/batches', { branch_id: scope }),
    [scope]
  )

  const slots = slotsReq.data || []
  const availableRooms = roomsReq.data?.rooms || []
  const batches = batchesReq.data || []

  // Dynamic list of rooms present in slots plus default branch rooms
  const allRooms = useMemo(() => {
    const s = new Set(availableRooms)
    slots.forEach((slot) => {
      if (slot.room_name) s.add(slot.room_name)
    })
    return Array.from(s)
  }, [availableRooms, slots])

  // Filter slots
  const filteredSlots = useMemo(() => {
    return slots.filter((slot) => {
      if (selectedDay !== 'all' && slot.day_of_week !== selectedDay) return false
      if (selectedRoom !== 'all' && slot.room_name !== selectedRoom) return false
      if (selectedBatch !== 'all' && slot.batch_id !== Number(selectedBatch)) return false
      return true
    })
  }, [slots, selectedDay, selectedRoom, selectedBatch])

  // Group slots by Day
  const slotsByDay = useMemo(() => {
    const map = {}
    DAYS_OF_WEEK.forEach((d) => {
      map[d] = []
    })
    filteredSlots.forEach((slot) => {
      if (!map[slot.day_of_week]) map[slot.day_of_week] = []
      map[slot.day_of_week].push(slot)
    })
    // Sort slots chronologically within each day
    Object.keys(map).forEach((d) => {
      map[d].sort((a, b) => a.start_time.localeCompare(b.start_time))
    })
    return map
  }, [filteredSlots])

  // Quick statistics
  const totalSlots = slots.length
  const uniqueBatchesScheduled = new Set(slots.map((s) => s.batch_id)).size
  const totalRoomsUsed = new Set(slots.map((s) => s.room_name)).size

  const handleDeleteSlot = async (slotId) => {
    if (!window.confirm('Are you sure you want to remove this timetable slot?')) return
    setDeleteId(slotId)
    try {
      await api.del(`/timetable/${slotId}`)
      slotsReq.reload()
    } catch (err) {
      alert(err.message || 'Failed to remove slot')
    } finally {
      setDeleteId(null)
    }
  }

  const currentBranchName = isSuper
    ? scope
      ? branches.find((b) => b.id === scope)?.name
      : 'All Surat Branches'
    : user.branch_name

  return (
    <>
      <PageHead
        title="Batch Timetable & Room Scheduling"
        sub={`${currentBranchName} • Weekly classroom allocations, lecture timings, and faculty availability.`}
        actions={
          <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
            <button
              className="btn btn-secondary"
              onClick={() => window.print()}
              title="Print timetable sheet"
            >
              <Icon name="printer" size={16} />
              <span>Print Schedule</span>
            </button>
            {isAdmin && (
              <Button
                variant="primary"
                onClick={() => setShowAddModal(true)}
                disabled={batches.length === 0}
              >
                <Icon name="plus" size={16} />
                <span>Add Timetable Slot</span>
              </Button>
            )}
          </div>
        }
      />

      {/* Role Notice Banner */}
      {user.role === 'faculty' && (
        <div className="note note-ok" style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
          <Icon name="user" size={18} />
          <div>
            <strong>Faculty Schedule View:</strong> Showing your assigned CBSE coaching lectures across all days.
          </div>
        </div>
      )}

      {user.role === 'student' && (
        <div className="note note-ok" style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
          <Icon name="book" size={18} />
          <div>
            <strong>Student Class Timetable:</strong> Showing your active CBSE lecture schedules and room locations.
          </div>
        </div>
      )}

      {/* High-level KPIs */}
      <div className="kpi-grid">
        <StatCard
          label="Weekly Lecture Slots"
          value={totalSlots}
          icon="calendar"
          iconColor="blue"
          trend="Mon – Sun"
          trendTone="ok"
        />
        <StatCard
          label="Batches Scheduled"
          value={uniqueBatchesScheduled}
          icon="book"
          iconColor="green"
          trend={`Out of ${batches.length} total`}
          trendTone="ok"
        />
        <StatCard
          label="Classrooms Utilized"
          value={totalRoomsUsed}
          icon="building"
          iconColor="purple"
          trend={`${allRooms.length} available`}
          trendTone="ok"
        />
      </div>

      {/* Filter and View Controls Bar */}
      <div
        className="panel"
        style={{
          display: 'flex',
          flexWrap: 'wrap',
          gap: '12px',
          alignItems: 'center',
          justifyContent: 'space-between',
          padding: '14px 18px',
        }}
      >
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '10px', alignItems: 'center' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
            <Icon name="filter" size={16} className="muted" />
            <span style={{ fontSize: '0.85rem', fontWeight: 600 }}>Filter:</span>
          </div>

          <select
            value={selectedDay}
            onChange={(e) => setSelectedDay(e.target.value)}
            style={{ fontSize: '0.85rem', padding: '6px 10px' }}
          >
            <option value="all">All Days (Mon–Sun)</option>
            {DAYS_OF_WEEK.map((d) => (
              <option key={d} value={d}>
                {d}
              </option>
            ))}
          </select>

          <select
            value={selectedRoom}
            onChange={(e) => setSelectedRoom(e.target.value)}
            style={{ fontSize: '0.85rem', padding: '6px 10px' }}
          >
            <option value="all">All Classrooms ({allRooms.length})</option>
            {allRooms.map((r) => (
              <option key={r} value={r}>
                {r}
              </option>
            ))}
          </select>

          <select
            value={selectedBatch}
            onChange={(e) => setSelectedBatch(e.target.value)}
            style={{ fontSize: '0.85rem', padding: '6px 10px' }}
          >
            <option value="all">All Batches ({batches.length})</option>
            {batches.map((b) => (
              <option key={b.id} value={b.id}>
                {b.name} (Cl. {b.class_level})
              </option>
            ))}
          </select>
        </div>

        {/* View Switcher */}
        <div style={{ display: 'flex', gap: '4px', background: 'var(--surface-alt)', padding: '3px', borderRadius: 'var(--radius)' }}>
          <button
            type="button"
            className={`btn btn-${viewMode === 'grid' ? 'primary' : 'ghost'}`}
            style={{ padding: '4px 10px', fontSize: '0.8rem' }}
            onClick={() => setViewMode('grid')}
          >
            Weekly Grid
          </button>
          <button
            type="button"
            className={`btn btn-${viewMode === 'list' ? 'primary' : 'ghost'}`}
            style={{ padding: '4px 10px', fontSize: '0.8rem' }}
            onClick={() => setViewMode('list')}
          >
            Timeline List
          </button>
        </div>
      </div>

      <ErrorNote error={slotsReq.error} onRetry={slotsReq.reload} />
      {slotsReq.loading && !slots.length && <Loading label="Loading batch timetable matrix" />}

      {/* Main Content Area */}
      {!slotsReq.loading && filteredSlots.length === 0 ? (
        <Empty title="No timetable slots found">
          {isAdmin
            ? 'Get started by clicking "+ Add Timetable Slot" above to schedule classes and assign classrooms.'
            : 'No scheduled lectures match the selected filters.'}
        </Empty>
      ) : viewMode === 'grid' ? (
        /* Weekly Matrix Grid */
        <div className="timetable-matrix-grid">
          {DAYS_OF_WEEK.filter((d) => selectedDay === 'all' || selectedDay === d).map((day) => {
            const daySlots = slotsByDay[day] || []
            const isToday =
              new Date().toLocaleDateString('en-US', { weekday: 'long' }) === day

            return (
              <div
                key={day}
                className={`timetable-day-col ${isToday ? 'timetable-today-col' : ''}`}
              >
                <div className="timetable-day-header">
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                    <span className="timetable-day-title">{day}</span>
                    {isToday && (
                      <span className="badge badge-ok" style={{ fontSize: '0.68rem', padding: '2px 6px' }}>
                        Today
                      </span>
                    )}
                  </div>
                  <span className="timetable-slot-count">
                    {daySlots.length} {daySlots.length === 1 ? 'lecture' : 'lectures'}
                  </span>
                </div>

                <div className="timetable-day-body">
                  {daySlots.length === 0 ? (
                    <div className="timetable-empty-day">No lectures scheduled</div>
                  ) : (
                    daySlots.map((slot) => (
                      <div key={slot.id} className="timetable-slot-card">
                        <div className="timetable-slot-time">
                          <Icon name="clock" size={13} />
                          <span>
                            {format12h(slot.start_time)} – {format12h(slot.end_time)}
                          </span>
                        </div>

                        <div className="timetable-slot-main">
                          <div className="timetable-slot-batch">
                            <span className="batch-name" title={slot.batch_name}>
                              {slot.batch_name}
                            </span>
                            <span className="badge badge-neutral" style={{ fontSize: '0.7rem' }}>
                              Class {slot.class_level}
                            </span>
                          </div>

                          <div className="timetable-slot-sub muted" style={{ fontSize: '0.8rem', marginTop: '2px' }}>
                            {slot.subject}
                          </div>

                          <div className="timetable-slot-details">
                            <div className="timetable-slot-room" title="Classroom Location">
                              <span style={{ color: '#0284c7' }}>📍</span>
                              <span>{slot.room_name}</span>
                            </div>

                            {slot.faculty_name && (
                              <div className="timetable-slot-faculty" title="Faculty">
                                <Avatar name={slot.faculty_name} size={18} />
                                <span>{slot.faculty_name}</span>
                              </div>
                            )}

                            {slot.student_count > 0 && (
                              <div className="timetable-slot-students muted" style={{ fontSize: '0.74rem' }}>
                                <Icon name="users" size={12} />
                                <span>{slot.student_count} enrolled</span>
                              </div>
                            )}
                          </div>
                        </div>

                        {isAdmin && (
                          <div className="timetable-slot-footer">
                            <button
                              type="button"
                              className="link"
                              style={{ color: '#ef4444', fontSize: '0.75rem', padding: 0 }}
                              onClick={() => handleDeleteSlot(slot.id)}
                              disabled={deleteId === slot.id}
                            >
                              {deleteId === slot.id ? 'Removing…' : 'Delete Slot'}
                            </button>
                          </div>
                        )}
                      </div>
                    ))
                  )}
                </div>
              </div>
            )
          })}
        </div>
      ) : (
        /* Timeline List View */
        <div className="panel" style={{ padding: '0', overflow: 'hidden' }}>
          <div className="table-wrap">
            <table className="table">
              <thead>
                <tr>
                  <th>Day & Time</th>
                  <th>Batch & Class</th>
                  <th>Subject</th>
                  <th>Classroom / Hall</th>
                  <th>Faculty</th>
                  <th>Students</th>
                  {isAdmin && <th style={{ textAlign: 'right' }}>Actions</th>}
                </tr>
              </thead>
              <tbody>
                {filteredSlots.map((slot) => (
                  <tr key={slot.id}>
                    <td>
                      <div style={{ fontWeight: 650 }}>{slot.day_of_week}</div>
                      <div className="muted" style={{ fontSize: '0.8rem' }}>
                        {format12h(slot.start_time)} – {format12h(slot.end_time)}
                      </div>
                    </td>
                    <td>
                      <div style={{ fontWeight: 600 }}>{slot.batch_name}</div>
                      <span className="badge badge-neutral" style={{ fontSize: '0.72rem' }}>
                        Class {slot.class_level}
                      </span>
                    </td>
                    <td>{slot.subject}</td>
                    <td>
                      <span style={{ fontWeight: 600, color: '#0369a1' }}>
                        📍 {slot.room_name}
                      </span>
                    </td>
                    <td>
                      {slot.faculty_name ? (
                        <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                          <Avatar name={slot.faculty_name} size={22} />
                          <span>{slot.faculty_name}</span>
                        </div>
                      ) : (
                        <span className="muted">Unassigned</span>
                      )}
                    </td>
                    <td>{slot.student_count || '—'}</td>
                    {isAdmin && (
                      <td style={{ textAlign: 'right' }}>
                        <button
                          type="button"
                          className="link"
                          style={{ color: '#ef4444' }}
                          onClick={() => handleDeleteSlot(slot.id)}
                          disabled={deleteId === slot.id}
                        >
                          {deleteId === slot.id ? 'Deleting…' : 'Delete'}
                        </button>
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Classroom Utilization Summary Card */}
      <div className="panel" style={{ padding: '20px 24px', marginTop: '12px' }}>
        <h3 style={{ margin: '0 0 4px', fontSize: '1.1rem' }}>Classroom Utilization Summary</h3>
        <p className="muted" style={{ margin: '0 0 16px', fontSize: '0.85rem' }}>
          Overview of room allocation and booked hours across this coaching campus.
        </p>

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(260px, 1fr))', gap: '14px' }}>
          {allRooms.map((room) => {
            const roomSlots = slots.filter((s) => s.room_name === room)
            const batchesInRoom = Array.from(new Set(roomSlots.map((s) => s.batch_name)))
            return (
              <div
                key={room}
                style={{
                  padding: '14px 16px',
                  background: 'var(--surface-alt)',
                  borderRadius: 'var(--radius)',
                  border: '1px solid var(--line)',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '6px',
                }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
                  <span style={{ fontWeight: 650, fontSize: '0.92rem' }}>{room}</span>
                  <span className={`badge ${roomSlots.length > 0 ? 'badge-ok' : 'badge-neutral'}`}>
                    {roomSlots.length > 0 ? `${roomSlots.length} slots` : 'Available'}
                  </span>
                </div>
                <div className="muted" style={{ fontSize: '0.8rem' }}>
                  {batchesInRoom.length > 0 ? (
                    <span>Batches: {batchesInRoom.join(', ')}</span>
                  ) : (
                    <span>No active batches scheduled</span>
                  )}
                </div>
              </div>
            )
          })}
        </div>
      </div>

      {showAddModal && (
        <AddSlotModal
          branchId={scope}
          rooms={availableRooms}
          batches={batches}
          onClose={() => setShowAddModal(false)}
          onCreated={() => slotsReq.reload()}
        />
      )}
    </>
  )
}
