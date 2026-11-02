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
}
export function Icon({ name, size = 22 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8"
         strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">
      <path d={PATHS[name]} />
    </svg>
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
    <dl className="strip">
      {items.map(([label, value, tone]) => (
        <div key={label} className={tone ? `tone-${tone}` : ''}>
          <dt>{label}</dt>
          <dd>{value}</dd>
        </div>
      ))}
    </dl>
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
          <button className="link" onClick={() => ref.current.close()} aria-label="Close">Close</button>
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
