import { Link } from 'react-router-dom'
import { useT } from '../i18n'
import { usePageMeta } from '../lib/meta'

export default function NotFound() {
  usePageMeta('Page not found')
  const { t } = useT()
  return (
    <div className="container empty-state">
      <h1>{t('No such page.')}</h1>
      <p className="lead">{t('The link may be old, or the address mistyped.')}</p>
      <Link className="btn btn--primary" to="/">
        {t('Check an agreement')}
      </Link>
    </div>
  )
}
