import { useAuth } from '../auth.jsx'
import { api } from '../api.js'
import { ErrorNote, Loading, PageHead, Strip, inr, pct, useAsync } from '../ui.jsx'

export default function Dashboard() {
  const { user, isSuper, scope, setBranchFilter, branches } = useAuth()
  const dash = useAsync(() => api.get('/reports/dashboard', { branch_id: scope }), [scope])
  const compare = useAsync(() => (isSuper ? api.get('/reports/branches') : Promise.resolve(null)), [isSuper])

  const scopeName = isSuper ? (scope ? branches.find((b) => b.id === scope)?.name : 'All branches') : user.branch_name
  const d = dash.data

  return (
    <>
      <PageHead title={scopeName || 'Overview'} sub="Today's picture across students, attendance and fees." />
      <ErrorNote error={dash.error} onRetry={dash.reload} />
      {!d && dash.loading && <Loading />}
      {d && (
        <>
          <Strip items={[
            ['Students', d.students],
            ['Faculty', d.faculty],
            ['Active batches', d.batches],
            ["Today's attendance", pct(d.attendance_today.percentage)],
          ]} />
          <Strip items={[
            ['Billed', inr(d.fees.billed)],
            ['Collected', inr(d.fees.collected), 'ok'],
            ['Outstanding', inr(d.fees.outstanding)],
            ['Overdue', inr(d.fees.overdue), d.fees.overdue > 0 ? 'bad' : undefined],
          ]} />
        </>
      )}

      {isSuper && (
        <section className="grid-gap" aria-labelledby="by-branch">
          <h2 id="by-branch">By branch</h2>
          <ErrorNote error={compare.error} onRetry={compare.reload} />
          {compare.data && (
            <div className="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>Branch</th><th className="num">Students</th><th className="num">Faculty</th>
                    <th className="num">Attendance today</th><th className="num">Collected</th><th className="num">Overdue</th>
                  </tr>
                </thead>
                <tbody>
                  {compare.data.map((r) => (
                    <tr key={r.branch_id} className="clickable" tabIndex={0}
                        onClick={() => setBranchFilter(r.branch_id)}
                        onKeyDown={(e) => e.key === 'Enter' && setBranchFilter(r.branch_id)}>
                      <td><strong>{r.name}</strong> <span className="muted">{r.city}</span></td>
                      <td className="num">{r.students}</td>
                      <td className="num">{r.faculty}</td>
                      <td className="num">{pct(r.attendance_today.percentage)}</td>
                      <td className="num">{inr(r.fees.collected)}</td>
                      <td className="num">{inr(r.fees.overdue)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          <p className="muted">Select a branch to filter every page to it.</p>
        </section>
      )}
    </>
  )
}
