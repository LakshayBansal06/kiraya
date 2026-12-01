import { Link } from 'react-router-dom'
import { STATES } from '../engine/types'
import { Icon } from '../components/Icon'
import { useReports } from '../lib/reports'

const VERDICT = { negotiate: 'Fix first', review: 'Negotiate', fair: 'Broadly fair' } as const
const date = (iso: string) => new Intl.DateTimeFormat('en-IN', { day: 'numeric', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit' }).format(new Date(iso))

export default function History() {
  const reports = useReports()
  return (
    <div className="container page">
      <header className="page__head">
        <h1>Your reports.</h1>
        <p className="lead">Kept in this browser only, the last ten. Nobody else can see them, including us.</p>
      </header>
      {reports.length ? (
        <div className="table-wrap">
          <table className="data history">
            <thead>
              <tr><th scope="col">Agreement</th><th scope="col">State</th><th scope="col">Verdict</th><th scope="col" className="num">To fix</th><th scope="col" className="num">To negotiate</th><th scope="col">Checked</th></tr>
            </thead>
            <tbody>
              {reports.map((r) => (
                <tr key={r.id}>
                  <th scope="row"><Link to={`/report/${r.id}`}>{r.title}</Link></th>
                  <td>{STATES[r.state].name}</td>
                  <td><span className={`sev sev--${r.verdict === 'negotiate' ? 'red' : r.verdict === 'review' ? 'amber' : 'green'}`}>{VERDICT[r.verdict]}</span></td>
                  <td className="num">{r.counts.red}</td>
                  <td className="num">{r.counts.amber}</td>
                  <td className="num history__date">{date(r.createdAt)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="empty-state empty-state--inline">
          <p className="empty-state__title">No reports yet.</p>
          <p>Check an agreement, or one of the three samples, and the report will appear here.</p>
          <Link className="btn btn--primary" to="/">Check an agreement <Icon name="arrow" size={16} /></Link>
        </div>
      )}
    </div>
  )
}
