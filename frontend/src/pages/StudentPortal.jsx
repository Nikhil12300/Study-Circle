import { api } from '../api.js'
import { useAuth } from '../auth.jsx'
import { Badge, Empty, ErrorNote, Loading, PageHead, Strip, fmtDate, inr, pct, useAsync } from '../ui.jsx'

export function StudentHome() {
  const { user } = useAuth()
  const att = useAsync(() => api.get('/attendance/me'), [])
  const fees = useAsync(() => api.get('/fees/me'), [])
  const batches = useAsync(() => api.get('/batches'), [])

  const owing = (fees.data || []).reduce((n, i) => n + i.balance, 0)
  const overdue = (fees.data || []).filter((i) => i.status === 'overdue').reduce((n, i) => n + i.balance, 0)
  const nextDue = (fees.data || []).filter((i) => i.balance > 0 && i.status !== 'overdue').sort((a, b) => a.due_date.localeCompare(b.due_date))[0]

  return (
    <>
      <PageHead title={`Hello, ${user.full_name.split(' ')[0]}`} sub={user.branch_name} />
      <ErrorNote error={att.error || fees.error || batches.error} />
      {(att.loading || fees.loading) && !att.data && <Loading />}
      {att.data && fees.data && (
        <Strip items={[
          ['Attendance', att.data.total ? pct(att.data.percentage) : 'No classes yet', att.data.total && att.data.percentage < 75 ? 'bad' : undefined],
          ['Fees to pay', inr(owing), overdue > 0 ? 'bad' : undefined],
        ]} />
      )}
      {overdue > 0 && <div className="note note-bad" role="status">{inr(overdue)} is past its due date. Please pay at your branch desk.</div>}
      {nextDue && overdue === 0 && <div className="note" role="status">Next payment: {inr(nextDue.balance)} for {nextDue.title}, due {fmtDate(nextDue.due_date)}.</div>}

      <section className="grid-gap" aria-labelledby="my-batches">
        <h2 id="my-batches">Your batches</h2>
        {batches.data && batches.data.length === 0 && <Empty title="Not enrolled yet">Your branch will add you to a batch.</Empty>}
        {batches.data && batches.data.length > 0 && (
          <ul className="rows">
            {batches.data.map((b) => (
              <li key={b.id}>
                <div className="row-main">
                  <span className="row-title">{b.name}</span>
                  <span className="row-sub">{[b.subject, b.faculty_name].filter(Boolean).join(', ')}</span>
                  {b.schedule && <span className="row-sub">{b.schedule}</span>}
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>
    </>
  )
}

export function StudentAttendance() {
  const summary = useAsync(() => api.get('/attendance/me'), [])
  const history = useAsync(() => api.get('/attendance/me/history', { limit: 90 }), [])
  const batches = useAsync(() => api.get('/batches'), [])
  const nameOf = (id) => (batches.data || []).find((b) => b.id === id)?.name || 'Batch'
  const s = summary.data

  return (
    <>
      <PageHead title="Attendance" sub="Late counts as attended." />
      <ErrorNote error={summary.error || history.error} />
      {s && (
        <Strip items={[
          ['Attended', s.total ? pct(s.percentage) : 'No classes yet', s.total && s.percentage < 75 ? 'bad' : 'ok'],
          ['Present', s.present], ['Late', s.late], ['Absent', s.absent], ['Leave', s.leave],
        ]} />
      )}
      {history.loading && !history.data && <Loading />}
      {history.data && history.data.length === 0 && <Empty title="No attendance yet">Your faculty marks attendance after each class.</Empty>}
      {history.data && history.data.length > 0 && (
        <ul className="rows">
          {history.data.map((r) => (
            <li key={r.id}>
              <div className="row-main">
                <span className="row-title">{fmtDate(r.on_date)}</span>
                <span className="row-sub">{nameOf(r.batch_id)}{r.note && `, ${r.note}`}</span>
              </div>
              <Badge kind={r.status} />
            </li>
          ))}
        </ul>
      )}
    </>
  )
}

export function StudentFees() {
  const { data, error, loading, reload } = useAsync(() => api.get('/fees/me'), [])
  const owing = (data || []).reduce((n, i) => n + i.balance, 0)
  return (
    <>
      <PageHead title="Fees" sub="Payments are recorded by your branch desk and show up here." />
      <ErrorNote error={error} onRetry={reload} />
      {loading && !data && <Loading />}
      {data && <Strip items={[['To pay', inr(owing), owing > 0 ? undefined : 'ok'], ['Paid so far', inr(data.reduce((n, i) => n + i.paid, 0))]]} />}
      {data && data.length === 0 && <Empty title="No invoices">When your branch bills you, invoices appear here.</Empty>}
      {data && data.length > 0 && (
        <ul className="rows">
          {data.map((i) => (
            <li key={i.id}>
              <div className="row-main">
                <span className="row-title">{i.title}</span>
                <span className="row-sub">Due {fmtDate(i.due_date)}</span>
                {i.payments.map((p) => (
                  <span key={p.id} className="row-sub">Paid {inr(p.amount)} on {fmtDate(p.paid_on)} by {p.method.replace('_', ' ')}</span>
                ))}
              </div>
              <div className="row-side">
                <span className="amount">{inr(i.amount)}</span>
                <Badge kind={i.status} />
                {i.balance > 0 && i.paid > 0 && <span className="row-sub">{inr(i.balance)} left</span>}
              </div>
            </li>
          ))}
        </ul>
      )}
    </>
  )
}
