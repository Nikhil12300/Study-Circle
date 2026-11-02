import { useState } from 'react'
import { api } from '../api.js'
import { useAuth } from '../auth.jsx'
import { Empty, ErrorNote, Field, Loading, PageHead, inr, pct, useAsync } from '../ui.jsx'

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
const compact = (n) => (n >= 100000 ? `${(n / 100000).toFixed(1)}L` : n >= 1000 ? `${(n / 1000).toFixed(1)}k` : String(n))

function MonthlyChart({ months }) {
  const W = 640, H = 220, pad = { l: 8, r: 8, t: 22, b: 26 }
  const max = Math.max(...months.map((m) => m.collected), 1)
  const slot = (W - pad.l - pad.r) / 12
  return (
    <>
      <svg className="chart" viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`Fees collected per month. Highest month ${inr(max)}.`}>
        <line x1={pad.l} x2={W - pad.r} y1={H - pad.b} y2={H - pad.b} />
        {months.map((m, i) => {
          const h = ((H - pad.t - pad.b) * m.collected) / max
          const x = pad.l + i * slot + slot * 0.18
          return (
            <g key={m.month}>
              <rect className="b" x={x} y={H - pad.b - h} width={slot * 0.64} height={Math.max(h, m.collected ? 2 : 0)} rx="3" />
              {m.collected > 0 && <text className="val" x={x + slot * 0.32} y={H - pad.b - h - 6} textAnchor="middle">{compact(m.collected)}</text>}
              <text x={x + slot * 0.32} y={H - 8} textAnchor="middle">{MONTHS[i]}</text>
            </g>
          )
        })}
      </svg>
      <table className="sr-only">
        <caption>Fees collected per month</caption>
        <thead><tr><th>Month</th><th>Collected</th></tr></thead>
        <tbody>{months.map((m) => <tr key={m.month}><td>{MONTHS[m.month - 1]}</td><td>{inr(m.collected)}</td></tr>)}</tbody>
      </table>
    </>
  )
}

function Collections({ scope }) {
  const [year, setYear] = useState(new Date().getFullYear())
  const { data, error, loading, reload } = useAsync(() => api.get('/reports/fees/monthly', { year, branch_id: scope }), [year, scope])
  const years = [0, 1, 2].map((d) => new Date().getFullYear() - d)
  return (
    <section className="panel" aria-labelledby="collections">
      <div className="page-head">
        <h2 id="collections">Fees collected in {year}</h2>
        <div style={{ minWidth: 120 }}>
          <Field label="Year">
            <select value={year} onChange={(e) => setYear(Number(e.target.value))}>{years.map((y) => <option key={y}>{y}</option>)}</select>
          </Field>
        </div>
      </div>
      <ErrorNote error={error} onRetry={reload} />
      {loading && !data && <Loading />}
      {data && (
        <>
          <p><strong>{inr(data.total)}</strong> <span className="muted">collected this year</span></p>
          <MonthlyChart months={data.months} />
        </>
      )}
    </section>
  )
}

function Defaulters({ scope }) {
  const { data, error, loading, reload } = useAsync(() => api.get('/reports/fees/defaulters', { branch_id: scope }), [scope])
  return (
    <section className="grid-gap" aria-labelledby="defaulters">
      <h2 id="defaulters">Overdue fees</h2>
      <ErrorNote error={error} onRetry={reload} />
      {loading && !data && <Loading />}
      {data && data.length === 0 && <Empty title="Nothing overdue">Every invoice past its due date is paid.</Empty>}
      {data && data.length > 0 && (
        <ul className="rows">
          {data.slice(0, 50).map((d) => (
            <li key={d.student_id}>
              <div className="row-main">
                <span className="row-title">{d.full_name}</span>
                <span className="row-sub">{d.admission_no}{d.guardian_phone && `, guardian ${d.guardian_phone}`}</span>
              </div>
              <span className="amount">{inr(d.overdue_balance)}</span>
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}

function BatchAttendance({ scope }) {
  const batches = useAsync(() => api.get('/batches', { branch_id: scope }), [scope])
  const [batchId, setBatchId] = useState('')
  const report = useAsync(() => (batchId ? api.get('/reports/attendance', { batch_id: batchId }) : Promise.resolve(null)), [batchId])
  return (
    <section className="grid-gap" aria-labelledby="att-report">
      <h2 id="att-report">Attendance by batch</h2>
      <Field label="Batch">
        <select value={batchId} onChange={(e) => setBatchId(e.target.value)}>
          <option value="">Choose a batch</option>
          {(batches.data || []).map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
        </select>
      </Field>
      <ErrorNote error={report.error} onRetry={report.reload} />
      {report.data && report.data.students.length === 0 && <Empty title="No students in this batch" />}
      {report.data && report.data.students.length > 0 && (
        <div className="table-wrap">
          <table>
            <thead><tr><th>Student</th><th className="num">Sessions</th><th className="num">Attended</th><th>Attendance</th></tr></thead>
            <tbody>
              {report.data.students.map((s) => (
                <tr key={s.student_id}>
                  <td>{s.full_name} <span className="muted">{s.admission_no}</span></td>
                  <td className="num">{s.sessions}</td>
                  <td className="num">{s.attended}</td>
                  <td>
                    {s.percentage !== null && <span className={`bar ${s.percentage < 75 ? 'low' : ''}`}><i style={{ width: `${s.percentage}%` }} /></span>}
                    {pct(s.percentage)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  )
}

export default function Reports() {
  const { scope } = useAuth()
  return (
    <>
      <PageHead title="Reports" sub="Figures follow the branch selected at the top." />
      <Collections scope={scope} />
      <Defaulters scope={scope} />
      <BatchAttendance scope={scope} />
    </>
  )
}
