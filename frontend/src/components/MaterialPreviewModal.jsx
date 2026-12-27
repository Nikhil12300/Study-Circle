import { useState } from 'react'
import { api } from '../api.js'
import { Button, Icon } from '../ui.jsx'

function getYoutubeEmbedUrl(url) {
  if (!url) return null
  try {
    if (url.includes('youtube.com/watch')) {
      const v = new URL(url).searchParams.get('v')
      return v ? `https://www.youtube.com/embed/${v}` : null
    }
    if (url.includes('youtu.be/')) {
      const parts = url.split('youtu.be/')[1]
      const v = parts ? parts.split(/[?#]/)[0] : null
      return v ? `https://www.youtube.com/embed/${v}` : null
    }
    if (url.includes('youtube.com/embed/')) {
      return url
    }
  } catch {
    return null
  }
  return null
}

const TYPE_CONFIG = {
  revision_notes: { label: 'Revision Notes', color: '#2563eb', bg: '#eff6ff', icon: 'fileText' },
  formula_sheet: { label: 'Formula & Reaction Sheet', color: '#d97706', bg: '#fffbeb', icon: 'star' },
  pyq_bank: { label: 'CBSE 10-Yr PYQs', color: '#7c3aed', bg: '#f5f3ff', icon: 'award' },
  exemplar_solution: { label: 'NCERT Exemplar', color: '#059669', bg: '#ecfdf5', icon: 'checkCircle' },
  lecture_video: { label: 'Video Lecture', color: '#dc2626', bg: '#fef2f2', icon: 'video' },
}

export function MaterialPreviewModal({
  material,
  isOpen,
  onClose,
  onBookmarkToggle,
  onMaterialUpdated,
}) {
  const [downloading, setDownloading] = useState(false)
  const [copied, setCopied] = useState(false)

  if (!isOpen || !material) return null

  const typeMeta = TYPE_CONFIG[material.material_type] || TYPE_CONFIG.revision_notes
  const ytEmbed = material.material_type === 'lecture_video' ? getYoutubeEmbedUrl(material.file_url) : null

  const handleDownload = async () => {
    setDownloading(true)
    try {
      // Log download to backend
      const res = await api.post(`/study-materials/${material.id}/access`, { action: 'download' })
      if (onMaterialUpdated && res) {
        onMaterialUpdated(res)
      }
      // Open file URL in new window / trigger download
      window.open(material.file_url, '_blank', 'noopener,noreferrer')
    } catch {
      window.open(material.file_url, '_blank', 'noopener,noreferrer')
    } finally {
      setDownloading(false)
    }
  }

  const handleBookmark = async () => {
    try {
      const res = await api.post(`/study-materials/${material.id}/bookmark`)
      if (onBookmarkToggle) {
        onBookmarkToggle(material.id, res.is_bookmarked)
      }
    } catch {
      // silently handle
    }
  }

  const handleCopyLink = () => {
    navigator.clipboard?.writeText(material.file_url)
    setCopied(true)
    setTimeout(() => setCopied(false), 2000)
  }

  return (
    <div className="modal-overlay" onClick={onClose} role="dialog" aria-modal="true">
      <div
        className="modal"
        style={{
          maxWidth: '850px',
          width: '95%',
          maxHeight: '92vh',
          display: 'flex',
          flexDirection: 'column',
          padding: 0,
          overflow: 'hidden',
          borderRadius: '12px',
          background: '#ffffff',
          boxShadow: '0 20px 25px -5px rgba(0, 0, 0, 0.1), 0 10px 10px -5px rgba(0, 0, 0, 0.04)',
        }}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Top Header */}
        <div
          style={{
            padding: '16px 20px',
            borderBottom: '1px solid #e2e8f0',
            background: '#f8fafc',
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'flex-start',
            gap: '12px',
          }}
        >
          <div style={{ flex: 1 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap', marginBottom: '6px' }}>
              <span
                style={{
                  background: '#0f172a',
                  color: '#ffffff',
                  fontSize: '0.72rem',
                  fontWeight: 800,
                  padding: '3px 8px',
                  borderRadius: '4px',
                  letterSpacing: '0.04em',
                }}
              >
                CLASS {material.class_level}
              </span>
              <span
                style={{
                  background: typeMeta.bg,
                  color: typeMeta.color,
                  fontSize: '0.75rem',
                  fontWeight: 700,
                  padding: '3px 9px',
                  borderRadius: '12px',
                  border: `1px solid ${typeMeta.color}33`,
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '4px',
                }}
              >
                <Icon name={typeMeta.icon} size={12} />
                <span>{typeMeta.label}</span>
              </span>
              <span style={{ fontSize: '0.8rem', color: '#64748b', fontWeight: 600 }}>
                {material.subject}
              </span>
              {material.batch_name && (
                <span style={{ fontSize: '0.75rem', color: '#475569', background: '#e2e8f0', padding: '2px 8px', borderRadius: '4px' }}>
                  {material.batch_name}
                </span>
              )}
            </div>
            <h2 style={{ margin: '0 0 4px', fontSize: '1.2rem', fontWeight: 800, color: '#0f172a', lineHeight: 1.3 }}>
              {material.title}
            </h2>
            <div style={{ fontSize: '0.82rem', color: '#64748b', display: 'flex', alignItems: 'center', gap: '12px', flexWrap: 'wrap' }}>
              <span>
                <strong>Chapter {material.chapter_number}:</strong> {material.chapter_title}
              </span>
              <span>•</span>
              <span>Faculty: <strong>{material.author_name}</strong></span>
              <span>•</span>
              <span>{material.views_count} Views</span>
              <span>•</span>
              <span>{material.downloads_count} Downloads</span>
            </div>
          </div>

          <button
            className="topbar-btn"
            onClick={onClose}
            aria-label="Close Preview"
            style={{ padding: '6px', cursor: 'pointer' }}
          >
            ✕
          </button>
        </div>

        {/* Action Toolbar */}
        <div
          style={{
            padding: '10px 20px',
            background: '#ffffff',
            borderBottom: '1px solid #e2e8f0',
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            flexWrap: 'wrap',
            gap: '10px',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <button
              type="button"
              onClick={handleBookmark}
              className="chip"
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '6px',
                padding: '6px 12px',
                borderRadius: '6px',
                fontSize: '0.82rem',
                fontWeight: 600,
                cursor: 'pointer',
                background: material.is_bookmarked ? '#fef3c7' : '#f8fafc',
                color: material.is_bookmarked ? '#b45309' : '#475569',
                borderColor: material.is_bookmarked ? '#f59e0b' : '#cbd5e1',
              }}
            >
              <Icon name="bookmark" size={14} />
              <span>{material.is_bookmarked ? 'Bookmarked' : 'Bookmark'}</span>
            </button>

            <button
              type="button"
              onClick={handleCopyLink}
              className="chip"
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '6px',
                padding: '6px 12px',
                borderRadius: '6px',
                fontSize: '0.82rem',
                fontWeight: 600,
                cursor: 'pointer',
                background: '#f8fafc',
                color: '#475569',
                borderColor: '#cbd5e1',
              }}
            >
              <Icon name="copy" size={14} />
              <span>{copied ? 'Copied Link!' : 'Copy Resource Link'}</span>
            </button>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <Button
              type="button"
              variant="primary"
              onClick={handleDownload}
              busy={downloading}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '6px',
                fontSize: '0.85rem',
                padding: '7px 16px',
              }}
            >
              <Icon name={material.material_type === 'lecture_video' ? 'video' : 'download'} size={15} />
              <span>
                {material.material_type === 'lecture_video' ? 'Watch Full Video' : 'Download PDF Notes'}
              </span>
            </Button>
          </div>
        </div>

        {/* Content Body / Interactive Viewer */}
        <div style={{ flex: 1, overflowY: 'auto', padding: '20px', background: '#f8fafc' }}>
          {material.material_type === 'lecture_video' && ytEmbed ? (
            <div
              style={{
                position: 'relative',
                paddingBottom: '56.25%',
                height: 0,
                overflow: 'hidden',
                borderRadius: '8px',
                boxShadow: '0 4px 12px rgba(0, 0, 0, 0.1)',
                background: '#000000',
                marginBottom: '16px',
              }}
            >
              <iframe
                src={ytEmbed}
                title={material.title}
                allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                allowFullScreen
                style={{
                  position: 'absolute',
                  top: 0,
                  left: 0,
                  width: '100%',
                  height: '100%',
                  border: 0,
                }}
              />
            </div>
          ) : material.material_type === 'lecture_video' ? (
            <div
              style={{
                background: '#0f172a',
                color: '#ffffff',
                padding: '40px 20px',
                borderRadius: '8px',
                textAlign: 'center',
                marginBottom: '16px',
              }}
            >
              <div style={{ fontSize: '2.5rem', marginBottom: '8px' }}>🎥</div>
              <h3 style={{ margin: '0 0 8px', color: '#f8fafc' }}>Recorded Faculty Masterclass</h3>
              <p style={{ margin: '0 0 16px', color: '#94a3b8', fontSize: '0.9rem' }}>
                Duration: {material.video_duration_minutes || 45} Minutes • High-Definition CBSE Lecture
              </p>
              <a
                href={material.file_url}
                target="_blank"
                rel="noreferrer"
                className="btn btn-primary"
                style={{ display: 'inline-flex', alignItems: 'center', gap: '8px' }}
                onClick={handleDownload}
              >
                <Icon name="video" size={16} />
                <span>Launch Video Lecture in New Window</span>
              </a>
            </div>
          ) : (
            /* Document Reader / PDF Preview Deck */
            <div
              style={{
                background: '#ffffff',
                border: '1px solid #cbd5e1',
                borderRadius: '8px',
                padding: '24px',
                boxShadow: '0 2px 8px rgba(0, 0, 0, 0.05)',
                marginBottom: '16px',
              }}
            >
              <div
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  borderBottom: '1px solid #f1f5f9',
                  paddingBottom: '16px',
                  marginBottom: '16px',
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                  <div
                    style={{
                      width: '42px',
                      height: '42px',
                      borderRadius: '8px',
                      background: typeMeta.bg,
                      color: typeMeta.color,
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                    }}
                  >
                    <Icon name={typeMeta.icon} size={22} />
                  </div>
                  <div>
                    <h4 style={{ margin: 0, fontSize: '1rem', fontWeight: 700, color: '#0f172a' }}>
                      Study Circle Academic Material Reader
                    </h4>
                    <p style={{ margin: 0, fontSize: '0.78rem', color: '#64748b' }}>
                      Format: {material.file_type?.toUpperCase() || 'PDF'}
                      {material.file_size_bytes
                        ? ` • ${(material.file_size_bytes / 1048576).toFixed(1)} MB`
                        : ''}
                      {' • Verified CBSE Curriculum'}
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={handleDownload}
                  className="chip"
                  style={{
                    padding: '6px 12px',
                    fontSize: '0.8rem',
                    fontWeight: 700,
                    color: '#0f172a',
                    background: '#f8fafc',
                    borderColor: '#cbd5e1',
                    cursor: 'pointer',
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '6px',
                  }}
                >
                  <Icon name="download" size={14} />
                  <span>Open Direct Link</span>
                </button>
              </div>

              {/* Document Overview Box */}
              <div
                style={{
                  background: '#f8fafc',
                  borderLeft: `4px solid ${typeMeta.color}`,
                  padding: '14px 18px',
                  borderRadius: '0 6px 6px 0',
                  marginBottom: '16px',
                }}
              >
                <h5 style={{ margin: '0 0 6px', fontSize: '0.88rem', fontWeight: 700, color: '#1e293b' }}>
                  Chapter Concept Synopsis:
                </h5>
                <p style={{ margin: 0, fontSize: '0.85rem', color: '#475569', lineHeight: 1.5 }}>
                  {material.description ||
                    'Comprehensive study material prepared by Study Circle faculty covering core NCERT textbook concepts, formulas, and board exam weightage.'}
                </p>
              </div>

              {/* Academic Highlights Checklist */}
              <div
                style={{
                  display: 'grid',
                  gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))',
                  gap: '12px',
                  marginTop: '12px',
                }}
              >
                <div style={{ background: '#f8fafc', padding: '12px', borderRadius: '6px', border: '1px solid #e2e8f0' }}>
                  <div style={{ fontSize: '0.75rem', fontWeight: 700, color: '#64748b', textTransform: 'uppercase' }}>
                    Syllabus Alignment
                  </div>
                  <div style={{ fontSize: '0.88rem', fontWeight: 700, color: '#0f172a', marginTop: '4px' }}>
                    100% CBSE 2026-27 Pattern
                  </div>
                </div>
                <div style={{ background: '#f8fafc', padding: '12px', borderRadius: '6px', border: '1px solid #e2e8f0' }}>
                  <div style={{ fontSize: '0.75rem', fontWeight: 700, color: '#64748b', textTransform: 'uppercase' }}>
                    Resource Category
                  </div>
                  <div style={{ fontSize: '0.88rem', fontWeight: 700, color: '#0f172a', marginTop: '4px' }}>
                    {typeMeta.label}
                  </div>
                </div>
                <div style={{ background: '#f8fafc', padding: '12px', borderRadius: '6px', border: '1px solid #e2e8f0' }}>
                  <div style={{ fontSize: '0.75rem', fontWeight: 700, color: '#64748b', textTransform: 'uppercase' }}>
                    Center Branch
                  </div>
                  <div style={{ fontSize: '0.88rem', fontWeight: 700, color: '#0f172a', marginTop: '4px' }}>
                    {material.branch_name || 'Study Circle Surat'}
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* Institute Watermark Banner */}
          <div
            style={{
              padding: '12px',
              textAlign: 'center',
              border: '1px dashed #cbd5e1',
              borderRadius: '8px',
              color: '#64748b',
              fontSize: '0.8rem',
            }}
          >
            Study Circle Surat • Authorized Academic Material Vault • For Registered Students Only
          </div>
        </div>
      </div>
    </div>
  )
}
