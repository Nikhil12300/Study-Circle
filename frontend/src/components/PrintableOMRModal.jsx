import { useMemo } from 'react'
import { Modal } from '../ui.jsx'

export function PrintableOMRModal({ sheet, onClose }) {
  const numQuestions = sheet?.num_questions || 50
  const options = ['A', 'B', 'C', 'D']

  // Split questions into 2 or 4 columns for clean A4 printing
  const columns = useMemo(() => {
    const qPerCol = numQuestions <= 20 ? 10 : numQuestions <= 50 ? 25 : 25
    const cols = []
    for (let i = 0; i < numQuestions; i += qPerCol) {
      cols.push(Array.from({ length: Math.min(qPerCol, numQuestions - i) }, (_, idx) => i + idx + 1))
    }
    return cols
  }, [numQuestions])

  const handlePrint = () => {
    window.print()
  }

  return (
    <Modal
      title={
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', width: '100%', paddingRight: '24px' }}>
          <span>Printable CBSE OMR Sheet ({numQuestions} Questions)</span>
          <button
            type="button"
            className="btn btn-primary no-print"
            onClick={handlePrint}
            style={{ padding: '6px 16px', fontSize: '0.86rem' }}
          >
            🖨️ Print OMR Sheets
          </button>
        </div>
      }
      onClose={onClose}
    >
      <div className="printable-omr-container">
        {/* Printable Sheet */}
        <div className="omr-a4-sheet" style={{ background: '#fff', color: '#000', padding: '24px', fontFamily: 'Arial, sans-serif' }}>
          {/* Header */}
          <div style={{ borderBottom: '2.5px solid #000', paddingBottom: '12px', textAlign: 'center' }}>
            <div style={{ fontSize: '1.45rem', fontWeight: 900, letterSpacing: '0.04em', textTransform: 'uppercase' }}>
              Study Circle Coaching Institute • Surat
            </div>
            <div style={{ fontSize: '0.9rem', fontWeight: 700, marginTop: '2px', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
              CBSE Assessment & Competitive Entrance Foundation Desk
            </div>
            <div style={{ fontSize: '0.85rem', marginTop: '4px', fontStyle: 'italic' }}>
              Standard Optical Mark Recognition (OMR) Answer Sheet • {sheet?.subject || 'Objective Test'}
            </div>
          </div>

          {/* Test Meta Info */}
          <div style={{ display: 'grid', gridTemplateColumns: '1.5fr 1fr', gap: '16px', marginTop: '14px', border: '1.5px solid #000', padding: '10px 14px', borderRadius: '4px' }}>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '6px', fontSize: '0.85rem' }}>
              <div><strong>Exam / Test:</strong> {sheet?.title || 'Objective Assessment'}</div>
              <div><strong>Batch:</strong> {sheet?.batch_name || 'Classroom Batch'} (Class {sheet?.class_level || '10'})</div>
              <div><strong>Subject:</strong> {sheet?.subject} • <strong>Date:</strong> ________________________</div>
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '6px', fontSize: '0.85rem' }}>
              <div><strong>Student Name:</strong> ____________________________________</div>
              <div><strong>Roll / Adm No:</strong> ____________________________________</div>
              <div><strong>Marking Scheme:</strong> +{sheet?.correct_marks || 1} / -{sheet?.negative_marks || 0} marks</div>
            </div>
          </div>

          {/* Instructions Box */}
          <div style={{ margin: '12px 0', padding: '8px 12px', border: '1px dashed #333', fontSize: '0.76rem', background: '#f9f9f9', lineHeight: '1.4' }}>
            <strong>IMPORTANT INSTRUCTIONS FOR STUDENTS:</strong><br />
            1. Use <strong>Blue or Black Ball Point Pen</strong> only. Gel pens or pencils are strictly prohibited.<br />
            2. Darken only <strong>one circle</strong> completely for each question. Darkening multiple circles will result in zero marks.<br />
            3. Correct Method: <strong>●</strong> | Wrong Methods: <strong>✕</strong> / <strong>✓</strong> / <strong>◑</strong>. Do not make stray marks on this sheet.
          </div>

          {/* OMR Bubble Grid (Columns) */}
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: `repeat(${columns.length}, 1fr)`,
              gap: '18px',
              marginTop: '14px',
            }}
          >
            {columns.map((colQuestions, cIdx) => (
              <div
                key={cIdx}
                style={{
                  border: '1.5px solid #000',
                  borderRadius: '4px',
                  padding: '8px',
                }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', padding: '4px 6px', borderBottom: '1.5px solid #000', fontWeight: 800, fontSize: '0.78rem', background: '#eaeaea' }}>
                  <span>Q.NO</span>
                  <span>RESPONSE OPTIONS</span>
                </div>

                <div style={{ display: 'flex', flexDirection: 'column', gap: '4px', marginTop: '6px' }}>
                  {colQuestions.map((qNum) => (
                    <div
                      key={qNum}
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        padding: '2px 4px',
                        borderBottom: '1px dotted #ccc',
                        fontSize: '0.78rem',
                      }}
                    >
                      <span style={{ fontWeight: 700, minWidth: '24px' }}>
                        {String(qNum).padStart(2, '0')}
                      </span>
                      <div style={{ display: 'flex', gap: '8px' }}>
                        {options.map((opt) => (
                          <div
                            key={opt}
                            style={{
                              width: '19px',
                              height: '19px',
                              borderRadius: '50%',
                              border: '1.5px solid #000',
                              display: 'flex',
                              alignItems: 'center',
                              justifyContent: 'center',
                              fontSize: '0.68rem',
                              fontWeight: 700,
                            }}
                          >
                            {opt}
                          </div>
                        ))}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </div>

          {/* Signatures Block */}
          <div
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'flex-end',
              marginTop: '36px',
              paddingTop: '20px',
              borderTop: '1px solid #000',
              fontSize: '0.82rem',
            }}
          >
            <div style={{ textAlign: 'center', minWidth: '180px' }}>
              <div style={{ borderBottom: '1px solid #000', width: '160px', margin: '0 auto 4px' }} />
              <strong>Candidate’s Signature</strong>
            </div>

            <div style={{ textAlign: 'center', minWidth: '180px' }}>
              <div style={{ borderBottom: '1px solid #000', width: '160px', margin: '0 auto 4px' }} />
              <strong>Invigilator’s Signature</strong>
            </div>

            <div style={{ textAlign: 'center', minWidth: '180px' }}>
              <div style={{ borderBottom: '1px solid #000', width: '160px', margin: '0 auto 4px' }} />
              <strong>Center Superintendent Stamp</strong>
            </div>
          </div>
        </div>
      </div>
    </Modal>
  )
}
