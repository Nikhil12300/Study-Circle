import { useState, useEffect } from 'react'
import { api } from '../api.js'
import { Button, Field, Icon } from '../ui.jsx'
import { ACADEMIC_OFFERINGS } from '../academicConfig.js'

const MATERIAL_TYPES = [
  { value: 'revision_notes', label: 'NCERT Chapter Revision Notes', icon: 'fileText' },
  { value: 'formula_sheet', label: 'Formula & Reaction Cheat Sheet', icon: 'star' },
  { value: 'pyq_bank', label: '10-Year CBSE PYQ Bank', icon: 'award' },
  { value: 'exemplar_solution', label: 'NCERT Exemplar Solutions', icon: 'checkCircle' },
  { value: 'lecture_video', label: 'Recorded Video Lecture', icon: 'video' },
]

const CLASS_LEVELS = ['9', '10', '11', '12']

export function UploadMaterialModal({ isOpen, onClose, onSuccess, initialData = null }) {
  const isEditing = Boolean(initialData?.id)

  const [title, setTitle] = useState('')
  const [classLevel, setClassLevel] = useState('10')
  const [subject, setSubject] = useState('Science & Mathematics')
  const [customSubject, setCustomSubject] = useState('')
  const [chapterNumber, setChapterNumber] = useState(1)
  const [chapterTitle, setChapterTitle] = useState('')
  const [materialType, setMaterialType] = useState('revision_notes')
  const [fileUrl, setFileUrl] = useState('')
  const [fileType, setFileType] = useState('pdf')
  const [fileSizeMb, setFileSizeMb] = useState('')
  const [videoDuration, setVideoDuration] = useState('')
  const [batchId, setBatchId] = useState('')
  const [description, setDescription] = useState('')
  const [statusVal, setStatusVal] = useState('published')

  const [batches, setBatches] = useState([])
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(null)

  useEffect(() => {
    if (!isOpen) return
    api.get('/batches')
      .then((data) => setBatches(data || []))
      .catch(() => setBatches([]))

    if (initialData) {
      setTitle(initialData.title || '')
      setClassLevel(initialData.class_level || '10')
      if (SUBJECT_PRESETS.includes(initialData.subject)) {
        setSubject(initialData.subject)
        setCustomSubject('')
      } else {
        setSubject('custom')
        setCustomSubject(initialData.subject || '')
      }
      setChapterNumber(initialData.chapter_number || 1)
      setChapterTitle(initialData.chapter_title || '')
      setMaterialType(initialData.material_type || 'revision_notes')
      setFileUrl(initialData.file_url || '')
      setFileType(initialData.file_type || 'pdf')
      setFileSizeMb(initialData.file_size_bytes ? (initialData.file_size_bytes / 1048576).toFixed(1) : '')
      setVideoDuration(initialData.video_duration_minutes || '')
      setBatchId(initialData.batch_id ? String(initialData.batch_id) : '')
      setDescription(initialData.description || '')
      setStatusVal(initialData.status || 'published')
    } else {
      setTitle('')
      setClassLevel('10')
      setSubject('Science & Mathematics')
      setCustomSubject('')
      setChapterNumber(1)
      setChapterTitle('')
      setMaterialType('revision_notes')
      setFileUrl('')
      setFileType('pdf')
      setFileSizeMb('')
      setVideoDuration('')
      setBatchId('')
      setDescription('')
      setStatusVal('published')
    }
    setError(null)
  }, [isOpen, initialData])

  if (!isOpen) return null

  const effectiveSubject = subject === 'custom' ? customSubject.trim() : subject

  const handleSubmit = async (e) => {
    e.preventDefault()
    setError(null)

    if (!title.trim()) {
      setError('Material title is required')
      return
    }
    if (!effectiveSubject) {
      setError('Subject is required')
      return
    }
    if (!chapterTitle.trim()) {
      setError('Chapter title is required')
      return
    }
    if (!fileUrl.trim()) {
      setError('File or Video URL is required')
      return
    }

    setBusy(true)
    try {
      const payload = {
        title: title.trim(),
        class_level: classLevel,
        subject: effectiveSubject,
        chapter_number: Number(chapterNumber) || 1,
        chapter_title: chapterTitle.trim(),
        material_type: materialType,
        file_url: fileUrl.trim(),
        file_type: materialType === 'lecture_video' ? 'video' : fileType,
        file_size_bytes: fileSizeMb ? Math.round(Number(fileSizeMb) * 1048576) : undefined,
        video_duration_minutes: videoDuration ? Number(videoDuration) : undefined,
        batch_id: batchId ? Number(batchId) : null,
        description: description.trim() || undefined,
        status: statusVal,
      }

      if (isEditing) {
        await api.patch(`/study-materials/${initialData.id}`, payload)
      } else {
        await api.post('/study-materials', payload)
      }

      onSuccess()
      onClose()
    } catch (err) {
      setError(err.message || 'Failed to save study material')
    } finally {
      setBusy(false)
    }
  }

  // Filter batches by selected class level
  const filteredBatches = batches.filter((b) => !classLevel || b.class_level === classLevel)

  return (
    <div className="modal-overlay" onClick={onClose} role="dialog" aria-modal="true">
      <div
        className="modal"
        style={{ maxWidth: '680px', width: '92%', maxHeight: '90vh', overflowY: 'auto' }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="modal-header" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <div>
            <h3 style={{ margin: 0, display: 'flex', alignItems: 'center', gap: '8px' }}>
              <Icon name="book" size={20} />
              <span>{isEditing ? 'Edit Study Material' : 'Upload Chapter Study Material & Notes'}</span>
            </h3>
            <p className="muted" style={{ margin: '4px 0 0', fontSize: '0.85rem' }}>
              Publish verified CBSE revision notes, formula cheat sheets, or lecture recordings for students.
            </p>
          </div>
          <button className="topbar-btn" onClick={onClose} type="button" aria-label="Close">
            ✕
          </button>
        </div>

        {error && (
          <div className="banner banner-error" style={{ margin: '12px 16px 0', borderRadius: '6px' }}>
            <Icon name="alert" size={16} />
            <span>{error}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} style={{ padding: '16px' }}>
          {/* Material Type Pills */}
          <div style={{ marginBottom: '16px' }}>
            <label style={{ display: 'block', fontSize: '0.85rem', fontWeight: 600, marginBottom: '6px' }}>
              Resource Type
            </label>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px' }}>
              {MATERIAL_TYPES.map((t) => (
                <button
                  key={t.value}
                  type="button"
                  onClick={() => {
                    setMaterialType(t.value)
                    if (t.value === 'lecture_video') setFileType('video')
                  }}
                  className={`chip ${materialType === t.value ? 'chip-primary' : ''}`}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: '6px',
                    padding: '6px 12px',
                    borderRadius: '20px',
                    cursor: 'pointer',
                    fontSize: '0.82rem',
                    fontWeight: materialType === t.value ? 700 : 500,
                    background: materialType === t.value ? '#0f172a' : '#f1f5f9',
                    color: materialType === t.value ? '#ffffff' : '#334155',
                    border: '1px solid',
                    borderColor: materialType === t.value ? '#0f172a' : '#cbd5e1',
                  }}
                >
                  <Icon name={t.icon} size={14} />
                  <span>{t.label}</span>
                </button>
              ))}
            </div>
          </div>

          {/* Class Level & Subject */}
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 2fr', gap: '12px', marginBottom: '12px' }}>
            <Field label="CBSE Class Level *">
              <select
                value={classLevel}
                onChange={(e) => setClassLevel(e.target.value)}
                required
              >
                {CLASS_LEVELS.map((cl) => (
                  <option key={cl} value={cl}>Class {cl}</option>
                ))}
              </select>
            </Field>

            <Field label="Subject *">
              <select
                value={subject}
                onChange={(e) => setSubject(e.target.value)}
              >
                {classLevel === '9' || classLevel === '10' ? (
                  <optgroup label="Class 9th & 10th Core Subjects">
                    {ACADEMIC_OFFERINGS.secondary.subjects.map((s) => (
                      <option key={s} value={s}>{s}</option>
                    ))}
                  </optgroup>
                ) : (
                  <>
                    <optgroup label="Class 11th & 12th Science">
                      {ACADEMIC_OFFERINGS.science.subjects.map((s) => (
                        <option key={`sci-${s}`} value={s}>{s}</option>
                      ))}
                    </optgroup>
                    <optgroup label="Class 11th & 12th Commerce">
                      {ACADEMIC_OFFERINGS.commerce.subjects.map((s) => (
                        <option key={`comm-${s}`} value={s}>{s}</option>
                      ))}
                    </optgroup>
                  </>
                )}
                <option value="Science & Mathematics">Science & Mathematics (Combined)</option>
                <option value="custom">Other / Custom Subject...</option>
              </select>
            </Field>
          </div>

          {subject === 'custom' && (
            <div style={{ marginBottom: '12px' }}>
              <Field label="Specify Custom Subject *">
                <input
                  type="text"
                  placeholder="e.g. Computer Science, Hindi Core"
                  value={customSubject}
                  onChange={(e) => setCustomSubject(e.target.value)}
                  required
                />
              </Field>
            </div>
          )}

          {/* Chapter Details */}
          <div style={{ display: 'grid', gridTemplateColumns: '100px 1fr', gap: '12px', marginBottom: '12px' }}>
            <Field label="Ch. No. *">
              <input
                type="number"
                min="1"
                max="50"
                value={chapterNumber}
                onChange={(e) => setChapterNumber(e.target.value)}
                required
              />
            </Field>
            <Field label="NCERT Chapter Title *">
              <input
                type="text"
                placeholder="e.g. Chemical Reactions and Equations"
                value={chapterTitle}
                onChange={(e) => setChapterTitle(e.target.value)}
                required
              />
            </Field>
          </div>

          {/* Document / Video Title */}
          <div style={{ marginBottom: '12px' }}>
            <Field label="Document Title *">
              <input
                type="text"
                placeholder="e.g. Complete NCERT Revision Notes with Balanced Chemical Equations & Mind Map"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                required
              />
            </Field>
          </div>

          {/* URL & File / Video Details */}
          <div style={{ marginBottom: '12px' }}>
            <Field label={materialType === 'lecture_video' ? 'Video URL (YouTube / Cloud Link) *' : 'Document PDF / Resource URL *'}>
              <input
                type="url"
                placeholder={
                  materialType === 'lecture_video'
                    ? 'https://www.youtube.com/watch?v=... or https://cdn.studycircle.in/videos/...'
                    : 'https://cdn.studycircle.in/materials/chapter1-notes.pdf or Google Drive PDF link'
                }
                value={fileUrl}
                onChange={(e) => setFileUrl(e.target.value)}
                required
              />
            </Field>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: '12px', marginBottom: '12px' }}>
            {materialType === 'lecture_video' ? (
              <Field label="Duration (Minutes)">
                <input
                  type="number"
                  min="1"
                  placeholder="e.g. 45"
                  value={videoDuration}
                  onChange={(e) => setVideoDuration(e.target.value)}
                />
              </Field>
            ) : (
              <>
                <Field label="File Format">
                  <select value={fileType} onChange={(e) => setFileType(e.target.value)}>
                    <option value="pdf">PDF Document</option>
                    <option value="docx">Word DOCX</option>
                    <option value="link">Web Document / Drive Link</option>
                  </select>
                </Field>
                <Field label="File Size (MB)">
                  <input
                    type="number"
                    step="0.1"
                    min="0"
                    placeholder="e.g. 4.5"
                    value={fileSizeMb}
                    onChange={(e) => setFileSizeMb(e.target.value)}
                  />
                </Field>
              </>
            )}

            <Field label="Target Batch (Optional)">
              <select value={batchId} onChange={(e) => setBatchId(e.target.value)}>
                <option value="">All Batches (Class {classLevel})</option>
                {filteredBatches.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.name} ({b.class_level})
                  </option>
                ))}
              </select>
            </Field>

            <Field label="Publish Status">
              <select value={statusVal} onChange={(e) => setStatusVal(e.target.value)}>
                <option value="published">Published (Visible to Students)</option>
                <option value="draft">Draft (Faculty/Admin Only)</option>
              </select>
            </Field>
          </div>

          {/* Description / Topics Summary */}
          <div style={{ marginBottom: '16px' }}>
            <Field label="Description & Key Concepts Covered">
              <textarea
                rows={3}
                placeholder="High-yield concepts covered, formula summaries, CBSE Board question weightage tips..."
                value={description}
                onChange={(e) => setDescription(e.target.value)}
              />
            </Field>
          </div>

          {/* Footer Buttons */}
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px', borderTop: '1px solid #e2e8f0', paddingTop: '12px' }}>
            <Button type="button" variant="ghost" onClick={onClose} disabled={busy}>
              Cancel
            </Button>
            <Button type="submit" variant="primary" busy={busy}>
              <Icon name="check" size={16} />
              <span>{isEditing ? 'Save Changes' : 'Publish Study Material'}</span>
            </Button>
          </div>
        </form>
      </div>
    </div>
  )
}
