import { useMemo, useState } from 'react'
import { api } from '../api.js'
import { useAuth } from '../auth.jsx'
import {
  Badge,
  Button,
  Empty,
  ErrorNote,
  Icon,
  Loading,
  PageHead,
  StatCard,
  useAsync,
} from '../ui.jsx'
import { UploadMaterialModal } from '../components/UploadMaterialModal.jsx'
import { MaterialPreviewModal } from '../components/MaterialPreviewModal.jsx'

const TYPE_CONFIG = {
  revision_notes: { label: 'Revision Notes', color: '#2563eb', bg: '#eff6ff', icon: 'fileText' },
  formula_sheet: { label: 'Formula Sheet', color: '#d97706', bg: '#fffbeb', icon: 'star' },
  pyq_bank: { label: '10-Yr PYQ Bank', color: '#7c3aed', bg: '#f5f3ff', icon: 'award' },
  exemplar_solution: { label: 'NCERT Exemplar', color: '#059669', bg: '#ecfdf5', icon: 'checkCircle' },
  lecture_video: { label: 'Video Lecture', color: '#dc2626', bg: '#fef2f2', icon: 'video' },
}

const TYPE_TABS = [
  { id: 'all', label: 'All Resources', icon: 'book' },
  { id: 'revision_notes', label: 'Revision Notes', icon: 'fileText' },
  { id: 'formula_sheet', label: 'Formula Sheets', icon: 'star' },
  { id: 'pyq_bank', label: '10-Yr PYQs', icon: 'award' },
  { id: 'exemplar_solution', label: 'NCERT Exemplars', icon: 'checkCircle' },
  { id: 'lecture_video', label: 'Video Lectures', icon: 'video' },
  { id: 'bookmarked', label: 'My Bookmarks', icon: 'bookmark' },
]

export default function StudyMaterials() {
  const { user, isAdmin } = useAuth()
  const canUpload = isAdmin || user?.role === 'faculty'

  // Filters state
  const [selectedClass, setSelectedClass] = useState('')
  const [selectedType, setSelectedType] = useState('all')
  const [selectedSubject, setSelectedSubject] = useState('')
  const [searchQuery, setSearchQuery] = useState('')

  // Modals state
  const [showUploadModal, setShowUploadModal] = useState(false)
  const [editingMaterial, setEditingMaterial] = useState(null)
  const [previewMaterial, setPreviewMaterial] = useState(null)
  const [deleteConfirmId, setDeleteConfirmId] = useState(null)
  const [deleting, setDeleting] = useState(false)

  // Fetch materials & KPIs
  const { data: materials, loading, error, reload } = useAsync(
    () =>
      api.get('/study-materials', {
        class_level: selectedClass || undefined,
        material_type: selectedType !== 'all' && selectedType !== 'bookmarked' ? selectedType : undefined,
        bookmarked_only: selectedType === 'bookmarked' ? true : undefined,
        search: searchQuery.trim() || undefined,
      }),
    [selectedClass, selectedType, searchQuery]
  )

  const { data: kpis, reload: reloadKpis } = useAsync(
    () => api.get('/study-materials/kpis', { class_level: selectedClass || undefined }),
    [selectedClass]
  )

  // Subject options extracted from loaded materials
  const subjects = useMemo(() => {
    if (!materials) return []
    const set = new Set(materials.map((m) => m.subject).filter(Boolean))
    return Array.from(set).sort()
  }, [materials])

  // Filter materials by subject client-side
  const filteredMaterials = useMemo(() => {
    if (!materials) return []
    if (!selectedSubject) return materials
    return materials.filter((m) => m.subject === selectedSubject)
  }, [materials, selectedSubject])

  const handleBookmarkToggle = async (materialId, currentBookmarked) => {
    try {
      const res = await api.post(`/study-materials/${materialId}/bookmark`)
      if (previewMaterial && previewMaterial.id === materialId) {
        setPreviewMaterial((prev) => ({ ...prev, is_bookmarked: res.is_bookmarked }))
      }
      reload()
    } catch {
      // silently handle
    }
  }

  const handleDownload = async (mat) => {
    try {
      await api.post(`/study-materials/${mat.id}/access`, { action: 'download' })
      reload()
      reloadKpis()
    } catch {
      // ignore
    }
    window.open(mat.file_url, '_blank', 'noopener,noreferrer')
  }

  const handleDelete = async (id) => {
    setDeleting(true)
    try {
      await api.del(`/study-materials/${id}`)
      setDeleteConfirmId(null)
      reload()
      reloadKpis()
    } catch (err) {
      alert(err.message || 'Failed to delete study material')
    } finally {
      setDeleting(false)
    }
  }

  return (
    <div className="page">
      <PageHead
        title="Faculty Lecture Notes & NCERT Study Material Vault"
        subtitle="CBSE 9th-12th curriculum notes, formula sheets, chapter PYQs, exemplar solutions & recorded video masterclasses."
      >
        {canUpload && (
          <Button
            variant="primary"
            onClick={() => {
              setEditingMaterial(null)
              setShowUploadModal(true)
            }}
            style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}
          >
            <Icon name="plus" size={16} />
            <span>Upload Material</span>
          </Button>
        )}
      </PageHead>

      {/* KPI Stats Deck */}
      {kpis && (
        <div className="stats-grid" style={{ marginBottom: '20px' }}>
          <StatCard
            label="Total Resources"
            value={kpis.total_materials}
            icon="book"
            hint="Verified curriculum materials"
          />
          <StatCard
            label="Revision Notes"
            value={kpis.revision_notes_count}
            icon="fileText"
            hint="Chapter-wise NCERT theory"
          />
          <StatCard
            label="Formula Sheets"
            value={kpis.formula_sheets_count}
            icon="star"
            hint="Quick formula cheat sheets"
          />
          <StatCard
            label="PYQ Banks"
            value={kpis.pyq_banks_count}
            icon="award"
            hint="10-Year CBSE board questions"
          />
          <StatCard
            label="Video Lectures"
            value={kpis.lecture_videos_count}
            icon="video"
            hint="Recorded faculty classes"
          />
          <StatCard
            label="Downloads & Views"
            value={`${kpis.total_downloads} / ${kpis.total_views}`}
            icon="checkCircle"
            hint="Total student engagement"
          />
        </div>
      )}

      {/* Controls & Filter Bar */}
      <div
        className="panel"
        style={{
          marginBottom: '20px',
          padding: '16px',
          display: 'flex',
          flexDirection: 'column',
          gap: '12px',
          background: '#ffffff',
          borderRadius: '8px',
          border: '1px solid #e2e8f0',
        }}
      >
        {/* Top Filter Row: Search & Class Filters */}
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '12px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flex: 1, minWidth: '240px' }}>
            <div style={{ position: 'relative', width: '100%' }}>
              <input
                type="text"
                placeholder="Search notes, chapters, topics, formulas..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                style={{
                  width: '100%',
                  padding: '8px 12px 8px 36px',
                  borderRadius: '6px',
                  border: '1px solid #cbd5e1',
                  fontSize: '0.88rem',
                }}
              />
              <div style={{ position: 'absolute', left: '10px', top: '50%', transform: 'translateY(-50%)', color: '#94a3b8' }}>
                <Icon name="search" size={16} />
              </div>
            </div>
            {searchQuery && (
              <button
                type="button"
                className="chip"
                onClick={() => setSearchQuery('')}
                style={{ padding: '6px 10px', fontSize: '0.8rem' }}
              >
                Clear
              </button>
            )}
          </div>

          {/* Class Level Selector */}
          <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap' }}>
            <span style={{ fontSize: '0.82rem', fontWeight: 600, color: '#64748b', marginRight: '4px' }}>
              Class:
            </span>
            {['', '9', '10', '11', '12'].map((cl) => (
              <button
                key={cl}
                type="button"
                onClick={() => setSelectedClass(cl)}
                className={`chip ${selectedClass === cl ? 'chip-primary' : ''}`}
                style={{
                  padding: '5px 12px',
                  fontSize: '0.82rem',
                  fontWeight: selectedClass === cl ? 700 : 500,
                  borderRadius: '16px',
                  cursor: 'pointer',
                  background: selectedClass === cl ? '#0f172a' : '#f1f5f9',
                  color: selectedClass === cl ? '#ffffff' : '#334155',
                  borderColor: selectedClass === cl ? '#0f172a' : '#cbd5e1',
                }}
              >
                {cl ? `Class ${cl}` : 'All Classes'}
              </button>
            ))}
          </div>

          {/* Subject Filter Dropdown */}
          {subjects.length > 0 && (
            <div style={{ minWidth: '180px' }}>
              <select
                value={selectedSubject}
                onChange={(e) => setSelectedSubject(e.target.value)}
                style={{
                  width: '100%',
                  padding: '7px 10px',
                  fontSize: '0.82rem',
                  borderRadius: '6px',
                  border: '1px solid #cbd5e1',
                }}
              >
                <option value="">All Subjects ({subjects.length})</option>
                {subjects.map((s) => (
                  <option key={s} value={s}>{s}</option>
                ))}
              </select>
            </div>
          )}
        </div>

        {/* Resource Type Tabs */}
        <div
          style={{
            display: 'flex',
            gap: '8px',
            overflowX: 'auto',
            paddingTop: '8px',
            borderTop: '1px solid #f1f5f9',
          }}
        >
          {TYPE_TABS.map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setSelectedType(tab.id)}
              className="chip"
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '6px',
                padding: '6px 14px',
                borderRadius: '20px',
                fontSize: '0.82rem',
                fontWeight: selectedType === tab.id ? 700 : 500,
                cursor: 'pointer',
                background: selectedType === tab.id ? '#1e293b' : '#ffffff',
                color: selectedType === tab.id ? '#ffffff' : '#475569',
                borderColor: selectedType === tab.id ? '#1e293b' : '#cbd5e1',
                whiteSpace: 'nowrap',
              }}
            >
              <Icon name={tab.icon} size={14} />
              <span>{tab.label}</span>
            </button>
          ))}
        </div>
      </div>

      {/* Main Study Materials Listing */}
      {loading && <Loading label="Loading academic vault repository..." />}
      {error && <ErrorNote message={error.message || 'Failed to load study materials'} />}

      {!loading && !error && filteredMaterials.length === 0 && (
        <Empty
          title="No study materials found"
          message={
            searchQuery || selectedClass || selectedType !== 'all' || selectedSubject
              ? 'Try relaxing your search query or class filters to see more notes.'
              : 'No study materials uploaded for this section yet.'
          }
        >
          {canUpload && (
            <Button
              variant="primary"
              onClick={() => {
                setEditingMaterial(null)
                setShowUploadModal(true)
              }}
            >
              Upload First Material
            </Button>
          )}
        </Empty>
      )}

      {!loading && !error && filteredMaterials.length > 0 && (
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fill, minmax(340px, 1fr))',
            gap: '16px',
          }}
        >
          {filteredMaterials.map((mat) => {
            const meta = TYPE_CONFIG[mat.material_type] || TYPE_CONFIG.revision_notes
            return (
              <div
                key={mat.id}
                className="panel"
                style={{
                  display: 'flex',
                  flexDirection: 'column',
                  justifyContent: 'space-between',
                  borderRadius: '10px',
                  border: '1px solid #e2e8f0',
                  background: '#ffffff',
                  boxShadow: '0 2px 6px rgba(0, 0, 0, 0.04)',
                  padding: '16px',
                  transition: 'transform 0.15s ease, box-shadow 0.15s ease',
                }}
              >
                <div>
                  {/* Card Header: Class & Type Badges */}
                  <div
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      marginBottom: '10px',
                      flexWrap: 'wrap',
                      gap: '6px',
                    }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                      <span
                        style={{
                          background: '#0f172a',
                          color: '#ffffff',
                          fontSize: '0.72rem',
                          fontWeight: 800,
                          padding: '2px 7px',
                          borderRadius: '4px',
                        }}
                      >
                        Class {mat.class_level}
                      </span>
                      <span
                        style={{
                          background: meta.bg,
                          color: meta.color,
                          fontSize: '0.74rem',
                          fontWeight: 700,
                          padding: '2px 8px',
                          borderRadius: '12px',
                          border: `1px solid ${meta.color}33`,
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: '4px',
                        }}
                      >
                        <Icon name={meta.icon} size={12} />
                        <span>{meta.label}</span>
                      </span>
                    </div>

                    <button
                      type="button"
                      onClick={() => handleBookmarkToggle(mat.id, mat.is_bookmarked)}
                      title={mat.is_bookmarked ? 'Remove bookmark' : 'Bookmark for quick study'}
                      style={{
                        background: 'none',
                        border: 'none',
                        cursor: 'pointer',
                        padding: '4px',
                        color: mat.is_bookmarked ? '#f59e0b' : '#94a3b8',
                      }}
                    >
                      <Icon name="bookmark" size={16} />
                    </button>
                  </div>

                  {/* Chapter Breadcrumb & Subject */}
                  <div
                    style={{
                      fontSize: '0.78rem',
                      color: '#64748b',
                      fontWeight: 600,
                      marginBottom: '6px',
                      display: 'flex',
                      alignItems: 'center',
                      gap: '6px',
                      flexWrap: 'wrap',
                    }}
                  >
                    <span>{mat.subject}</span>
                    <span>•</span>
                    <span style={{ color: '#0f172a', fontWeight: 700 }}>
                      Ch {mat.chapter_number}: {mat.chapter_title}
                    </span>
                  </div>

                  {/* Material Title */}
                  <h3
                    style={{
                      margin: '0 0 8px',
                      fontSize: '1rem',
                      fontWeight: 700,
                      color: '#0f172a',
                      lineHeight: 1.35,
                    }}
                  >
                    {mat.title}
                  </h3>

                  {/* Description snippet */}
                  {mat.description && (
                    <p
                      style={{
                        margin: '0 0 12px',
                        fontSize: '0.82rem',
                        color: '#475569',
                        lineHeight: 1.45,
                        display: '-webkit-box',
                        WebkitLineClamp: 2,
                        WebkitBoxOrient: 'vertical',
                        overflow: 'hidden',
                      }}
                    >
                      {mat.description}
                    </p>
                  )}

                  {/* Meta stats info row */}
                  <div
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: '12px',
                      fontSize: '0.76rem',
                      color: '#64748b',
                      borderTop: '1px solid #f1f5f9',
                      paddingTop: '8px',
                      marginBottom: '14px',
                      flexWrap: 'wrap',
                    }}
                  >
                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                      <Icon name="eye" size={13} />
                      <span>{mat.views_count} views</span>
                    </span>
                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                      <Icon name="download" size={13} />
                      <span>{mat.downloads_count} downloads</span>
                    </span>
                    {mat.video_duration_minutes && (
                      <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                        <Icon name="clock" size={13} />
                        <span>{mat.video_duration_minutes} min</span>
                      </span>
                    )}
                    {mat.file_size_bytes && (
                      <span>
                        {(mat.file_size_bytes / 1048576).toFixed(1)} MB
                      </span>
                    )}
                  </div>
                </div>

                {/* Card Actions Bottom */}
                <div
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    gap: '8px',
                    borderTop: '1px solid #f1f5f9',
                    paddingTop: '10px',
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                    <button
                      type="button"
                      className="chip"
                      onClick={() => setPreviewMaterial(mat)}
                      style={{
                        padding: '6px 12px',
                        fontSize: '0.8rem',
                        fontWeight: 600,
                        color: '#0f172a',
                        background: '#f8fafc',
                        borderColor: '#cbd5e1',
                        cursor: 'pointer',
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: '6px',
                      }}
                    >
                      <Icon name={mat.material_type === 'lecture_video' ? 'video' : 'eye'} size={14} />
                      <span>Preview</span>
                    </button>

                    <button
                      type="button"
                      className="chip chip-primary"
                      onClick={() => handleDownload(mat)}
                      style={{
                        padding: '6px 12px',
                        fontSize: '0.8rem',
                        fontWeight: 700,
                        color: '#ffffff',
                        background: '#0f172a',
                        borderColor: '#0f172a',
                        cursor: 'pointer',
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: '6px',
                      }}
                    >
                      <Icon name={mat.material_type === 'lecture_video' ? 'video' : 'download'} size={14} />
                      <span>{mat.material_type === 'lecture_video' ? 'Watch' : 'Download'}</span>
                    </button>
                  </div>

                  {canUpload && (
                    <div style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
                      <button
                        type="button"
                        className="chip"
                        onClick={() => {
                          setEditingMaterial(mat)
                          setShowUploadModal(true)
                        }}
                        title="Edit material"
                        style={{ padding: '6px 8px', fontSize: '0.78rem' }}
                      >
                        Edit
                      </button>
                      <button
                        type="button"
                        className="chip"
                        onClick={() => setDeleteConfirmId(mat.id)}
                        title="Delete material"
                        style={{ padding: '6px 8px', fontSize: '0.78rem', color: '#ef4444' }}
                      >
                        ✕
                      </button>
                    </div>
                  )}
                </div>
              </div>
            )
          })}
        </div>
      )}

      {/* Delete Confirmation Dialog */}
      {deleteConfirmId && (
        <div className="modal-overlay" onClick={() => setDeleteConfirmId(null)} role="dialog">
          <div className="modal" style={{ maxWidth: '400px', padding: '20px' }} onClick={(e) => e.stopPropagation()}>
            <h3 style={{ margin: '0 0 8px', color: '#b91c1c' }}>Delete Study Material?</h3>
            <p className="muted" style={{ margin: '0 0 16px', fontSize: '0.88rem' }}>
              Are you sure you want to remove this resource from the vault? Registered students will no longer be able to download or view it.
            </p>
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px' }}>
              <Button variant="ghost" onClick={() => setDeleteConfirmId(null)} disabled={deleting}>
                Cancel
              </Button>
              <Button variant="danger" onClick={() => handleDelete(deleteConfirmId)} busy={deleting}>
                Delete Resource
              </Button>
            </div>
          </div>
        </div>
      )}

      {/* Modals */}
      <UploadMaterialModal
        isOpen={showUploadModal}
        onClose={() => {
          setShowUploadModal(false)
          setEditingMaterial(null)
        }}
        onSuccess={() => {
          reload()
          reloadKpis()
        }}
        initialData={editingMaterial}
      />

      <MaterialPreviewModal
        material={previewMaterial}
        isOpen={Boolean(previewMaterial)}
        onClose={() => setPreviewMaterial(null)}
        onBookmarkToggle={(id, isBookmarked) => {
          handleBookmarkToggle(id, isBookmarked)
        }}
        onMaterialUpdated={(updated) => {
          setPreviewMaterial(updated)
          reload()
          reloadKpis()
        }}
      />
    </div>
  )
}
