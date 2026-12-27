import { useCallback, useEffect, useRef, useState } from 'react'

// ---- data loading -------------------------------------------------------
export function useAsync(fn, deps) {
  const [state, setState] = useState({ data: null, error: null, loading: true })
  const run = useCallback(() => {
    let alive = true
    setState((s) => ({ ...s, loading: true, error: null }))
    fn()
      .then((data) => alive && setState({ data, error: null, loading: false }))
      .catch((error) => alive && setState({ data: null, error, loading: false }))
    return () => { alive = false }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps)
  useEffect(() => run(), [run])
  return { ...state, reload: run }
}

export function useDebounced(value, ms = 250) {
  const [v, setV] = useState(value)
  useEffect(() => {
    const t = setTimeout(() => setV(value), ms)
    return () => clearTimeout(t)
  }, [value, ms])
  return v
}

// ---- formatting ---------------------------------------------------------
export const inr = (n) => `₹${Number(n || 0).toLocaleString('en-IN')}`
export const fmtDate = (iso) =>
  iso ? new Date(`${iso}T00:00:00`).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' }) : ''
export const todayISO = () => new Date().toLocaleDateString('sv-SE')
export const pct = (n) => (n === null || n === undefined ? 'No data' : `${n}%`)

// ---- icons --------------------------------------------------------------
const PATHS = {
  home: 'M3 11l9-8 9 8v9a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z',
  building: 'M4 21V4a1 1 0 0 1 1-1h8a1 1 0 0 1 1 1v17M14 9h5a1 1 0 0 1 1 1v11M8 7h2M8 11h2M8 15h2M2 21h20',
  users: 'M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM2 21v-1a6 6 0 0 1 6-6h2a6 6 0 0 1 6 6v1M17 3.5a4 4 0 0 1 0 7M22 21v-1a6 6 0 0 0-4-5.6',
  user: 'M12 12a4.5 4.5 0 1 0 0-9 4.5 4.5 0 0 0 0 9zM4 21v-1a7 7 0 0 1 7-7h2a7 7 0 0 1 7 7v1',
  book: 'M4 5a2 2 0 0 1 2-2h13v16H6a2 2 0 0 0-2 2zM4 19v2h15M8 7h7',
  rupee: 'M6 4h12M6 9h12M6 4c6 0 9 1.5 9 5s-3 5-9 5l8 6',
  chart: 'M4 20V10M10 20V4M16 20v-7M22 20H2',
  check: 'M4 12l5 5L20 6',
  logout: 'M15 4h4a1 1 0 0 1 1 1v14a1 1 0 0 1-1 1h-4M10 16l-4-4 4-4M6 12h10',
  plus: 'M12 5v14M5 12h14',
  search: 'M21 21l-4.35-4.35M11 19a8 8 0 1 0 0-16 8 8 0 0 0 0 16z',
  alert: 'M12 9v4M12 17h.01M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z',
  clock: 'M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20zM12 6v6l4 2',
  calendar: 'M19 4H5a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6a2 2 0 0 0-2-2zM16 2v4M8 2v4M3 10h18',
  award: 'M12 15a7 7 0 1 0 0-14 7 7 0 0 0 0 14zM8.21 13.89L7 23l5-3 5 3-1.21-9.12',
  shield: 'M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z',
  filter: 'M22 3H2l8 9.46V19l4 2v-8.54L22 3z',
  checkCircle: 'M22 11.08V12a10 10 0 1 1-5.93-9.14M22 4L12 14.01l-3-3',
  trendingUp: 'M23 6l-9.5 9.5-5-5L1 18M17 6h6v6',
  arrowRight: 'M5 12h14M12 5l7 7-7 7',
  printer: 'M6 9V2h12v7M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2M6 14h12v8H6z',
  whatsapp: 'M21 11.5a8.38 8.38 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.38 8.38 0 0 1-3.8-.9L3 21l1.9-5.7a8.38 8.38 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.38 8.38 0 0 1 3.8-.9h.5a8.48 8.48 0 0 1 8 8v.5z',
  copy: 'M8 4v12a2 2 0 0 0 2 2h8a2 2 0 0 0 2-2V7.242a2 2 0 0 0-.602-1.43L16.083 2.57A2 2 0 0 0 14.685 2H10a2 2 0 0 0-2 2zM4 8v12a2 2 0 0 0 2 2h10',
  comment: 'M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z',
  helpCircle: 'M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20zM9.09 9a3 3 0 0 1 5.83 1c0 2-3 3-3 3M12 17h.01',
  star: 'M12 2l3.09 6.26L22 9.27l-5 4.87 1.18 6.88L12 17.77l-6.18 3.25L7 14.14 2 9.27l6.91-1.01L12 2z',
  download: 'M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4M7 10l5 5 5-5M12 15V3',
  eye: 'M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8zM12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6z',
  bookmark: 'M19 21l-7-5-7 5V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2z',
  video: 'M23 7l-7 5 7 5V7zM14 5H3a2 2 0 0 0-2 2v10a2 2 0 0 0 2 2h11a2 2 0 0 0 2-2V7a2 2 0 0 0-2-2z',
  fileText: 'M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8zM14 2v6h6M16 13H8M16 17H8M10 9H8',
  phone: 'M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72 12.84 12.84 0 0 0 .7 2.81 2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45 12.84 12.84 0 0 0 2.81.7A2 2 0 0 1 22 16.92z',
  alertTriangle: 'M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0zM12 9v4M12 17h.01',
  'alert-triangle': 'M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0zM12 9v4M12 17h.01',
}

export function Icon({ name, size = 20, className = '' }) {
  const path = PATHS[name] || PATHS.book
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"
         strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false" className={className}>
      <path d={path} />
    </svg>
  )
}

// Avatar Initials Bubble
export function Avatar({ name, size = 34 }) {
  const initials = (name || 'U')
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0].toUpperCase())
    .join('')

  return (
    <div className="avatar-circle" style={{ width: size, height: size, fontSize: size * 0.38 }}>
      {initials}
    </div>
  )
}

// ---- building blocks ----------------------------------------------------
export function Button({ variant = 'primary', busy, children, ...rest }) {
  return (
    <button className={`btn btn-${variant}`} disabled={busy || rest.disabled} {...rest}>
      {busy ? 'Working…' : children}
    </button>
  )
}

export function Field({ label, hint, children }) {
  return (
    <label className="field">
      <span className="field-label">{label}</span>
      {children}
      {hint && <span className="field-hint">{hint}</span>}
    </label>
  )
}

const BADGE = {
  paid: ['ok', 'Paid'], partial: ['warn', 'Part paid'], pending: ['neutral', 'Due'], overdue: ['bad', 'Overdue'],
  present: ['ok', 'Present'], absent: ['bad', 'Absent'], late: ['warn', 'Late'], leave: ['neutral', 'On leave'],
  inactive: ['neutral', 'Inactive'], active: ['ok', 'Active'],
}

export function Badge({ kind }) {
  const [tone, label] = BADGE[kind] || ['neutral', kind]
  return <span className={`badge badge-${tone}`}>{label}</span>
}

export function ProgressBar({ value = 0, color = 'blue' }) {
  const clamp = Math.min(100, Math.max(0, value))
  return (
    <div className="progress-bar-wrap">
      <div className={`progress-bar-fill fill-${color}`} style={{ width: `${clamp}%` }} />
    </div>
  )
}

// NextOS Metric KPI Card
export function StatCard({ label, value, icon, iconColor = 'blue', trend, trendTone = 'ok', progress, progressColor = 'blue' }) {
  return (
    <div className="kpi-card">
      <div className="kpi-top">
        <span className="kpi-label">{label}</span>
        {icon && (
          <div className={`quick-action-icon icon-${iconColor}`}>
            <Icon name={icon} size={20} />
          </div>
        )}
      </div>
      <div className="kpi-value">{value}</div>
      {(trend || progress !== undefined) && (
        <div className="kpi-bottom">
          {trend && <span className={`kpi-trend trend-${trendTone}`}>{trend}</span>}
          {progress !== undefined && (
            <div style={{ flex: 1 }}>
              <ProgressBar value={progress} color={progressColor} />
            </div>
          )}
        </div>
      )}
    </div>
  )
}

export function Loading({ label = 'Loading' }) {
  return <p className="note" role="status">{label}…</p>
}

export function ErrorNote({ error, onRetry }) {
  if (!error) return null
  return (
    <div className="note note-bad" role="alert">
      <span>{error.message || String(error)}</span>
      {onRetry && <button className="link" onClick={onRetry}>Try again</button>}
    </div>
  )
}

export function Empty({ title, children }) {
  return (
    <div className="empty">
      <Icon name="search" size={32} className="muted" />
      <p className="empty-title">{title}</p>
      {children && <p className="muted">{children}</p>}
    </div>
  )
}

export function PageHead({ title, sub, actions }) {
  return (
    <div className="page-head">
      <div>
        <h1>{title}</h1>
        {sub && <p className="muted">{sub}</p>}
      </div>
      {actions && <div className="page-actions">{actions}</div>}
    </div>
  )
}

export function Strip({ items }) {
  return (
    <div className="kpi-grid">
      {items.map(([label, value, tone]) => (
        <StatCard key={label} label={label} value={value} trendTone={tone || 'ok'} />
      ))}
    </div>
  )
}

export function Modal({ title, onClose, children }) {
  const ref = useRef(null)
  useEffect(() => {
    const d = ref.current
    if (d && !d.open) d.showModal()
  }, [])
  return (
    <dialog ref={ref} className="modal" onClose={onClose}
            onClick={(e) => { if (e.target === ref.current) ref.current.close() }}>
      <div className="modal-body">
        <div className="modal-head">
          <h2>{title}</h2>
          <button className="link" onClick={() => ref.current.close()} aria-label="Close">✕</button>
        </div>
        {children}
      </div>
    </dialog>
  )
}

// Wraps a submit handler with busy/error state for forms inside modals.
export function useSubmit(action) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(null)
  const submit = async (e) => {
    e?.preventDefault()
    setBusy(true)
    setError(null)
    try { await action() } catch (err) { setError(err) } finally { setBusy(false) }
  }
  return { busy, error, submit }
}
