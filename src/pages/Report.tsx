import { motion } from 'motion/react'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { AskPanel } from '../components/AskPanel'
import { ContributeSheet } from '../components/ContributeSheet'
import { DocumentView } from '../components/DocumentView'
import { FindingItem } from '../components/FindingItem'
import { copyText } from '../lib/contexts'
import { Icon } from '../components/Icon'
import { Segmented } from '../components/Segmented'
import { StampPaper } from '../components/StampPaper'
import { useToast } from '../lib/contexts'
import { analyze } from '../engine/analyze'
import { formatINR, formatMonths } from '../engine/numbers'
import { STATES, type Finding, type Report, type Severity, type StateCode } from '../engine/types'
import { letterFor } from '../lib/answer'
import { reportStore, useReport } from '../lib/reports'
import { useSettings } from '../lib/contexts'

const VERDICT: Record<Report['verdict'], { word: string; line: string }> = {
  negotiate: { word: 'Fix first', line: 'Some terms are likely unlawful or unenforceable. Get them changed before you sign.' },
  review: { word: 'Negotiate', line: 'Nothing looks unlawful, but several terms lean the landlord’s way.' },
  fair: { word: 'Broadly fair', line: 'No serious problems in the terms Kiraya checks.' },
}

const FILTERS: Array<{ id: 'all' | Severity; label: string }> = [
  { id: 'all', label: 'All' },
  { id: 'red', label: 'Fix' },
  { id: 'amber', label: 'Negotiate' },
  { id: 'green', label: 'Fair' },
]

function serialFor(r: Report) {
  let h = 0
  for (const ch of r.id) h = (h * 31 + ch.charCodeAt(0)) >>> 0
  return `IN-${r.state} ${r.createdAt.slice(0, 4)} ${String(h % 10000).padStart(4, '0')} ${String((h >>> 8) % 10000).padStart(4, '0')}`
}

function Terms({ r }: { r: Report }) {
  const f = r.facts
  const days = (d: number | null) => (d === null ? null : d % 30 === 0 && d >= 30 ? formatMonths(d / 30) : `${Math.round(d)} days`)
  const depositTone = f.depositMonths === null ? '' : f.depositMonths <= 2 ? 'ok' : 'warn'
  return (
    <dl className="terms">
      <div className="terms__item">
        <dt>Rent</dt>
        <dd className={f.monthlyRent ? 'num' : 'terms__none'}>{f.monthlyRent ? `${formatINR(f.monthlyRent)} a month` : 'Not found'}</dd>
      </div>
      <div className="terms__item">
        <dt>Deposit</dt>
        <dd className={f.deposit || f.depositMonths ? 'num' : 'terms__none'}>
          {f.deposit ? formatINR(f.deposit) : f.depositMonths ? formatMonths(f.depositMonths) : 'Not found'}
          {f.depositMonths !== null && (
            <span className={`gauge gauge--${depositTone}`}>
              <span className="gauge__track" aria-hidden="true">
                <span className="gauge__fill" style={{ ['--w' as string]: Math.min(1, f.depositMonths / 10) }} />
                <span className="gauge__mark" style={{ ['--at' as string]: 0.2 }} />
              </span>
              <span className="gauge__text">{formatMonths(f.depositMonths)} of rent; benchmark 2</span>
            </span>
          )}
        </dd>
      </div>
      <div className="terms__item">
        <dt>Term</dt>
        <dd className={f.termMonths ? 'num' : 'terms__none'}>
          {f.termMonths ? formatMonths(f.termMonths) : 'Not found'}
          {f.lockInMonths && <span className="terms__sub">Lock-in {formatMonths(f.lockInMonths)}</span>}
        </dd>
      </div>
      <div className="terms__item">
        <dt>Notice</dt>
        <dd className={f.tenantNoticeDays || f.landlordNoticeDays ? 'num' : 'terms__none'}>
          {f.tenantNoticeDays || f.landlordNoticeDays ? <>You {days(f.tenantNoticeDays) ?? '?'}, landlord {days(f.landlordNoticeDays) ?? '?'}</> : 'Not found'}
        </dd>
      </div>
      <div className="terms__item">
        <dt>Rent increase</dt>
        <dd className={f.escalationPct ? 'num' : 'terms__none'}>{f.escalationPct ? `${f.escalationPct}% every ${formatMonths(f.escalationEveryMonths ?? 12)}` : 'Not found'}</dd>
      </div>
    </dl>
  )
}

export default function ReportPage() {
  const { id } = useParams()
  const report = useReport(id)
  const navigate = useNavigate()
  const toast = useToast()
  const { settings } = useSettings()
  const [filter, setFilter] = useState<'all' | Severity>('all')
  const [active, setActive] = useState<string | null>(null)
  const [tab, setTab] = useState<'findings' | 'ask'>('findings')
  const [view, setView] = useState<'doc' | 'findings' | 'ask'>('findings')
  const [rerunning, setRerunning] = useState(false)
  const [printing, setPrinting] = useState(false)
  const [contributing, setContributing] = useState(false)
  const itemRefs = useRef(new Map<string, HTMLLIElement>())
  const [lastId, setLastId] = useState<string | null>(null)

  // Open the first serious finding when a new report arrives.
  if (report && report.id !== lastId) {
    setLastId(report.id)
    setActive((report.findings.find((f) => f.severity === 'red') ?? report.findings[0])?.id ?? null)
  }

  useEffect(() => {
    const before = () => setPrinting(true)
    const after = () => setPrinting(false)
    window.addEventListener('beforeprint', before)
    window.addEventListener('afterprint', after)
    return () => {
      window.removeEventListener('beforeprint', before)
      window.removeEventListener('afterprint', after)
    }
  }, [])

  const visible = useMemo(() => {
    const base: Severity[] = settings.showFair ? ['red', 'amber', 'green', 'info'] : ['red', 'amber']
    return new Set<Severity>(filter === 'all' ? base : filter === 'green' ? ['green', 'info'] : [filter])
  }, [filter, settings.showFair])

  const shown = useMemo(() => report?.findings.filter((f) => visible.has(f.severity)) ?? [], [report, visible])

  const pick = useCallback(
    (fid: string, from: 'doc' | 'rail') => {
      setActive(fid)
      setTab('findings')
      const f = report?.findings.find((x) => x.id === fid)
      if (!f) return
      if (!visible.has(f.severity)) setFilter('all')
      if (from === 'doc') setView('findings')
      requestAnimationFrame(() => {
        const smooth = document.documentElement.dataset.motion !== 'reduce'
        if (from === 'rail' && f.clauseId) {
          const el = document.getElementById(`clause-${f.clauseId}`)
          if (el && el.offsetParent !== null) {
            el.scrollIntoView({ behavior: smooth ? 'smooth' : 'auto', block: 'center' })
            el.classList.remove('is-flash')
            void el.offsetWidth
            el.classList.add('is-flash')
          }
        }
        if (from === 'doc') itemRefs.current.get(fid)?.scrollIntoView({ behavior: smooth ? 'smooth' : 'auto', block: 'nearest' })
      })
    },
    [report, visible],
  )

  // J and K step through the findings, as in a mail client.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement
      if (t.closest('input, textarea, select, [contenteditable]') || e.metaKey || e.ctrlKey || e.altKey) return
      if (e.key !== 'j' && e.key !== 'k') return
      if (!shown.length) return
      const i = shown.findIndex((f) => f.id === active)
      const next = e.key === 'j' ? Math.min(shown.length - 1, i + 1) : Math.max(0, i - 1)
      pick(shown[next].id, 'rail')
      itemRefs.current.get(shown[next].id)?.querySelector<HTMLElement>('.finding__head')?.focus({ preventScroll: true })
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [shown, active, pick])

  if (!report) {
    return (
      <div className="container empty-state">
        <h1>That report is not in this browser.</h1>
        <p className="lead">Reports are kept only on the device that made them. Check the agreement again to rebuild it.</p>
        <Link className="btn btn--primary" to="/">Check an agreement</Link>
      </div>
    )
  }

  const changeState = async (s: StateCode) => {
    if (s === report.state) return
    setRerunning(true)
    const next = await analyze({ text: report.text, title: report.title, state: s })
    reportStore.put({ ...next, id: report.id, createdAt: report.createdAt })
    setRerunning(false)
    toast(`Re-checked under ${STATES[s].name} law`)
  }

  const label = (f: Finding) => report.clauses.find((c) => c.id === f.clauseId)?.label ?? null
  const v = VERDICT[report.verdict]
  const asks = report.findings.filter((f) => (f.severity === 'red' || f.severity === 'amber') && f.ask).length
  const total = report.counts.red + report.counts.amber + report.counts.green || 1
  const countFor = (s: 'all' | Severity) =>
    s === 'all' ? report.findings.filter((f) => settings.showFair || f.severity === 'red' || f.severity === 'amber').length : s === 'green' ? report.counts.green + report.counts.info : report.counts[s]
  const created = new Intl.DateTimeFormat('en-IN', { day: 'numeric', month: 'short', year: 'numeric' }).format(new Date(report.createdAt))

  const downloadLetter = () => {
    const blob = new Blob([letterFor(report)], { type: 'text/plain;charset=utf-8' })
    const a = document.createElement('a')
    a.href = URL.createObjectURL(blob)
    a.download = `${report.title.replace(/[^\w\s-]/g, '').trim().replace(/\s+/g, '-').toLowerCase() || 'agreement'}-request-letter.txt`
    a.click()
    setTimeout(() => URL.revokeObjectURL(a.href), 1000)
  }

  return (
    <div className={`report view-${view}`}>
      <header className="report__head container">
        <div className="report__intro">
          <Link to="/history" className="back"><Icon name="back" size={16} /> All reports</Link>
          <h1 className="report__title">{report.title}</h1>
          <div className="report__meta">
            <label className="state-select">
              <span className="state-select__label">Law of</span>
              <select value={report.state} onChange={(e) => void changeState(e.target.value as StateCode)} disabled={rerunning} aria-describedby="state-source">
                {(Object.keys(STATES) as StateCode[]).map((s) => <option key={s} value={s}>{STATES[s].name}</option>)}
              </select>
            </label>
            <span id="state-source" className="report__source">
              {rerunning ? 'Re-checking…' : report.stateSource === 'detected' && report.facts.stateEvidence ? `Detected from “${report.facts.stateEvidence}”` : 'Chosen by you'}
            </span>
            <span className="report__source">{report.clauses.length} clauses, checked {created}</span>
          </div>
        </div>

        <div className="verdict">
          <motion.p
            className={`stamp stamp--${report.verdict}`}
            initial={{ scale: 1.5, opacity: 0, rotate: -12 }}
            animate={{ scale: 1, opacity: 1, rotate: -4 }}
            transition={{ type: 'spring', stiffness: 460, damping: 20, delay: 0.12 }}
          >
            {v.word}
          </motion.p>
          <p className="verdict__line">{v.line}</p>
          <div className="riskbar" role="img" aria-label={`${report.counts.red} to fix, ${report.counts.amber} to negotiate, ${report.counts.green} fair`}>
            {(['red', 'amber', 'green'] as const).map((s) =>
              report.counts[s] ? (
                <motion.span
                  key={s}
                  className={`riskbar__seg riskbar__seg--${s}`}
                  style={{ flexGrow: report.counts[s] / total }}
                  initial={{ scaleX: 0 }}
                  animate={{ scaleX: 1 }}
                  transition={{ duration: 0.6, delay: 0.3, ease: [0.16, 1, 0.3, 1] }}
                />
              ) : null,
            )}
          </div>
          <dl className="tally">
            <div className="tally__item tally__item--red"><dd className="num">{report.counts.red}</dd><dt>to fix</dt></div>
            <div className="tally__item tally__item--amber"><dd className="num">{report.counts.amber}</dd><dt>to negotiate</dt></div>
            <div className="tally__item tally__item--green"><dd className="num">{report.counts.green}</dd><dt>fair</dt></div>
          </dl>
        </div>
        <Terms r={report} />
        <div className="report__toolbar">
          <button
            type="button"
            className="btn btn--secondary btn--sm"
            disabled={!asks}
            onClick={async () => toast((await copyText(letterFor(report))) ? 'Request letter copied' : 'Could not copy the letter', 'ok')}
          >
            <Icon name="copy" size={16} /> Copy request letter
          </button>
          <button type="button" className="btn btn--secondary btn--sm" disabled={!asks} onClick={downloadLetter}>
            <Icon name="file" size={16} /> Download letter
          </button>
          <button type="button" className="btn btn--secondary btn--sm" onClick={() => window.print()}>
            <Icon name="print" size={16} /> Print or save PDF
          </button>
          <button type="button" className="btn btn--quiet btn--sm" onClick={() => setContributing(true)}>
            <Icon name="chart" size={16} /> Contribute to the benchmark
          </button>
        </div>
      </header>

      <div className="container view-switch">
        <Segmented<'doc' | 'findings' | 'ask'>
          label="Show"
          value={view}
          onChange={(next) => {
            setView(next)
            if (next !== 'doc') setTab(next === 'ask' ? 'ask' : 'findings')
          }}
          options={[{ value: 'findings', label: `Findings ${shown.length}` }, { value: 'doc', label: 'Agreement' }, { value: 'ask', label: 'Ask' }]}
        />
      </div>

      <div className="report__body container">
        <div className="report__doc">
          <StampPaper serial={serialFor(report)} state={STATES[report.state].name}>
            <DocumentView clauses={report.clauses} findings={report.findings} visible={visible} activeId={active} onPick={(fid) => pick(fid, 'doc')} />
          </StampPaper>
        </div>

        <aside className="rail" aria-label="Findings">
          <div className="rail__inner">
            <div className="tabs" role="tablist" aria-label="Report panels">
              <button type="button" role="tab" id="tab-findings" aria-selected={tab === 'findings'} aria-controls="panel-findings" className="tabs__tab" onClick={() => setTab('findings')}>
                Findings <span className="num tabs__count">{shown.length}</span>
              </button>
              <button type="button" role="tab" id="tab-ask" aria-selected={tab === 'ask'} aria-controls="panel-ask" className="tabs__tab" onClick={() => setTab('ask')}>
                Ask about it
              </button>
            </div>

            <div id="panel-findings" role="tabpanel" aria-labelledby="tab-findings" className="panel panel--findings" hidden={tab !== 'findings' && !printing}>
              <div className="filters" role="group" aria-label="Filter findings">
                {FILTERS.filter((f) => settings.showFair || f.id !== 'green').map((f) => (
                  <button key={f.id} type="button" className="chip" aria-pressed={filter === f.id} onClick={() => setFilter(f.id)}>
                    {f.label} <span className="chip__n num">{countFor(f.id)}</span>
                  </button>
                ))}
              </div>
              {shown.length ? (
                <motion.ul key={filter} className="findings" initial="hidden" animate="show" variants={{ show: { transition: { staggerChildren: 0.035 } } }}>
                  {shown.map((f) => (
                    <FindingItem
                      key={f.id}
                      ref={(el) => {
                        if (el) itemRefs.current.set(f.id, el)
                        else itemRefs.current.delete(f.id)
                      }}
                      report={report}
                      finding={f}
                      related={report.related[f.id] ?? []}
                      active={printing || active === f.id}
                      clauseLabel={label(f)}
                      onSelect={() => (active === f.id ? setActive(null) : pick(f.id, 'rail'))}
                    />
                  ))}
                </motion.ul>
              ) : (
                <p className="rail__empty">{filter === 'red' ? 'Nothing that needs fixing before you sign.' : 'No findings in this group.'}</p>
              )}
              <p className="rail__note">
                <kbd className="kbd">J</kbd> <kbd className="kbd">K</kbd> move between findings. A clause with no flag has not been approved; it simply raised nothing Kiraya tests.
              </p>
            </div>

            <div id="panel-ask" role="tabpanel" aria-labelledby="tab-ask" className="panel panel--ask" hidden={tab !== 'ask'}>
              <AskPanel report={report} />
            </div>
          </div>
        </aside>
      </div>

      <div className="container report__foot">
        <button
          type="button"
          className="btn btn--quiet btn--sm"
          onClick={() => {
            reportStore.remove(report.id)
            toast('Report deleted')
            navigate('/history')
          }}
        >
          <Icon name="trash" size={16} /> Delete this report
        </button>
      </div>
      <ContributeSheet report={report} open={contributing} onClose={() => setContributing(false)} />
    </div>
  )
}
