import React, { useState } from 'react'
import { api } from '../api.js'
import { Modal, Button, Field, ErrorNote } from '../ui.jsx'

const POPULAR_SURAT_SCHOOLS = [
  'Delhi Public School (DPS Surat)',
  'Reliance Foundation School, Hazira',
  'Tapti Valley International School',
  'Fountainhead School, Kunkni',
  'Ryan International School, Adajan',
  'LP Savani International School, Pal',
  'Essar International School',
  'GD Goenka Public School, Vesu',
  'J.H. Ambani School, Surat',
  'Hills High School, Vesu',
  'S.D. Jain Modern School, Vesu',
  'Lourdes Convent School, Athwagate',
]

const TARGET_STREAMS = [
  '9th Foundation (Maths, Science, English, SS, Hindi)',
  '10th Board Master (Maths, Science, English, SS, Hindi)',
  '11th Science (Maths, Biology, Physics, Chemistry)',
  '12th Science (Maths, Biology, Physics, Chemistry)',
  '11th Commerce (Accountancy, Business Studies, Economics, English, Entrepreneurship, IP)',
  '12th Commerce (Accountancy, Business Studies, Economics, English, Entrepreneurship, IP)',
]

const LEAD_SOURCES = [
  { id: 'walk_in', label: 'Walk-in Counseling Desk' },
  { id: 'referral', label: 'Parent / Student Referral' },
  { id: 'website', label: 'Website / Digital Inquiry' },
  { id: 'hoarding', label: 'Surat City Hoarding / Banner' },
  { id: 'seminar', label: 'School Seminar / Career Workshop' },
  { id: 'social_media', label: 'Instagram / YouTube Ads' },
]

export function NewInquiryModal({ onClose, onCreated, counselors = [] }) {
  const tomorrowStr = new Date(Date.now() + 86400000).toISOString().slice(0, 10)

  const [studentName, setStudentName] = useState('')
  const [guardianName, setGuardianName] = useState('')
  const [phone, setPhone] = useState('')
  const [email, setEmail] = useState('')
  const [currentSchool, setCurrentSchool] = useState('')
  const [classLevel, setClassLevel] = useState('10')
  const [targetStream, setTargetStream] = useState(TARGET_STREAMS[1])
  const [source, setSource] = useState('walk_in')
  const [counselorId, setCounselorId] = useState(counselors[0]?.id || '')
  const [nextFollowupDate, setNextFollowupDate] = useState(tomorrowStr)
  const [notes, setNotes] = useState('')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState(null)

  const handleSubmit = async (e) => {
    e.preventDefault()
    setLoading(true)
    setError(null)
    try {
      await api.post('/inquiries', {
        student_name: studentName.trim(),
        guardian_name: guardianName.trim(),
        phone: phone.trim(),
        email: email.trim() || undefined,
        current_school: currentSchool.trim(),
        class_level: classLevel,
        target_stream: targetStream,
        source,
        counselor_id: counselorId ? Number(counselorId) : undefined,
        next_followup_date: nextFollowupDate || undefined,
        notes: notes.trim() || undefined,
      })

      if (onCreated) onCreated()
      onClose()
    } catch (err) {
      setError(err.message || 'Failed to capture inquiry lead')
    } finally {
      setLoading(false)
    }
  }

  return (
    <Modal title="Capture New Walk-in / Prospective Inquiry" onClose={onClose}>
      <form onSubmit={handleSubmit}>
        <ErrorNote error={error} />

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '12px' }}>
          <Field label="Student Full Name *">
            <input
              type="text"
              required
              placeholder="e.g. Aarav Patel"
              value={studentName}
              onChange={(e) => setStudentName(e.target.value)}
            />
          </Field>

          <Field label="Parent / Guardian Name *">
            <input
              type="text"
              required
              placeholder="e.g. Rajesh Patel"
              value={guardianName}
              onChange={(e) => setGuardianName(e.target.value)}
            />
          </Field>

          <Field label="WhatsApp / Contact Phone *">
            <input
              type="tel"
              required
              placeholder="e.g. 98250 12345"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
            />
          </Field>

          <Field label="Parent / Student Email">
            <input
              type="email"
              placeholder="e.g. rajesh.patel@gmail.com"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
          </Field>

          <Field label="Class Level *">
            <select
              value={classLevel}
              onChange={(e) => {
                const lvl = e.target.value
                setClassLevel(lvl)
                if (lvl === '9') setTargetStream(TARGET_STREAMS[0])
                else if (lvl === '10') setTargetStream(TARGET_STREAMS[1])
                else if (lvl === '11' || lvl === '12') setTargetStream(TARGET_STREAMS[2])
              }}
            >
              <option value="9">Class 9th (CBSE Foundation)</option>
              <option value="10">Class 10th (CBSE Boards)</option>
              <option value="11">Class 11th (Senior Secondary)</option>
              <option value="12">Class 12th (CBSE Board & Competitive)</option>
            </select>
          </Field>

          <Field label="Target Stream / Academic Goal">
            <select
              value={targetStream}
              onChange={(e) => setTargetStream(e.target.value)}
            >
              {classLevel === '9' || classLevel === '10' ? (
                <>
                  <option value="9th Foundation (Maths, Science, English, SS, Hindi)">
                    Class 9th (Maths, Science, English, SS, Hindi)
                  </option>
                  <option value="10th Board Master (Maths, Science, English, SS, Hindi)">
                    Class 10th Board (Maths, Science, English, SS, Hindi)
                  </option>
                </>
              ) : (
                <>
                  <option value={`${classLevel}th Science (Maths, Biology, Physics, Chemistry)`}>
                    Class {classLevel}th Science (Maths, Biology, Physics, Chemistry)
                  </option>
                  <option value={`${classLevel}th Commerce (Accountancy, Business Studies, Economics, English, Entrepreneurship, IP)`}>
                    Class {classLevel}th Commerce (Accountancy, Business Studies, Economics, English, Entrepreneurship, IP)
                  </option>
                </>
              )}
            </select>
          </Field>

          <Field label="Current School in Surat">
            <input
              list="surat-schools-list"
              placeholder="Type or select school name"
              value={currentSchool}
              onChange={(e) => setCurrentSchool(e.target.value)}
            />
            <datalist id="surat-schools-list">
              {POPULAR_SURAT_SCHOOLS.map((sch) => (
                <option key={sch} value={sch} />
              ))}
            </datalist>
          </Field>

          <Field label="Inquiry Lead Source">
            <select value={source} onChange={(e) => setSource(e.target.value)}>
              {LEAD_SOURCES.map((ls) => (
                <option key={ls.id} value={ls.id}>
                  {ls.label}
                </option>
              ))}
            </select>
          </Field>

          {counselors.length > 0 && (
            <Field label="Assigned Counselor">
              <select
                value={counselorId}
                onChange={(e) => setCounselorId(e.target.value)}
              >
                <option value="">Select Counselor / Staff</option>
                {counselors.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.full_name} ({c.role.replace('_', ' ')})
                  </option>
                ))}
              </select>
            </Field>
          )}

          <Field label="Next Follow-up Call / Visit Date">
            <input
              type="date"
              value={nextFollowupDate}
              onChange={(e) => setNextFollowupDate(e.target.value)}
            />
          </Field>
        </div>

        <div style={{ marginTop: '12px' }}>
          <Field label="Counseling Notes / Parent Questions">
            <textarea
              rows={3}
              placeholder="Key notes from walk-in consultation: previous school percentage, subjects needing attention, bus pickup inquiry, etc."
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
            />
          </Field>
        </div>

        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px', marginTop: '18px' }}>
          <Button type="button" variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" variant="primary" disabled={loading}>
            {loading ? 'Recording Lead...' : 'Capture Inquiry Lead'}
          </Button>
        </div>
      </form>
    </Modal>
  )
}
