import { memo, type ReactNode } from 'react'
import type { Clause, Finding, Severity } from '../engine/types'
import { TOPIC_LABEL } from '../engine/types'
import { useT } from '../i18n'

interface Span {
  start: number
  end: number
  finding: Finding
}

const RANK: Record<Severity, number> = { red: 0, amber: 1, green: 2, info: 3 }

/** Place each finding's quote inside its clause; overlapping quotes keep the more severe one. */
function spansFor(clause: Clause, findings: Finding[]): Span[] {
  const spans: Span[] = []
  const lower = clause.text.toLowerCase()
  for (const f of [...findings].sort((a, b) => RANK[a.severity] - RANK[b.severity])) {
    if (!f.quote) continue
    const at = lower.indexOf(f.quote.toLowerCase())
    if (at < 0) continue
    const s = { start: at, end: at + f.quote.length, finding: f }
    if (spans.some((x) => s.start < x.end && x.start < s.end)) continue
    spans.push(s)
  }
  return spans.sort((a, b) => a.start - b.start)
}

/** The margin already shows "7."; don't print it twice at the start of the text. */
const LEADING_NUMBER = /^\s*(?:clause\s+)?\d{1,2}(?:\.\d{1,2})?[.):-]\s*/i

function renderText(clause: Clause, spans: Span[], activeId: string | null, onPick: (id: string) => void, titleOf: (f: Finding) => string): ReactNode[] {
  const out: ReactNode[] = []
  const lead = /^\d/.test(clause.label) ? (clause.text.match(LEADING_NUMBER)?.[0].length ?? 0) : 0
  let at = spans.some((s) => s.start < lead) ? 0 : lead
  for (const s of spans) {
    if (s.start > at) out.push(clause.text.slice(at, s.start))
    out.push(
      <mark
        key={s.finding.id}
        className={`hl hl--${s.finding.severity} ${activeId === s.finding.id ? 'is-active' : ''}`}
        role="button"
        tabIndex={0}
        aria-label={`${clause.text.slice(s.start, s.end)}: ${titleOf(s.finding)}`}
        onClick={() => onPick(s.finding.id)}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault()
            onPick(s.finding.id)
          }
        }}
      >
        {clause.text.slice(s.start, s.end)}
      </mark>,
    )
    at = s.end
  }
  if (at < clause.text.length) out.push(clause.text.slice(at))
  return out
}

export const DocumentView = memo(function DocumentView({
  clauses,
  findings,
  visible,
  activeId,
  onPick,
  titleOf = (f) => f.title,
}: {
  clauses: Clause[]
  findings: Finding[]
  visible: Set<Severity>
  activeId: string | null
  onPick: (findingId: string) => void
  /** The finding's title in the reader's language. */
  titleOf?: (f: Finding) => string
}) {
  const { t } = useT()
  return (
    <div className="doc">
      {clauses.map((c) => {
        const own = findings.filter((f) => f.clauseId === c.id && visible.has(f.severity))
        const worst = own.reduce<Severity | null>((w, f) => (w === null || RANK[f.severity] < RANK[w] ? f.severity : w), null)
        const spans = spansFor(c, own)
        return (
          <section key={c.id} id={`clause-${c.id}`} className={`clause ${worst ? `clause--${worst}` : ''}`} aria-label={t('Clause {n}', { n: c.label.replace(/\.$/, '') })}>
            <div className="clause__margin">
              <span className={`clause__label ${c.label.length > 4 ? 'clause__label--word' : ''}`}>{c.label}</span>
              {c.topics[0] && <span className="clause__topic">{t(TOPIC_LABEL[c.topics[0]])}</span>}
            </div>
            <p className="clause__text">
              {renderText(c, spans, activeId, onPick, titleOf)}
              {own
                .filter((f) => !spans.some((s) => s.finding.id === f.id))
                .map((f) => (
                  <button key={f.id} type="button" className={`pin pin--${f.severity} ${activeId === f.id ? 'is-active' : ''}`} onClick={() => onPick(f.id)} aria-label={titleOf(f)}>
                    {titleOf(f)}
                  </button>
                ))}
            </p>
          </section>
        )
      })}
    </div>
  )
})
