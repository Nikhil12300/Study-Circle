import React, { useState, useMemo } from 'react'
import { api } from '../api.js'
import { Modal, Button, Icon, Loading, ErrorNote, Field, useAsync } from '../ui.jsx'
import { CBSEHallTicketPrintModal } from './CBSEHallTicketPrintModal.jsx'

export function AdmitCardsManagerModal({ examId, onClose, onUpdated }) {
  const [search, setSearch] = useState('')
  const [roomFilter, setRoomFilter] = useState('')
  const [showGenForm, setShowGenForm] = useState(false)
  const [selectedCardForPrint, setSelectedCardForPrint] = useState(null)
  const [batchPrintMode, setBatchPrintMode] = useState(false)
  const [editingCard, setEditingCard] = useState(null)
  const [editRoom, setEditRoom] = useState('')
  const [editDesk, setEditDesk] = useState('')
  const [genLoading, setGenLoading] = useState(false)
  const [genError, setGenError] = useState(null)

  // Generation form fields
  const [roomPrefix, setRoomPrefix] = useState('Room 101 (Hall A)')
  const [desksPerRoom, setDesksPerRoom] = useState(25)
  const [additionalRooms, setAdditionalRooms] = useState('Room 102 (Hall B), Room 103 (Hall C)')
  const [reportingTime, setReportingTime] = useState('09:00 AM')
  const [examStartTime, setExamStartTime] = useState('09:30 AM')
  const [examEndTime, setExamEndTime] = useState('12:30 PM')
  const [centerName, setCenterName] = useState('Study Circle Academic Campus, Ghod Dod Road, Surat')
  const [rollPrefix, setRollPrefix] = useState('')

  const { data: cards, loading, error, reload } = useAsync(
    () => api.get(`/exams/${examId}/admit-cards`),
    [examId]
  )

  const cardList = cards || []

  // KPI Calculations
  const totalCards = cardList.length
  const eligibleCount = cardList.filter((c) => c.attendance_status === 'eligible').length
  const warningCount = totalCards - eligibleCount
  const feeClearedCount = cardList.filter((c) => c.fee_clearance_status === 'cleared').length
  const distinctRooms = useMemo(() => {
    return Array.from(new Set(cardList.map((c) => c.room_no))).filter(Boolean)
  }, [cardList])

  // Filtered Cards
  const filteredCards = useMemo(() => {
    return cardList.filter((c) => {
      if (roomFilter && c.room_no !== roomFilter) return false
      if (search) {
        const q = search.toLowerCase()
        const matchesName = (c.student_name || '').toLowerCase().includes(q)
        const matchesRoll = (c.roll_number || '').toLowerCase().includes(q)
        const matchesAdm = (c.admission_no || '').toLowerCase().includes(q)
        const matchesDesk = (c.desk_no || '').toLowerCase().includes(q)
        const matchesRoom = (c.room_no || '').toLowerCase().includes(q)
        if (!matchesName && !matchesRoll && !matchesAdm && !matchesDesk && !matchesRoom) {
          return false
        }
      }
      return true
    })
  }, [cardList, roomFilter, search])

  const handleGenerate = async (e) => {
    e.preventDefault()
    setGenLoading(true)
    setGenError(null)
    try {
      const extraRoomsList = additionalRooms
        .split(',')
        .map((r) => r.trim())
        .filter(Boolean)

      await api.post(`/exams/${examId}/admit-cards/generate`, {
        room_prefix: roomPrefix.trim(),
        desks_per_room: Number(desksPerRoom),
        additional_rooms: extraRoomsList,
        reporting_time: reportingTime.trim(),
        exam_start_time: examStartTime.trim(),
        exam_end_time: examEndTime.trim(),
        center_name: centerName.trim(),
        roll_prefix: rollPrefix.trim() || undefined,
      })

      setShowGenForm(false)
      reload()
      if (onUpdated) onUpdated()
    } catch (err) {
      setGenError(err.message || 'Failed to generate admit cards')
    } finally {
      setGenLoading(false)
    }
  }

  const handleSaveEdit = async (e) => {
    e.preventDefault()
    if (!editingCard) return
    try {
      await api.patch(`/exams/admit-cards/${editingCard.id}`, {
        room_no: editRoom.trim(),
        desk_no: editDesk.trim(),
      })
      setEditingCard(null)
      reload()
      if (onUpdated) onUpdated()
    } catch (err) {
      alert(err.message || 'Failed to update seating allocation')
    }
  }

  return (
    <Modal title="CBSE Hall Tickets & Exam Seating Manager" onClose={onClose}>
      <ErrorNote error={error || genError} />
      {loading && !cards && <Loading label="Loading exam admit cards and seating roster..." />}

      {/* KPI Overview Strip */}
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(130px, 1fr))',
          gap: '10px',
          marginBottom: '16px',
        }}
      >
        <div style={{ background: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: '8px', padding: '10px 14px' }}>
          <div style={{ fontSize: '0.72rem', textTransform: 'uppercase', color: '#64748b', fontWeight: 700 }}>
            Issued Tickets
          </div>
          <div style={{ fontSize: '1.25rem', fontWeight: 800, color: '#0f172a', marginTop: '2px' }}>
            {totalCards}
          </div>
        </div>

        <div style={{ background: '#f0fdf4', border: '1px solid #bbf7d0', borderRadius: '8px', padding: '10px 14px' }}>
          <div style={{ fontSize: '0.72rem', textTransform: 'uppercase', color: '#166534', fontWeight: 700 }}>
            Attendance Eligible
          </div>
          <div style={{ fontSize: '1.25rem', fontWeight: 800, color: '#15803d', marginTop: '2px' }}>
            {eligibleCount}
          </div>
        </div>

        <div style={{ background: '#fffbeb', border: '1px solid #fde68a', borderRadius: '8px', padding: '10px 14px' }}>
          <div style={{ fontSize: '0.72rem', textTransform: 'uppercase', color: '#92400e', fontWeight: 700 }}>
            Conditional / Warning
          </div>
          <div style={{ fontSize: '1.25rem', fontWeight: 800, color: '#b45309', marginTop: '2px' }}>
            {warningCount}
          </div>
        </div>

        <div style={{ background: '#eff6ff', border: '1px solid #bfdbfe', borderRadius: '8px', padding: '10px 14px' }}>
          <div style={{ fontSize: '0.72rem', textTransform: 'uppercase', color: '#1e40af', fontWeight: 700 }}>
            Exam Rooms
          </div>
          <div style={{ fontSize: '1.25rem', fontWeight: 800, color: '#1d4ed8', marginTop: '2px' }}>
            {distinctRooms.length || 0}
          </div>
        </div>
      </div>

      {/* Action Toolbar */}
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          flexWrap: 'wrap',
          gap: '10px',
          marginBottom: '14px',
        }}
      >
        <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', alignItems: 'center' }}>
          <Button
            variant="primary"
            onClick={() => setShowGenForm(!showGenForm)}
          >
            <Icon name="plus" size={15} />
            <span>{totalCards > 0 ? 'Reallocate / Generate Seating' : 'Generate Hall Tickets'}</span>
          </Button>

          {totalCards > 0 && (
            <Button
              variant="secondary"
              onClick={() => setBatchPrintMode(true)}
              style={{
                borderColor: 'var(--brand-blue-border, #bfdbfe)',
                background: 'var(--brand-blue-soft, #eff6ff)',
                color: 'var(--brand-blue, #2563eb)',
              }}
            >
              <Icon name="printer" size={15} />
              <span>Batch Print All ({totalCards})</span>
            </Button>
          )}
        </div>

        <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
          {distinctRooms.length > 1 && (
            <select
              value={roomFilter}
              onChange={(e) => setRoomFilter(e.target.value)}
              style={{ fontSize: '0.82rem', padding: '6px 10px', borderRadius: '6px' }}
            >
              <option value="">All Examination Rooms</option>
              {distinctRooms.map((r) => (
                <option key={r} value={r}>
                  {r}
                </option>
              ))}
            </select>
          )}

          <input
            type="text"
            placeholder="Search student, roll, desk..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            style={{ fontSize: '0.82rem', padding: '6px 10px', borderRadius: '6px', width: '180px' }}
          />
        </div>
      </div>

      {/* Generation Configuration Accordion Form */}
      {showGenForm && (
        <form
          onSubmit={handleGenerate}
          style={{
            background: 'var(--panel-subtle, #f8fafc)',
            border: '1px solid var(--border-color, #e2e8f0)',
            borderRadius: '8px',
            padding: '16px',
            marginBottom: '16px',
          }}
        >
          <div style={{ fontWeight: 700, fontSize: '0.92rem', marginBottom: '12px' }}>
            ⚙️ Seating Allocation & Roll Number Configuration
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '12px' }}>
            <Field label="Primary Room / Hall Name">
              <input
                type="text"
                required
                value={roomPrefix}
                onChange={(e) => setRoomPrefix(e.target.value)}
                placeholder="Room 101 (Hall A)"
              />
            </Field>

            <Field label="Desk Capacity per Room">
              <input
                type="number"
                min="5"
                max="100"
                required
                value={desksPerRoom}
                onChange={(e) => setDesksPerRoom(e.target.value)}
              />
            </Field>

            <Field label="Additional Overflow Rooms (comma-separated)">
              <input
                type="text"
                value={additionalRooms}
                onChange={(e) => setAdditionalRooms(e.target.value)}
                placeholder="Room 102 (Hall B), Room 103 (Hall C)"
              />
            </Field>

            <Field label="Candidate Roll Prefix (optional)">
              <input
                type="text"
                value={rollPrefix}
                onChange={(e) => setRollPrefix(e.target.value)}
                placeholder="e.g. SUR-10-PRE"
              />
            </Field>

            <Field label="Candidate Reporting Time">
              <input
                type="text"
                value={reportingTime}
                onChange={(e) => setReportingTime(e.target.value)}
                placeholder="09:00 AM"
              />
            </Field>

            <Field label="Exam Start & End Time">
              <div style={{ display: 'flex', gap: '6px' }}>
                <input
                  type="text"
                  value={examStartTime}
                  onChange={(e) => setExamStartTime(e.target.value)}
                  placeholder="09:30 AM"
                />
                <input
                  type="text"
                  value={examEndTime}
                  onChange={(e) => setExamEndTime(e.target.value)}
                  placeholder="12:30 PM"
                />
              </div>
            </Field>

            <Field label="Examination Center Campus">
              <input
                type="text"
                value={centerName}
                onChange={(e) => setCenterName(e.target.value)}
                placeholder="Study Circle Academic Campus, Ghod Dod Road, Surat"
              />
            </Field>
          </div>

          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px', marginTop: '14px' }}>
            <Button type="button" variant="secondary" onClick={() => setShowGenForm(false)}>
              Cancel
            </Button>
            <Button type="submit" variant="primary" disabled={genLoading}>
              {genLoading ? 'Allocating & Generating...' : 'Generate & Assign Seating'}
            </Button>
          </div>
        </form>
      )}

      {/* Seating Table */}
      {totalCards === 0 && !loading && (
        <div
          style={{
            textAlign: 'center',
            padding: '36px 20px',
            background: 'var(--panel-subtle, #f8fafc)',
            border: '1px dashed var(--border-color, #e2e8f0)',
            borderRadius: '8px',
          }}
        >
          <div style={{ fontSize: '2rem', marginBottom: '8px' }}>🎫</div>
          <div style={{ fontWeight: 700, fontSize: '1rem', color: '#0f172a' }}>
            No Admit Cards Issued Yet
          </div>
          <p className="muted" style={{ margin: '4px 0 14px', fontSize: '0.84rem' }}>
            Click below to auto-assign room numbers, desk numbers, and generate official CBSE Hall Tickets.
          </p>
          <Button variant="primary" onClick={() => setShowGenForm(true)}>
            <Icon name="plus" size={15} />
            <span>Generate Hall Tickets for this Exam</span>
          </Button>
        </div>
      )}

      {totalCards > 0 && (
        <div style={{ maxHeight: '52vh', overflowY: 'auto', border: '1px solid var(--border-color, #e2e8f0)', borderRadius: '8px' }}>
          <table className="data-table" style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.85rem' }}>
            <thead>
              <tr style={{ background: '#f8fafc', borderBottom: '1px solid #e2e8f0', textAlign: 'left' }}>
                <th style={{ padding: '8px 12px' }}>Roll No.</th>
                <th style={{ padding: '8px 12px' }}>Candidate Name</th>
                <th style={{ padding: '8px 12px' }}>Room / Hall</th>
                <th style={{ padding: '8px 12px', textAlign: 'center' }}>Desk</th>
                <th style={{ padding: '8px 12px', textAlign: 'center' }}>Attendance</th>
                <th style={{ padding: '8px 12px', textAlign: 'center' }}>Fee Dues</th>
                <th style={{ padding: '8px 12px', textAlign: 'right' }}>Actions</th>
              </tr>
            </thead>
            <tbody>
              {filteredCards.map((card) => {
                const isEligible = card.attendance_status === 'eligible'
                const isCleared = card.fee_clearance_status === 'cleared'

                return (
                  <tr key={card.id} style={{ borderBottom: '1px solid #f1f5f9' }}>
                    <td style={{ padding: '8px 12px', fontWeight: 700, color: '#1e40af' }}>
                      {card.roll_number}
                    </td>
                    <td style={{ padding: '8px 12px' }}>
                      <div style={{ fontWeight: 650 }}>{card.student_name}</div>
                      <div className="muted" style={{ fontSize: '0.74rem' }}>Adm: {card.admission_no}</div>
                    </td>
                    <td style={{ padding: '8px 12px', fontWeight: 600 }}>
                      {card.room_no}
                    </td>
                    <td style={{ padding: '8px 12px', textAlign: 'center' }}>
                      <span
                        style={{
                          background: '#0f172a',
                          color: '#f59e0b',
                          fontWeight: 800,
                          padding: '2px 8px',
                          borderRadius: '4px',
                          fontSize: '0.78rem',
                        }}
                      >
                        {card.desk_no}
                      </span>
                    </td>
                    <td style={{ padding: '8px 12px', textAlign: 'center' }}>
                      <span
                        style={{
                          display: 'inline-block',
                          padding: '2px 6px',
                          borderRadius: '4px',
                          fontSize: '0.72rem',
                          fontWeight: 700,
                          background: isEligible ? '#dcfce7' : '#fef3c7',
                          color: isEligible ? '#166534' : '#92400e',
                        }}
                      >
                        {isEligible ? `${card.attendance_percentage ?? 100}% ✓` : `${card.attendance_percentage ?? 65}% ⚠️`}
                      </span>
                    </td>
                    <td style={{ padding: '8px 12px', textAlign: 'center' }}>
                      <span
                        style={{
                          display: 'inline-block',
                          padding: '2px 6px',
                          borderRadius: '4px',
                          fontSize: '0.72rem',
                          fontWeight: 700,
                          background: isCleared ? '#dcfce7' : '#fee2e2',
                          color: isCleared ? '#166534' : '#991b1b',
                        }}
                      >
                        {isCleared ? 'Cleared' : 'Pending'}
                      </span>
                    </td>
                    <td style={{ padding: '8px 12px', textAlign: 'right' }}>
                      <div style={{ display: 'inline-flex', gap: '6px' }}>
                        <button
                          type="button"
                          className="chip"
                          onClick={() => {
                            setEditingCard(card)
                            setEditRoom(card.room_no)
                            setEditDesk(card.desk_no)
                          }}
                          title="Change Room / Desk"
                          style={{
                            padding: '3px 8px',
                            fontSize: '0.74rem',
                            cursor: 'pointer',
                          }}
                        >
                          Seat
                        </button>
                        <button
                          type="button"
                          className="chip"
                          onClick={() => setSelectedCardForPrint(card)}
                          title="Print Official Admit Card"
                          style={{
                            padding: '3px 8px',
                            fontSize: '0.74rem',
                            color: '#2563eb',
                            borderColor: '#bfdbfe',
                            background: '#eff6ff',
                            cursor: 'pointer',
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: '3px',
                          }}
                        >
                          <Icon name="printer" size={12} />
                          <span>Admit Card</span>
                        </button>
                      </div>
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      )}

      {/* Edit Seat Modal */}
      {editingCard && (
        <Modal title={`Reassign Seat • ${editingCard.student_name}`} onClose={() => setEditingCard(null)}>
          <form onSubmit={handleSaveEdit}>
            <div style={{ marginBottom: '12px', fontSize: '0.85rem' }}>
              Roll Number: <strong>{editingCard.roll_number}</strong> • Adm: {editingCard.admission_no}
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
              <Field label="Examination Hall / Room No.">
                <input
                  type="text"
                  required
                  value={editRoom}
                  onChange={(e) => setEditRoom(e.target.value)}
                />
              </Field>
              <Field label="Allocated Desk No. (e.g. D-08, D-SP-01)">
                <input
                  type="text"
                  required
                  value={editDesk}
                  onChange={(e) => setEditDesk(e.target.value)}
                />
              </Field>
            </div>
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px', marginTop: '16px' }}>
              <Button type="button" variant="secondary" onClick={() => setEditingCard(null)}>
                Cancel
              </Button>
              <Button type="submit" variant="primary">
                Save Allocation
              </Button>
            </div>
          </form>
        </Modal>
      )}

      {/* Individual Print Modal */}
      {selectedCardForPrint && (
        <CBSEHallTicketPrintModal
          admitCard={selectedCardForPrint}
          onClose={() => setSelectedCardForPrint(null)}
        />
      )}

      {/* Batch Print Modal */}
      {batchPrintMode && (
        <CBSEHallTicketPrintModal
          admitCards={filteredCards}
          onClose={() => setBatchPrintMode(false)}
        />
      )}
    </Modal>
  )
}
