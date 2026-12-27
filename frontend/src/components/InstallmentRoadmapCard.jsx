import React from 'react'
import { inr, fmtDate, Icon } from '../ui'

export function InstallmentRoadmapCard({
  schedule,
  onViewReceipt,
  branchPhone = '+91 98250 11001',
  branchName = 'Surat Branch',
}) {
  if (!schedule || !schedule.invoices || schedule.invoices.length === 0) {
    return null
  }

  const { plan_name, total_amount, total_paid, total_balance, invoices } = schedule
  const pctPaid = total_amount > 0 ? Math.min(100, Math.round((total_paid / total_amount) * 100)) : 0

  const pdcBackedCount = invoices.filter((inv) => inv.is_pdc_backed).length

  return (
    <div
      className="installment-roadmap-card"
      style={{
        background: 'var(--panel-bg, #ffffff)',
        border: '1px solid var(--border-color, #e2e8f0)',
        borderRadius: '12px',
        padding: '18px 20px',
        marginBottom: '16px',
        boxShadow: '0 1px 3px rgba(0, 0, 0, 0.05)',
      }}
    >
      {/* Header */}
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'flex-start',
          flexWrap: 'wrap',
          gap: '12px',
          marginBottom: '14px',
        }}
      >
        <div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
            <span
              style={{
                background: 'var(--brand-blue-soft, #eff6ff)',
                color: 'var(--brand-blue, #2563eb)',
                border: '1px solid var(--brand-blue-border, #bfdbfe)',
                borderRadius: '6px',
                padding: '2px 8px',
                fontSize: '0.74rem',
                fontWeight: 700,
                letterSpacing: '0.03em',
                textTransform: 'uppercase',
              }}
            >
              Fee Structure
            </span>
            <h4 style={{ margin: 0, fontSize: '1.05rem', fontWeight: 700 }}>
              {plan_name || 'Annual Fee Installment Plan'}
            </h4>
          </div>
          <p className="muted" style={{ margin: '4px 0 0', fontSize: '0.82rem' }}>
            Structured term installments & physical Post-Dated Cheque (PDC) vault status.
          </p>
        </div>

        {pdcBackedCount > 0 && (
          <div
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '6px',
              padding: '4px 10px',
              background: '#ecfdf5',
              border: '1px solid #a7f3d0',
              borderRadius: '20px',
              fontSize: '0.78rem',
              color: '#065f46',
              fontWeight: 600,
            }}
          >
            <span>🛡️</span>
            <span>{pdcBackedCount} PDC Cheque{pdcBackedCount > 1 ? 's' : ''} in Branch Vault</span>
          </div>
        )}
      </div>

      {/* Progress & Financial Overview */}
      <div
        style={{
          background: 'var(--bg-subtle, #f8fafc)',
          borderRadius: '8px',
          padding: '12px 14px',
          marginBottom: '16px',
        }}
      >
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            marginBottom: '8px',
            fontSize: '0.85rem',
            fontWeight: 600,
          }}
        >
          <span>Course Fee Clearance Progress</span>
          <span style={{ color: pctPaid === 100 ? 'var(--ok, #16a34a)' : 'var(--brand-blue, #2563eb)' }}>
            {pctPaid}% Paid ({inr(total_paid)} of {inr(total_amount)})
          </span>
        </div>
        <div
          style={{
            height: '8px',
            background: '#e2e8f0',
            borderRadius: '4px',
            overflow: 'hidden',
          }}
        >
          <div
            style={{
              height: '100%',
              width: `${pctPaid}%`,
              background: pctPaid === 100 ? 'var(--ok, #16a34a)' : 'var(--brand-blue, #2563eb)',
              transition: 'width 0.4s ease',
            }}
          />
        </div>
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            marginTop: '8px',
            fontSize: '0.78rem',
            color: 'var(--text-muted, #64748b)',
          }}
        >
          <span>Paid: <strong style={{ color: '#16a34a' }}>{inr(total_paid)}</strong></span>
          <span>Outstanding Balance: <strong style={{ color: total_balance > 0 ? '#d97706' : '#16a34a' }}>{inr(total_balance)}</strong></span>
        </div>
      </div>

      {/* Installment Steps Roadmap */}
      <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
        {invoices.map((inv, idx) => {
          const isPaid = inv.balance === 0
          const isOverdue = inv.status === 'overdue'
          const isPartial = inv.paid > 0 && inv.balance > 0
          const hasPdc = inv.is_pdc_backed

          let pdcBadge = null
          if (hasPdc) {
            const st = inv.pdc_status || 'in_hand'
            if (st === 'in_hand') {
              pdcBadge = (
                <span
                  style={{
                    background: '#eff6ff',
                    color: '#1d4ed8',
                    border: '1px solid #bfdbfe',
                    borderRadius: '4px',
                    padding: '2px 7px',
                    fontSize: '0.72rem',
                    fontWeight: 600,
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '4px',
                  }}
                  title="Cheque safely secured in Surat Branch Vault"
                >
                  <span>🛡️ Cheque #{inv.cheque_number || 'PDC'} in Vault</span>
                  {inv.cheque_bank && <span style={{ opacity: 0.8 }}>({inv.cheque_bank})</span>}
                </span>
              )
            } else if (st === 'deposited') {
              pdcBadge = (
                <span
                  style={{
                    background: '#f5f3ff',
                    color: '#6d28d9',
                    border: '1px solid #ddd6fe',
                    borderRadius: '4px',
                    padding: '2px 7px',
                    fontSize: '0.72rem',
                    fontWeight: 600,
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '4px',
                  }}
                >
                  <span>🏦 Deposited for Clearing</span>
                </span>
              )
            } else if (st === 'cleared') {
              pdcBadge = (
                <span
                  style={{
                    background: '#ecfdf5',
                    color: '#065f46',
                    border: '1px solid #a7f3d0',
                    borderRadius: '4px',
                    padding: '2px 7px',
                    fontSize: '0.72rem',
                    fontWeight: 600,
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '4px',
                  }}
                >
                  <span>✅ Cheque Cleared</span>
                </span>
              )
            } else if (st === 'bounced') {
              pdcBadge = (
                <span
                  style={{
                    background: '#fef2f2',
                    color: '#991b1b',
                    border: '1px solid #fecaca',
                    borderRadius: '4px',
                    padding: '2px 7px',
                    fontSize: '0.72rem',
                    fontWeight: 600,
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '4px',
                  }}
                >
                  <span>🚨 Cheque Returned (Action Needed)</span>
                </span>
              )
            }
          }

          return (
            <div
              key={inv.id}
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                padding: '12px 14px',
                borderRadius: '8px',
                border: isOverdue ? '1px solid #fca5a5' : '1px solid var(--border-color, #e2e8f0)',
                background: isPaid ? 'rgba(240, 253, 244, 0.5)' : isOverdue ? '#fff5f5' : '#ffffff',
                flexWrap: 'wrap',
                gap: '10px',
              }}
            >
              {/* Left Details */}
              <div style={{ display: 'flex', alignItems: 'center', gap: '12px', minWidth: '220px' }}>
                <div
                  style={{
                    width: '32px',
                    height: '32px',
                    borderRadius: '50%',
                    background: isPaid ? '#dcfce7' : isOverdue ? '#fee2e2' : '#f1f5f9',
                    color: isPaid ? '#15803d' : isOverdue ? '#b91c1c' : '#475569',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    fontWeight: 700,
                    fontSize: '0.82rem',
                    flexShrink: 0,
                  }}
                >
                  {isPaid ? '✓' : inv.installment_no || idx + 1}
                </div>
                <div>
                  <div style={{ fontWeight: 650, fontSize: '0.92rem' }}>
                    {inv.title}
                  </div>
                  <div className="muted" style={{ fontSize: '0.78rem', marginTop: '2px' }}>
                    Due: <strong>{fmtDate(inv.due_date)}</strong>
                    {inv.installment_no && inv.total_installments && (
                      <span style={{ marginLeft: '6px' }}>
                        (Installment {inv.installment_no} of {inv.total_installments})
                      </span>
                    )}
                  </div>
                  {pdcBadge && <div style={{ marginTop: '5px' }}>{pdcBadge}</div>}
                </div>
              </div>

              {/* Right Amounts & Status */}
              <div style={{ display: 'flex', alignItems: 'center', gap: '12px', flexWrap: 'wrap' }}>
                <div style={{ textAlign: 'right' }}>
                  <div style={{ fontWeight: 700, fontSize: '0.98rem' }}>{inr(inv.amount)}</div>
                  {inv.paid > 0 && inv.balance > 0 && (
                    <div style={{ fontSize: '0.75rem', color: '#16a34a' }}>
                      Paid: {inr(inv.paid)}
                    </div>
                  )}
                  {inv.balance > 0 && (
                    <div style={{ fontSize: '0.75rem', color: isOverdue ? '#dc2626' : '#d97706' }}>
                      Balance: {inr(inv.balance)}
                    </div>
                  )}
                </div>

                {/* Status Badge & Receipt Action */}
                <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: '4px' }}>
                  <span
                    style={{
                      padding: '3px 8px',
                      borderRadius: '4px',
                      fontSize: '0.72rem',
                      fontWeight: 700,
                      textTransform: 'uppercase',
                      background: isPaid ? '#dcfce7' : isOverdue ? '#fee2e2' : isPartial ? '#fef3c7' : '#f1f5f9',
                      color: isPaid ? '#166534' : isOverdue ? '#991b1b' : isPartial ? '#92400e' : '#475569',
                      border: isPaid ? '1px solid #bbf7d0' : isOverdue ? '1px solid #fecaca' : isPartial ? '1px solid #fde68a' : '1px solid #e2e8f0',
                    }}
                  >
                    {isPaid ? 'Paid' : isOverdue ? 'Overdue' : isPartial ? 'Partial' : 'Pending'}
                  </span>

                  {/* Print Receipt button if any payment exists */}
                  {inv.payments && inv.payments.length > 0 && onViewReceipt && (
                    <button
                      type="button"
                      onClick={() => onViewReceipt(inv.payments[inv.payments.length - 1].id)}
                      style={{
                        background: 'none',
                        border: 'none',
                        color: 'var(--brand-blue, #2563eb)',
                        fontSize: '0.74rem',
                        fontWeight: 600,
                        padding: 0,
                        cursor: 'pointer',
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: '3px',
                      }}
                    >
                      <Icon name="printer" size={11} />
                      <span>Receipt #{inv.payments[inv.payments.length - 1].id}</span>
                    </button>
                  )}
                </div>
              </div>
            </div>
          )
        })}
      </div>

      {/* Footer Desk Assistance Note */}
      <div
        style={{
          marginTop: '14px',
          paddingTop: '10px',
          borderTop: '1px dashed var(--border-color, #e2e8f0)',
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          flexWrap: 'wrap',
          gap: '8px',
          fontSize: '0.78rem',
          color: 'var(--text-muted, #64748b)',
        }}
      >
        <span>
          Accounts & PDC Desk: <strong>{branchName}</strong> ({branchPhone})
        </span>
        <span>Physical cheques deposited on maturity date automatically</span>
      </div>
    </div>
  )
}
