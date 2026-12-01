import { useMemo, useState } from 'react'
import type { Report, Severity, Topic } from '../engine/types'
import { STATES, TOPIC_LABEL } from '../engine/types'
import { anonymise, type Redaction } from '../lib/anonymise'
import { REPO } from '../lib/constants'
import { copyText, useToast } from '../lib/contexts'
import { Icon } from './Icon'
import { Sheet } from './Sheet'
import { useT } from '../i18n'

type Label = Exclude<Severity, 'info'> | 'none'
const LABELS: Array<{ value: Label; text: string }> = [
  { value: 'red', text: 'Fix' },
  { value: 'amber', text: 'Negotiate' },
  { value: 'green', text: 'Fair' },
  { value: 'none', text: 'No flag' },
]
const RANK: Record<Severity, number> = { red: 0, amber: 1, green: 2, info: 3 }
const KIND_LABEL: Record<Redaction['kind'], [string, string]> = {
  name: ['name', 'names'],
  address: ['address', 'addresses'],
  phone: ['phone number', 'phone numbers'],
  email: ['email address', 'email addresses'],
  pan: ['PAN', 'PANs'],
  aadhaar: ['Aadhaar number', 'Aadhaar numbers'],
  pin: ['PIN code', 'PIN codes'],
  id: ['ID number', 'ID numbers'],
}

interface Row {
  id: string
  label: string
  text: string
  topic: Topic
  predicted: Label
}

/**
 * Turn a real agreement into labelled benchmark clauses: anonymised on this device, each
 * clause pre-labelled with what Kiraya said, and corrected by the reader before export.
 * Real, independently labelled agreements are what the synthetic benchmark lacks.
 */
export function ContributeSheet({ report, open, onClose }: { report: Report; open: boolean; onClose: () => void }) {
  const toast = useToast()
  const { t } = useT()
  const rows = useMemo<Row[]>(
    () =>
      report.clauses
        .filter((c) => /^\d/.test(c.label))
        .map((c) => {
          const worst = report.findings
            .filter((f) => f.clauseId === c.id && f.severity !== 'info')
            .reduce<Severity | null>((w, f) => (w === null || RANK[f.severity] < RANK[w] ? f.severity : w), null)
          return { id: c.id, label: c.label, text: anonymise(c.text.replace(/^\s*\d{1,2}[.)]\s*/, '')).text, topic: c.topics[0] ?? 'rent', predicted: (worst ?? 'none') as Label }
        }),
    [report],
  )
  const redactions = useMemo(() => anonymise(report.text).redactions, [report])
  const [labels, setLabels] = useState<Record<string, Label>>({})
  const [included, setIncluded] = useState<Record<string, boolean>>({})
  const [agreed, setAgreed] = useState(false)

  const label = (r: Row) => labels[r.id] ?? r.predicted
  const isIncluded = (r: Row) => included[r.id] ?? true
  const chosen = rows.filter(isIncluded)
  const changed = rows.filter((r) => labels[r.id] && labels[r.id] !== r.predicted).length

  const jsonl = () => {
    const stamp = crypto.randomUUID().slice(0, 8)
    return chosen
      .map((r, i) => JSON.stringify({ id: `real-${stamp}-${i + 1}`, state: report.state, topic: r.topic, severity: label(r), cite: null, text: r.text, source: 'contributed', kirayaSaid: r.predicted }))
      .join('\n')
  }

  const download = () => {
    const blob = new Blob([jsonl() + '\n'], { type: 'application/x-ndjson' })
    const a = document.createElement('a')
    a.href = URL.createObjectURL(blob)
    a.download = `kiraya-real-${report.state.toLowerCase()}-${chosen.length}-clauses.jsonl`
    a.click()
    setTimeout(() => URL.revokeObjectURL(a.href), 1000)
  }

  const issue = `${REPO}/issues/new?${new URLSearchParams({ template: 'contribute-agreement.yml', title: `Real agreement: ${STATES[report.state].name}, ${chosen.length} clauses` }).toString()}`

  return (
    <Sheet open={open} onClose={onClose} title={t('Contribute to the benchmark')} wide>
      <div className="contribute">
        <p className="contribute__lead">
          {t('Real agreements are the one thing the benchmark is missing. This turns yours into labelled clauses: names, addresses, phone, PAN and Aadhaar numbers are removed here on your device, and you correct any label Kiraya got wrong.')}
        </p>
        <p className="contribute__removed">
          {t('Removed')}:{' '}
          {redactions.length
            ? redactions.map((r) => `${r.count} ${KIND_LABEL[r.kind][r.count === 1 ? 0 : 1]}`).join(', ')
            : t('nothing detected')}
          . {t('Read every clause below before sharing; the anonymiser is careful but not perfect.')}
        </p>

        <ol className="contribute__list">
          {rows.map((r) => (
            <li key={r.id} className={`contribute__row ${isIncluded(r) ? '' : 'is-off'}`}>
              <label className="contribute__include">
                <input type="checkbox" checked={isIncluded(r)} onChange={(e) => setIncluded((s) => ({ ...s, [r.id]: e.target.checked }))} />
                <span className="num">{r.label.replace(/\.$/, '')}</span>
                <span className="visually-hidden">{t('Include clause {n}', { n: r.label })}</span>
              </label>
              <div className="contribute__body">
                <p className="contribute__text">{r.text}</p>
                <div className="contribute__meta">
                  <span className="contribute__topic">{TOPIC_LABEL[r.topic]}</span>
                  <label className="contribute__select">
                    <span>{t('Correct label')}</span>
                    <select value={label(r)} onChange={(e) => setLabels((s) => ({ ...s, [r.id]: e.target.value as Label }))} disabled={!isIncluded(r)}>
                      {LABELS.map((l) => (
                        <option key={l.value} value={l.value}>
                          {t(l.text)}
                          {l.value === r.predicted ? ` (${t('Kiraya said')})` : ''}
                        </option>
                      ))}
                    </select>
                  </label>
                </div>
              </div>
            </li>
          ))}
        </ol>

        <label className="contribute__agree">
          <input type="checkbox" checked={agreed} onChange={(e) => setAgreed(e.target.checked)} />
          <span>{t('I have read the clauses above, they identify no one, and I am happy for them to be published under the MIT licence.')}</span>
        </label>

        <div className="contribute__actions">
          <p className="contribute__count">
            {t('{n} clauses, {c} labels corrected', { n: chosen.length, c: changed })}
          </p>
          <button
            type="button"
            className="btn btn--secondary btn--sm"
            disabled={!agreed || !chosen.length}
            onClick={async () => toast((await copyText(jsonl())) ? t('Copied as JSONL') : t('Could not copy; use Download instead'), 'ok')}
          >
            <Icon name="copy" size={16} /> {t('Copy')}
          </button>
          <button type="button" className="btn btn--secondary btn--sm" disabled={!agreed || !chosen.length} onClick={download}>
            <Icon name="file" size={16} /> {t('Download .jsonl')}
          </button>
          <a className={`btn btn--primary btn--sm ${!agreed || !chosen.length ? 'is-disabled' : ''}`} href={agreed && chosen.length ? issue : undefined} aria-disabled={!agreed || !chosen.length} target="_blank" rel="noreferrer">
            {t('Submit on GitHub')} <Icon name="external" size={16} />
          </a>
        </div>
        <p className="contribute__note">{t('Submitting opens a GitHub issue where you paste or attach the file. Nothing is sent from this page.')}</p>
      </div>
    </Sheet>
  )
}
