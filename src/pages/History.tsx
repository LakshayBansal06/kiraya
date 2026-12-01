import { Link } from 'react-router-dom'
import { Icon } from '../components/Icon'
import { STATES } from '../engine/types'
import { useT } from '../i18n'
import { usePageMeta } from '../lib/meta'
import { useReports } from '../lib/reports'

const VERDICT = { negotiate: 'Fix first', review: 'Negotiate', fair: 'Broadly fair' } as const

export default function History() {
  usePageMeta('Your reports', 'Reports you have checked, kept only in this browser.')
  const { t, lang } = useT()
  const reports = useReports()
  const date = (iso: string) =>
    new Intl.DateTimeFormat(lang === 'hi' ? 'hi-IN' : 'en-IN', { day: 'numeric', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit' }).format(new Date(iso))
  return (
    <div className="container page">
      <header className="page__head">
        <h1>{t('Your reports.')}</h1>
        <p className="lead">{t('Kept in this browser only, the last ten. Nobody else can see them, including us.')}</p>
      </header>
      {reports.length ? (
        <div className="table-wrap">
          <table className="data history">
            <thead>
              <tr>
                <th scope="col">{t('Agreement')}</th>
                <th scope="col">{t('State')}</th>
                <th scope="col">{t('Verdict')}</th>
                <th scope="col" className="num">{t('To fix')}</th>
                <th scope="col" className="num">{t('To negotiate')}</th>
                <th scope="col">{t('Checked')}</th>
              </tr>
            </thead>
            <tbody>
              {reports.map((r) => (
                <tr key={r.id}>
                  <th scope="row">
                    <Link to={`/report/${r.id}`}>{t(r.title)}</Link>
                  </th>
                  <td>{t(STATES[r.state].name)}</td>
                  <td>
                    <span className={`sev sev--${r.verdict === 'negotiate' ? 'red' : r.verdict === 'review' ? 'amber' : 'green'}`}>{t(VERDICT[r.verdict])}</span>
                  </td>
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
          <p className="empty-state__title">{t('No reports yet.')}</p>
          <p>{t('Check an agreement, or one of the three samples, and the report will appear here.')}</p>
          <Link className="btn btn--primary" to="/">
            {t('Check an agreement')} <Icon name="arrow" size={16} />
          </Link>
        </div>
      )}
    </div>
  )
}
