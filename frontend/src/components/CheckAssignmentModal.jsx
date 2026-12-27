import { useState } from 'react'
import { api } from '../api.js'
import {
  Avatar,
  Badge,
  Button,
  Empty,
  ErrorNote,
  Icon,
  Modal,
  fmtDate,
  useSubmit,
} from '../ui.jsx'

export function CheckAssignmentModal({ assignment, onClose, onSaved }) {
  const [submissions, setSubmissions] = useState(
    (assignment.submissions || []).map((s) => ({
      student_id: s.student_id,
      student_name: s.student_name,
      admission_no: s.admission_no,
      status: s.status,
      marks_obtained: s.marks_obtained !== null && s.marks_obtained !== undefined ? s.marks_obtained : '',
      faculty_remarks: s.faculty_remarks || '',
    }))
  )

  const handleStatusChange = (studentId, newStatus) => {
    setSubmissions((prev) =>
      prev.map((s) => {
        if (s.student_id !== studentId) return s
        const marks = newStatus === 'checked' && s.marks_obtained === '' ? assignment.max_marks : s.marks_obtained
        return { ...s, status: newStatus, marks_obtained: marks }
      })
    )
  }

  const handleMarksChange = (studentId, val) => {
    setSubmissions((prev) =>
      prev.map((s) => (s.student_id === studentId ? { ...s, marks_obtained: val } : s))
    )
  }

  const handleRemarksChange = (studentId, val) => {
    setSubmissions((prev) =>
      prev.map((s) => (s.student_id === studentId ? { ...s, faculty_remarks: val } : s))
    )
  }

  const handleMarkAllChecked = () => {
    setSubmissions((prev) =>
      prev.map((s) => ({
        ...s,
        status: 'checked',
        marks_obtained: s.marks_obtained !== '' ? s.marks_obtained : assignment.max_marks,
        faculty_remarks: s.faculty_remarks || 'Work checked & verified.',
      }))
    )
  }

  const { busy, error, submit } = useSubmit(async () => {
    const payload = {
      submissions: submissions.map((s) => ({
        student_id: s.student_id,
        status: s.status,
        marks_obtained: s.marks_obtained !== '' ? Number(s.marks_obtained) : null,
        faculty_remarks: s.faculty_remarks.trim(),
      })),
    }

    const updated = await api.post(`/assignments/${assignment.id}/submissions`, payload)
    onSaved?.(updated)
    onClose()
  })

  return (
    <Modal title={`Review & Grade: ${assignment.title}`} onClose={onClose}>
      <form onSubmit={submit} style={{ display: 'flex', flexDirection: 'column', gap: '14px', maxWidth: '780px' }}>
        <ErrorNote error={error} />

        {/* Assignment Context Banner */}
        <div
          style={{
            padding: '12px 16px',
            background: 'var(--surface-alt)',
            borderRadius: 'var(--radius)',
            border: '1px solid var(--line)',
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            flexWrap: 'wrap',
            gap: '8px',
          }}
        >
          <div>
            <div style={{ fontWeight: 650, fontSize: '0.95rem' }}>
              {assignment.batch_name} • {assignment.subject}
            </div>
            <div className="muted" style={{ fontSize: '0.8rem', marginTop: '2px' }}>
              Max Marks: <strong>{assignment.max_marks}</strong> • Due Date: {fmtDate(assignment.due_date)}
            </div>
          </div>

          <button
            type="button"
            className="chip"
            onClick={handleMarkAllChecked}
            style={{
              padding: '5px 12px',
              fontSize: '0.78rem',
              color: 'var(--brand-blue)',
              borderColor: 'var(--brand-blue-border)',
              background: 'var(--brand-blue-soft)',
              cursor: 'pointer',
            }}
          >
            ✓ Mark All Checked
          </button>
        </div>

        {submissions.length === 0 ? (
          <Empty title="No enrolled students in this batch" />
        ) : (
          <div className="table-wrap" style={{ maxHeight: '420px', overflowY: 'auto' }}>
            <table className="table">
              <thead>
                <tr>
                  <th>Student</th>
                  <th style={{ width: '130px' }}>Status</th>
                  <th style={{ width: '120px' }}>Marks (/{assignment.max_marks})</th>
                  <th>Faculty Remarks</th>
                </tr>
              </thead>
              <tbody>
                {submissions.map((sub) => (
                  <tr key={sub.student_id}>
                    <td>
                      <div style={{ fontWeight: 650, fontSize: '0.9rem' }}>{sub.student_name}</div>
                      <div className="muted" style={{ fontSize: '0.74rem' }}>{sub.admission_no}</div>
                    </td>
                    <td>
                      <select
                        value={sub.status}
                        onChange={(e) => handleStatusChange(sub.student_id, e.target.value)}
                        style={{ fontSize: '0.82rem', padding: '4px 8px', width: '100%' }}
                      >
                        <option value="pending">Pending</option>
                        <option value="submitted">Submitted</option>
                        <option value="checked">Checked</option>
                        <option value="late">Late</option>
                      </select>
                    </td>
                    <td>
                      <input
                        type="number"
                        step="0.5"
                        min="0"
                        max={assignment.max_marks}
                        placeholder={`0–${assignment.max_marks}`}
                        value={sub.marks_obtained}
                        onChange={(e) => handleMarksChange(sub.student_id, e.target.value)}
                        disabled={sub.status === 'pending'}
                        style={{ fontSize: '0.84rem', padding: '4px 8px', width: '90px' }}
                      />
                    </td>
                    <td>
                      <input
                        type="text"
                        placeholder="e.g. Good derivation; rework Q7"
                        value={sub.faculty_remarks}
                        onChange={(e) => handleRemarksChange(sub.student_id, e.target.value)}
                        style={{ fontSize: '0.82rem', padding: '4px 8px', width: '100%' }}
                      />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        <div className="modal-actions" style={{ marginTop: '8px' }}>
          <Button variant="secondary" type="button" onClick={onClose}>
            Cancel
          </Button>
          <Button variant="primary" type="submit" busy={busy} disabled={submissions.length === 0}>
            Save Submission Grades
          </Button>
        </div>
      </form>
    </Modal>
  )
}
