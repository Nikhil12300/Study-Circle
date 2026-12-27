import React from 'react'
import { Modal, Button, Icon, fmtDate } from '../ui.jsx'

export function CBSEHallTicketPrintModal({
  admitCard,
  admitCards = [], // If batch printing
  onClose,
}) {
  const cardsToPrint = admitCards.length > 0 ? admitCards : admitCard ? [admitCard] : []

  const handlePrint = () => {
    window.print()
  }

  return (
    <Modal
      title={
        cardsToPrint.length > 1
          ? `Batch Print CBSE Hall Tickets (${cardsToPrint.length} Students)`
          : `CBSE Admit Card • ${cardsToPrint[0]?.student_name || 'Candidate'}`
      }
      onClose={onClose}
    >
      <style>{`
        @media print {
          body * {
            visibility: hidden !important;
          }
          .cbse-admit-card-print-area, .cbse-admit-card-print-area * {
            visibility: visible !important;
          }
          .cbse-admit-card-print-area {
            position: absolute !important;
            left: 0 !important;
            top: 0 !important;
            width: 100% !important;
            margin: 0 !important;
            padding: 0 !important;
            background: white !important;
          }
          .cbse-hall-ticket-page {
            page-break-after: always !important;
            break-after: page !important;
            margin-bottom: 0 !important;
            box-shadow: none !important;
            border: 2px solid #0f172a !important;
          }
          .no-print {
            display: none !important;
          }
        }
      `}</style>

      {/* Action Header Bar */}
      <div
        className="no-print"
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          flexWrap: 'wrap',
          gap: '12px',
          padding: '12px 16px',
          background: 'var(--panel-subtle, #f8fafc)',
          borderRadius: '8px',
          marginBottom: '18px',
          border: '1px solid var(--border-color, #e2e8f0)',
        }}
      >
        <div>
          <div style={{ fontWeight: 700, fontSize: '0.95rem' }}>
            Official CBSE Hall Ticket / Admit Card
          </div>
          <div className="muted" style={{ fontSize: '0.8rem' }}>
            Standard Surat CBSE Examination Format with Seating & Gate QR Code.
          </div>
        </div>

        <div style={{ display: 'flex', gap: '8px' }}>
          <Button variant="primary" onClick={handlePrint}>
            <Icon name="printer" size={16} />
            <span>Print {cardsToPrint.length > 1 ? `All (${cardsToPrint.length})` : 'Admit Card'}</span>
          </Button>
          <Button variant="secondary" onClick={onClose}>
            Close
          </Button>
        </div>
      </div>

      {/* Printable Area */}
      <div className="cbse-admit-card-print-area" style={{ display: 'flex', flexDirection: 'column', gap: '24px' }}>
        {cardsToPrint.map((card, idx) => (
          <div
            key={card.id || idx}
            className="cbse-hall-ticket-page"
            style={{
              background: '#ffffff',
              color: '#0f172a',
              border: '2px solid #0f172a',
              padding: '22px 24px',
              borderRadius: '8px',
              fontFamily: '"Bricolage Grotesque", -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif',
              position: 'relative',
              boxShadow: '0 4px 12px rgba(0,0,0,0.06)',
            }}
          >
            {/* Outer Decorative Sub-border */}
            <div
              style={{
                border: '1px solid #94a3b8',
                padding: '14px 16px',
                borderRadius: '4px',
              }}
            >
              {/* Header */}
              <div
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  borderBottom: '2px solid #0f172a',
                  paddingBottom: '12px',
                  marginBottom: '14px',
                }}
              >
                <div style={{ flex: 1 }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                    <span
                      style={{
                        fontSize: '1.45rem',
                        fontWeight: 900,
                        letterSpacing: '-0.02em',
                        color: '#0f172a',
                      }}
                    >
                      STUDY CIRCLE
                    </span>
                    <span
                      style={{
                        background: '#0f172a',
                        color: '#ffffff',
                        fontSize: '0.72rem',
                        fontWeight: 700,
                        padding: '2px 8px',
                        borderRadius: '4px',
                        letterSpacing: '0.04em',
                        textTransform: 'uppercase',
                      }}
                    >
                      CBSE ACADEMIC INSTITUTE
                    </span>
                  </div>
                  <div style={{ fontSize: '0.92rem', fontWeight: 700, color: '#334155', marginTop: '2px' }}>
                    PRE-BOARD & MAJOR EXAMINATION ADMIT CARD (HALL TICKET)
                  </div>
                  <div style={{ fontSize: '0.76rem', color: '#64748b' }}>
                    Academic Session 2026-2027 • Affiliation & Center Code: <strong>{card.center_code || 'SC-SUR-01'}</strong>
                  </div>
                </div>

                <div style={{ textAlign: 'right', minWidth: '160px' }}>
                  <div
                    style={{
                      background: '#eff6ff',
                      border: '1px solid #bfdbfe',
                      padding: '4px 10px',
                      borderRadius: '6px',
                      display: 'inline-block',
                      textAlign: 'center',
                    }}
                  >
                    <div style={{ fontSize: '0.68rem', fontWeight: 700, color: '#1d4ed8', textTransform: 'uppercase', letterSpacing: '0.04em' }}>
                      Candidate Roll No.
                    </div>
                    <div style={{ fontSize: '1.05rem', fontWeight: 800, color: '#0f172a', letterSpacing: '0.05em' }}>
                      {card.roll_number}
                    </div>
                  </div>
                </div>
              </div>

              {/* Candidate Info Grid + Photo Box */}
              <div
                style={{
                  display: 'grid',
                  gridTemplateColumns: '1fr 140px',
                  gap: '16px',
                  marginBottom: '14px',
                  background: '#f8fafc',
                  border: '1px solid #e2e8f0',
                  borderRadius: '6px',
                  padding: '12px 14px',
                }}
              >
                {/* Details Column */}
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', gap: '10px 16px', fontSize: '0.84rem' }}>
                  <div>
                    <span style={{ fontSize: '0.72rem', textTransform: 'uppercase', color: '#64748b', fontWeight: 650, display: 'block' }}>
                      Candidate Full Name
                    </span>
                    <strong style={{ fontSize: '0.96rem', color: '#0f172a', textTransform: 'uppercase' }}>
                      {card.student_name}
                    </strong>
                  </div>

                  <div>
                    <span style={{ fontSize: '0.72rem', textTransform: 'uppercase', color: '#64748b', fontWeight: 650, display: 'block' }}>
                      Admission No. / Student ID
                    </span>
                    <strong style={{ fontSize: '0.92rem' }}>{card.admission_no}</strong>
                  </div>

                  <div>
                    <span style={{ fontSize: '0.72rem', textTransform: 'uppercase', color: '#64748b', fontWeight: 650, display: 'block' }}>
                      Class & Batch
                    </span>
                    <strong style={{ fontSize: '0.92rem' }}>
                      Class {card.class_level}th • {card.batch_name}
                    </strong>
                  </div>

                  <div>
                    <span style={{ fontSize: '0.72rem', textTransform: 'uppercase', color: '#64748b', fontWeight: 650, display: 'block' }}>
                      Father / Guardian Name
                    </span>
                    <strong style={{ fontSize: '0.92rem' }}>{card.guardian_name || 'Parent'}</strong>
                  </div>

                  <div style={{ gridColumn: 'span 2' }}>
                    <span style={{ fontSize: '0.72rem', textTransform: 'uppercase', color: '#64748b', fontWeight: 650, display: 'block' }}>
                      Examination Center & Venue
                    </span>
                    <span style={{ fontSize: '0.84rem', fontWeight: 600 }}>
                      {card.center_name || 'Study Circle Academic Campus, Ghod Dod Road, Surat'}
                    </span>
                  </div>
                </div>

                {/* Photo & Signature Frame */}
                <div
                  style={{
                    display: 'flex',
                    flexDirection: 'column',
                    alignItems: 'center',
                    justifyContent: 'center',
                    border: '1px dashed #94a3b8',
                    borderRadius: '4px',
                    padding: '8px',
                    background: '#ffffff',
                    textAlign: 'center',
                  }}
                >
                  <div
                    style={{
                      width: '80px',
                      height: '90px',
                      background: '#f1f5f9',
                      border: '1px solid #cbd5e1',
                      borderRadius: '4px',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      fontSize: '0.7rem',
                      color: '#64748b',
                      fontWeight: 600,
                      marginBottom: '6px',
                    }}
                  >
                    <span>PHOTO</span>
                  </div>
                  <span style={{ fontSize: '0.62rem', color: '#64748b', textTransform: 'uppercase', lineHeight: 1.1 }}>
                    Candidate Signature
                  </span>
                </div>
              </div>

              {/* Seating Allocation Banner */}
              <div
                style={{
                  display: 'grid',
                  gridTemplateColumns: 'repeat(4, 1fr)',
                  gap: '8px',
                  background: '#0f172a',
                  color: '#ffffff',
                  padding: '10px 14px',
                  borderRadius: '6px',
                  marginBottom: '14px',
                  textAlign: 'center',
                }}
              >
                <div>
                  <div style={{ fontSize: '0.68rem', color: '#94a3b8', textTransform: 'uppercase', letterSpacing: '0.04em' }}>
                    Assigned Hall / Room
                  </div>
                  <div style={{ fontSize: '0.95rem', fontWeight: 750, marginTop: '2px', color: '#f8fafc' }}>
                    {card.room_no}
                  </div>
                </div>

                <div>
                  <div style={{ fontSize: '0.68rem', color: '#94a3b8', textTransform: 'uppercase', letterSpacing: '0.04em' }}>
                    Allocated Desk
                  </div>
                  <div style={{ fontSize: '1.05rem', fontWeight: 800, marginTop: '2px', color: '#f59e0b' }}>
                    {card.desk_no}
                  </div>
                </div>

                <div>
                  <div style={{ fontSize: '0.68rem', color: '#94a3b8', textTransform: 'uppercase', letterSpacing: '0.04em' }}>
                    Reporting Time
                  </div>
                  <div style={{ fontSize: '0.95rem', fontWeight: 750, marginTop: '2px', color: '#38bdf8' }}>
                    {card.reporting_time || '09:00 AM'}
                  </div>
                </div>

                <div>
                  <div style={{ fontSize: '0.68rem', color: '#94a3b8', textTransform: 'uppercase', letterSpacing: '0.04em' }}>
                    Examination Time
                  </div>
                  <div style={{ fontSize: '0.92rem', fontWeight: 750, marginTop: '2px', color: '#4ade80' }}>
                    {card.exam_start_time || '09:30 AM'} – {card.exam_end_time || '12:30 PM'}
                  </div>
                </div>
              </div>

              {/* Exam Schedule Table */}
              <div style={{ marginBottom: '14px' }}>
                <span style={{ fontSize: '0.74rem', fontWeight: 700, color: '#334155', textTransform: 'uppercase', letterSpacing: '0.04em' }}>
                  Examination Paper Schedule
                </span>
                <table
                  style={{
                    width: '100%',
                    borderCollapse: 'collapse',
                    marginTop: '4px',
                    fontSize: '0.82rem',
                    border: '1px solid #cbd5e1',
                  }}
                >
                  <thead>
                    <tr style={{ background: '#f1f5f9', borderBottom: '1px solid #cbd5e1', textAlign: 'left' }}>
                      <th style={{ padding: '6px 10px' }}>Date</th>
                      <th style={{ padding: '6px 10px' }}>Subject</th>
                      <th style={{ padding: '6px 10px' }}>Exam Title</th>
                      <th style={{ padding: '6px 10px', textAlign: 'center' }}>Max Marks</th>
                      <th style={{ padding: '6px 10px', textAlign: 'center' }}>Pass Marks</th>
                      <th style={{ padding: '6px 10px', textAlign: 'center' }}>Invigilator Sign</th>
                    </tr>
                  </thead>
                  <tbody>
                    <tr style={{ borderBottom: '1px solid #e2e8f0' }}>
                      <td style={{ padding: '8px 10px', fontWeight: 650 }}>{fmtDate(card.exam_date)}</td>
                      <td style={{ padding: '8px 10px', fontWeight: 700 }}>{card.subject}</td>
                      <td style={{ padding: '8px 10px' }}>{card.exam_title}</td>
                      <td style={{ padding: '8px 10px', textAlign: 'center', fontWeight: 650 }}>{card.total_marks}</td>
                      <td style={{ padding: '8px 10px', textAlign: 'center' }}>{card.passing_marks}</td>
                      <td style={{ padding: '8px 10px', textAlign: 'center', color: '#94a3b8' }}>____________</td>
                    </tr>
                  </tbody>
                </table>
              </div>

              {/* Compliance Stamps & Verification QR Barcode */}
              <div
                style={{
                  display: 'grid',
                  gridTemplateColumns: 'repeat(3, 1fr)',
                  gap: '12px',
                  marginBottom: '14px',
                }}
              >
                {/* Attendance Stamp */}
                <div
                  style={{
                    border: '1px solid #cbd5e1',
                    borderRadius: '4px',
                    padding: '8px 10px',
                    background: card.attendance_status === 'eligible' ? '#f0fdf4' : '#fffbeb',
                    fontSize: '0.78rem',
                  }}
                >
                  <div style={{ fontSize: '0.68rem', fontWeight: 700, color: '#64748b', textTransform: 'uppercase' }}>
                    CBSE 75% Attendance Check
                  </div>
                  <div
                    style={{
                      fontWeight: 800,
                      marginTop: '2px',
                      color: card.attendance_status === 'eligible' ? '#15803d' : '#b45309',
                    }}
                  >
                    {card.attendance_status === 'eligible' ? '✓ VERIFIED ELIGIBLE' : '⚠️ CONDITIONALLY PERMITTED'}
                  </div>
                  <div style={{ fontSize: '0.72rem', color: '#64748b' }}>
                    Candidate Attendance: <strong>{card.attendance_percentage ?? 100}%</strong>
                  </div>
                </div>

                {/* Accounts Clearance Stamp */}
                <div
                  style={{
                    border: '1px solid #cbd5e1',
                    borderRadius: '4px',
                    padding: '8px 10px',
                    background: card.fee_clearance_status === 'cleared' ? '#f0fdf4' : '#fffbeb',
                    fontSize: '0.78rem',
                  }}
                >
                  <div style={{ fontSize: '0.68rem', fontWeight: 700, color: '#64748b', textTransform: 'uppercase' }}>
                    Accounts & Fee Clearance
                  </div>
                  <div
                    style={{
                      fontWeight: 800,
                      marginTop: '2px',
                      color: card.fee_clearance_status === 'cleared' ? '#15803d' : '#b45309',
                    }}
                  >
                    {card.fee_clearance_status === 'cleared' ? '✓ NO DUES CLEARED' : '⚠️ ACCOUNTS CLEARANCE PENDING'}
                  </div>
                  <div style={{ fontSize: '0.72rem', color: '#64748b' }}>
                    Study Circle Surat Accounts Office
                  </div>
                </div>

                {/* Gate Verification QR */}
                <div
                  style={{
                    border: '1px solid #cbd5e1',
                    borderRadius: '4px',
                    padding: '8px 10px',
                    background: '#f8fafc',
                    display: 'flex',
                    alignItems: 'center',
                    gap: '10px',
                  }}
                >
                  <div
                    style={{
                      width: '44px',
                      height: '44px',
                      background: '#0f172a',
                      color: '#ffffff',
                      display: 'flex',
                      flexDirection: 'column',
                      alignItems: 'center',
                      justifyContent: 'center',
                      borderRadius: '4px',
                      fontSize: '0.6rem',
                      fontWeight: 800,
                      letterSpacing: '0.02em',
                      flexShrink: 0,
                    }}
                  >
                    <span>GATE</span>
                    <span>QR</span>
                  </div>
                  <div style={{ fontSize: '0.7rem', overflow: 'hidden' }}>
                    <div style={{ fontWeight: 700, color: '#0f172a' }}>Gate Verification</div>
                    <div style={{ color: '#64748b', wordBreak: 'break-all', fontSize: '0.62rem' }}>
                      {card.qr_payload || 'SC-SURAT-VALID'}
                    </div>
                  </div>
                </div>
              </div>

              {/* Instructions */}
              <div
                style={{
                  background: '#f8fafc',
                  border: '1px solid #e2e8f0',
                  borderRadius: '4px',
                  padding: '8px 12px',
                  fontSize: '0.7rem',
                  color: '#475569',
                  marginBottom: '18px',
                  lineHeight: 1.45,
                }}
              >
                <div style={{ fontWeight: 750, color: '#0f172a', marginBottom: '2px', textTransform: 'uppercase', letterSpacing: '0.04em' }}>
                  Instructions for the Candidate:
                </div>
                <div style={{ whiteSpace: 'pre-line' }}>
                  {card.instructions ||
                    '1. Report at least 30 minutes before the start of the examination.\n' +
                    '2. Carry this printed Admit Card and valid Student ID Card to the hall.\n' +
                    '3. Mobile phones, smartwatches, calculators, and rough sheets are strictly prohibited.\n' +
                    '4. Occupy your assigned desk only as displayed at the center gate.'}
                </div>
              </div>

              {/* Signatures & Seal */}
              <div
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'flex-end',
                  paddingTop: '16px',
                  borderTop: '1px dashed #cbd5e1',
                  fontSize: '0.78rem',
                  color: '#334155',
                }}
              >
                <div style={{ textAlign: 'center', width: '150px' }}>
                  <div style={{ borderBottom: '1px solid #64748b', height: '24px', marginBottom: '4px' }} />
                  <span>Candidate Signature</span>
                </div>

                <div style={{ textAlign: 'center', width: '150px' }}>
                  <div style={{ borderBottom: '1px solid #64748b', height: '24px', marginBottom: '4px' }} />
                  <span>Parent / Guardian Signature</span>
                </div>

                <div style={{ textAlign: 'center', width: '180px' }}>
                  <div
                    style={{
                      display: 'inline-block',
                      border: '2px solid #0f172a',
                      borderRadius: '50%',
                      width: '54px',
                      height: '54px',
                      lineHeight: '50px',
                      fontSize: '0.58rem',
                      fontWeight: 800,
                      color: '#0f172a',
                      marginBottom: '4px',
                      transform: 'rotate(-12deg)',
                      opacity: 0.85,
                    }}
                  >
                    SEAL
                  </div>
                  <div style={{ borderBottom: '1px solid #64748b', height: '4px', marginBottom: '4px' }} />
                  <strong style={{ display: 'block', fontSize: '0.78rem' }}>Center Superintendent</strong>
                  <span style={{ fontSize: '0.68rem', color: '#64748b' }}>Study Circle Surat</span>
                </div>
              </div>
            </div>
          </div>
        ))}
      </div>
    </Modal>
  )
}
