import { motion } from 'motion/react'
import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import bench from '../data/benchmark.json'
import { analyzeClause, analyzeSync } from '../engine/analyze'
import { STATES, TOPIC_LABEL, type Jurisdiction, type StateCode, type Topic } from '../engine/types'
import { HeroDemo } from '../components/HeroDemo'
import { Icon } from '../components/Icon'
import { CiteChip } from '../components/LawDrawer'
import { Segmented } from '../components/Segmented'
import { StampPaper } from '../components/StampPaper'
import { STATUTES } from '../kb/statutes'
import { useAnalyzer } from '../lib/contexts'
import { useT } from '../i18n'
import { findingText } from '../i18n/findings'
import { provisionTitle } from '../i18n/provisions'
import type { Report } from '../engine/types'
import { SAMPLES } from '../samples'
import { usePageMeta } from '../lib/meta'

const SPECIMEN = 'The Tenant waives all rights to approach any court, police or authority in respect of any dispute arising out of this agreement.'

const COLUMNS: Array<{ j: Jurisdiction; label: string }> = [
  { j: 'IN', label: 'Central' },
  { j: 'MH', label: 'Maharashtra' },
  { j: 'KA', label: 'Karnataka' },
  { j: 'DL', label: 'Delhi' },
  { j: 'MODEL', label: 'Model Act' },
]
const ROWS: Topic[] = ['deposit', 'refund', 'notice', 'escalation', 'registration', 'stamp', 'maintenance', 'entry', 'essential', 'eviction', 'holdover', 'penalty', 'remedies', 'applicability']

const STEPS = [
  { n: '01', name: 'Read', body: 'Text PDFs, scans, phone photos and Word files are read in your browser. OCR included.', artefact: 'pdf.js, Tesseract' },
  { n: '02', name: 'Split', body: 'Clauses are found by number, heading or ordinal, with exact positions for highlighting.', artefact: 'start and end offsets' },
  { n: '03', name: 'Check', body: 'Deterministic rules test each clause against the law of your state. Same input, same answer.', artefact: '18 rules' },
  { n: '04', name: 'Cite', body: 'Hybrid retrieval finds the provisions behind every flag, never from another state.', artefact: 'BM25 + MiniLM' },
]

const FAQ = [
  { q: 'Is this legal advice?', a: 'No. Kiraya gives legal information: what the law says and where your agreement departs from it. For a disputed or high-value tenancy, take the report to a lawyer.' },
  { q: 'Does my agreement get uploaded anywhere?', a: 'No. Reading, checking and retrieval all run in your browser. The optional AI answers run on your own device too.' },
  { q: 'Which states does it cover?', a: 'Maharashtra, Karnataka and Delhi, plus central law that applies everywhere: the Transfer of Property Act, Registration Act, Contract Act and Stamp Act. The Model Tenancy Act is used as a fairness benchmark, not as binding law.' },
  { q: 'How accurate is it?', a: 'On {n} clauses written after the rules were frozen, it gets the risk level right {p}% of the time. The same person wrote the rules and the test, so expect less on real agreements; every miss is listed on the benchmark page.' },
  { q: 'What does it cost?', a: 'Nothing. There is no account, no server and no paid API behind it. It is open source under the MIT licence.' },
]

export default function Home() {
  usePageMeta(null, 'Check an Indian rent agreement clause by clause against the tenancy law of Maharashtra, Karnataka or Delhi, with every flag tied to a cited section. Free, and nothing is uploaded.')
  const analyzer = useAnalyzer()
  const { t, lang } = useT()
  const tr = t
  const specimen = useMemo(() => analyzeClause(SPECIMEN, 'DL'), [])
  const flag = specimen.findings[0]
  const flagText = findingText(flag, { state: 'DL', facts: {} } as unknown as Report, lang)
  const [cell, setCell] = useState<{ topic: Topic; j: Jurisdiction } | null>({ topic: 'essential', j: 'MH' })
  const sampleCounts = useMemo(() => Object.fromEntries(SAMPLES.map((s) => [s.id, analyzeSync({ text: s.text }).counts])), [])

  const cellChunks = cell ? STATUTES.filter((c) => c.jurisdiction === cell.j && c.topics.includes(cell.topic)) : []
  const test = bench.clauses.test
  const r = bench.retrieval.modes as Record<string, { recallAt3: number; mrr: number; hitAt1: number }>
  const [before, after] = flag?.quote ? SPECIMEN.split(flag.quote) : [SPECIMEN, '']
  const maxCell = Math.max(...ROWS.flatMap((t) => COLUMNS.map((c) => STATUTES.filter((x) => x.jurisdiction === c.j && x.topics.includes(t)).length)))

  return (
    <>
      <section className="hero" aria-labelledby="hero-title">
        <div className="container hero__grid">
          <div className="hero__copy">
            <h1 id="hero-title">{t('Read the rent agreement before you sign.')}</h1>
            <p className="lead">{t('Every clause checked against your state’s tenancy law, with the section cited.')}</p>
            <div className="hero__actions">
              <button type="button" className="btn btn--primary btn--lg" onClick={analyzer.pickFile}>
                <Icon name="upload" size={18} /> {t('Check your agreement')}
              </button>
              <button type="button" className="btn btn--secondary btn--lg" onClick={analyzer.openPaste}>{t('Paste text')}</button>
            </div>
            <Segmented<StateCode | 'auto'>
              label={t('Property is in')}
              value={analyzer.state}
              onChange={analyzer.setState}
              options={[{ value: 'auto', label: t('Detect') }, ...(Object.keys(STATES) as StateCode[]).map((s) => ({ value: s, label: t(STATES[s].name) }))]}
            />
            <ul className="assurances">
              <li><Icon name="shield" size={16} /> {t('Never uploaded')}</li>
              <li><Icon name="scale" size={16} /> {t('Sections cited')}</li>
              <li><Icon name="check" size={16} /> {t('Free, no sign-up')}</li>
            </ul>
          </div>
          <div className="hero__demo">
            <HeroDemo />
          </div>
        </div>
      </section>

      <section className="section container" aria-labelledby="steps-title">
        <div className="section__head">
          <h2 id="steps-title">{t('From scanned stamp paper to cited sections.')}</h2>
          <p className="section__sub">{t('Rules decide the verdict. Retrieval explains it. A language model only answers questions.')}</p>
        </div>
        <ol className="flow">
          {STEPS.map((s, i) => (
            <motion.li
              key={s.n}
              className="flow__step"
              initial={{ opacity: 0, y: 14 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, margin: '-60px' }}
              transition={{ duration: 0.5, delay: i * 0.08, ease: [0.16, 1, 0.3, 1] }}
            >
              <span className="flow__n num">{s.n}</span>
              <h3 className="flow__name">{t(s.name)}</h3>
              <p className="flow__body">{t(s.body)}</p>
              <p className="flow__artefact">{s.artefact}</p>
            </motion.li>
          ))}
        </ol>
      </section>

      <section className="specimen" aria-labelledby="specimen-title">
        <div className="container specimen__grid">
          <div className="specimen__head">
            <h2 id="specimen-title">{t('One clause, read the way a lawyer would.')}</h2>
            <p className="section__sub">{t('Clause 9 of the Delhi sample. Section 28 of the Contract Act makes it void to that extent.')}</p>
          </div>
          <figure className="specimen__plate">
            <blockquote className="specimen__clause">
              <span className="guide-line guide-line--cap" aria-hidden="true" />
              {before}
              {flag?.quote && <mark className="hl hl--red">{flag.quote}</mark>}
              {after}
              <span className="guide-line guide-line--base" aria-hidden="true" />
            </blockquote>
            {flag && (
              <figcaption className="specimen__note">
                <span className={`sev sev--${flag.severity}`}>{t('Fix before signing')}</span>
                <p className="specimen__flag">{flagText.title}</p>
                <p className="specimen__detail">{flagText.detail}</p>
                <div className="cites">{flag.citations.map((c) => <CiteChip key={c} id={c} />)}</div>
              </figcaption>
            )}
          </figure>
        </div>
      </section>

      <section className="section container" aria-labelledby="coverage-title">
        <div className="section__head">
          <h2 id="coverage-title">{t('Retrieval stays inside your state.')}</h2>
          <p className="section__sub">
            {t('A Delhi agreement is never answered with a Maharashtra section. {n} provisions, each paraphrased, linked to its section and marked by how it was checked.', { n: STATUTES.length })}
          </p>
        </div>
        <div className="matrix-wrap">
          <div className="matrix" role="grid" aria-label="Knowledge base coverage by topic and jurisdiction">
            <div className="matrix__row matrix__row--head" role="row">
              <span role="columnheader" className="matrix__corner">{t('Topic')}</span>
              {COLUMNS.map((c) => <span key={c.j} role="columnheader" className="matrix__col">{t(c.label)}</span>)}
            </div>
            {ROWS.map((t) => (
              <div key={t} className="matrix__row" role="row">
                <span role="rowheader" className="matrix__topic">{tr(TOPIC_LABEL[t])}</span>
                {COLUMNS.map((c) => {
                  const n = STATUTES.filter((x) => x.jurisdiction === c.j && x.topics.includes(t)).length
                  const active = cell?.topic === t && cell.j === c.j
                  return (
                    <button
                      key={c.j}
                      type="button"
                      role="gridcell"
                      className={`matrix__cell ${n ? 'has' : ''} ${active ? 'is-active' : ''}`}
                      style={{ ['--w' as string]: n / maxCell }}
                      aria-label={`${tr(TOPIC_LABEL[t])}, ${tr(c.label)}: ${n}`}
                      aria-selected={active}
                      onClick={() => setCell({ topic: t, j: c.j })}
                      onMouseEnter={() => setCell({ topic: t, j: c.j })}
                      onFocus={() => setCell({ topic: t, j: c.j })}
                    >
                      {n > 0 ? <span className="num">{n}</span> : null}
                    </button>
                  )
                })}
              </div>
            ))}
          </div>
          <aside className="matrix__aside" aria-live="polite">
            {cell && (
              <>
                <p className="matrix__aside-h">{t(TOPIC_LABEL[cell.topic])}, {t(COLUMNS.find((c) => c.j === cell.j)?.label ?? '')}</p>
                {cellChunks.length ? (
                  <ul className="matrix__list">
                    {cellChunks.map((c) => (
                      <li key={c.id}><CiteChip id={c.id} /> <span>{provisionTitle(c, lang)}</span></li>
                    ))}
                  </ul>
                ) : (
                  <p className="muted">{t('No provision of its own here; central law applies.')}</p>
                )}
              </>
            )}
          </aside>
        </div>
      </section>

      <section className="band" aria-labelledby="measured-title">
        <div className="container measured">
          <div className="section__head section__head--band">
            <h2 id="measured-title">{t('Measured on clauses it never saw.')}</h2>
            <p className="section__sub">
              {t('{n} clauses written after the rules were frozen, plus {q} legal questions.', { n: test.n, q: bench.retrieval.n })} <Link to="/benchmark">{t('The full benchmark, misses included')}</Link>
            </p>
          </div>
          <dl className="figures">
            <div className="figure-item"><dt>{t('Risk level right')}</dt><dd className="figure-item__n num">{test.severityAccuracy}%</dd></div>
            <div className="figure-item"><dt>{t('“Fix first” flags that were real')}</dt><dd className="figure-item__n num">{test.redPrecision}%</dd></div>
            <div className="figure-item"><dt>{t('Right law in the top three')}</dt><dd className="figure-item__n num">{r.hybrid?.recallAt3}%</dd></div>
          </dl>
          <div className="band-bars" aria-label="Recall at 3 by retrieval method">
            {(['bm25', 'dense', 'hybrid'] as const).filter((m) => r[m]).map((m) => (
              <div key={m} className="band-bars__row">
                <span className="band-bars__name">{t(m === 'bm25' ? 'Keywords' : m === 'dense' ? 'Meaning' : 'Hybrid')}</span>
                <span className="band-bars__track">
                  <motion.span className={`band-bars__fill ${m === 'hybrid' ? 'is-best' : ''}`} initial={{ scaleX: 0 }} whileInView={{ scaleX: r[m].recallAt3 / 100 }} viewport={{ once: true }} transition={{ duration: 0.9, ease: [0.16, 1, 0.3, 1] }} />
                </span>
                <span className="band-bars__n num">{r[m].recallAt3}%</span>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section className="section container privacy" aria-labelledby="privacy-title">
        <div className="section__head">
          <h2 id="privacy-title">{t('Your agreement never leaves this tab.')}</h2>
          <p className="section__sub">{t('Rent agreements carry names, addresses and ID numbers. So there is no server to send them to.')}</p>
        </div>
        <table className="data privacy__table">
          <thead><tr><th scope="col">{t('What happens')}</th><th scope="col">{t('Where')}</th></tr></thead>
          <tbody>
            <tr><th scope="row">{t('Reading the file, OCR')}</th><td>{t('Your browser')}</td></tr>
            <tr><th scope="row">{t('Clause checks and citations')}</th><td>{t('Your browser')}</td></tr>
            <tr><th scope="row">{t('Semantic search model')}</th><td>{t('Your device, downloaded once')}</td></tr>
            <tr><th scope="row">{t('AI answers')}</th><td>{t('Your device’s GPU, or none at all in Instant mode')}</td></tr>
            <tr><th scope="row">{t('Saved reports')}</th><td>{t('This browser’s storage, deletable any time')}</td></tr>
          </tbody>
        </table>
      </section>

      <section className="section container" aria-labelledby="samples-title">
        <div className="section__head">
          <h2 id="samples-title">{t('No agreement to hand? Open one of these.')}</h2>
          <p className="section__sub">{t('Three fictional agreements, one per state, each with a realistic mix of fair and unfair terms.')}</p>
        </div>
        <ul className="sample-grid">
          {SAMPLES.map((s, i) => {
            const c = sampleCounts[s.id]
            return (
              <li key={s.id}>
                <button type="button" className="sample-card" onClick={() => void analyzer.runSample(s)}>
                  <StampPaper serial={`IN-${s.state} 2026 0${471 + i * 113} ${8820 + i * 37}`} state={t(STATES[s.state].name)} compact>
                    <span className="sample-card__city">{t(s.city)}</span>
                    <span className="sample-card__title">{t(s.title)}</span>
                    <span className="sample-card__kind">{t(s.kind)}</span>
                    <span className="sample-card__counts">
                      <span className="sev sev--red">{t('{n} to fix', { n: c.red })}</span>
                      <span className="sev sev--amber">{t('{n} to negotiate', { n: c.amber })}</span>
                    </span>
                    <span className="sample-card__go">{t('Open the report')} <Icon name="arrow" size={16} /></span>
                  </StampPaper>
                </button>
              </li>
            )
          })}
        </ul>
      </section>

      <section className="section container faq" aria-labelledby="faq-title">
        <div className="section__head">
          <h2 id="faq-title">{t('Questions people ask first.')}</h2>
        </div>
        <div className="faq__list">
          {FAQ.map((f) => (
            <details key={f.q} className="faq__item">
              <summary className="faq__q">
                {t(f.q)}
                <Icon name="chevron" size={18} />
              </summary>
              <p className="faq__a">{t(f.a, { n: bench.clauses.test.n, p: bench.clauses.test.severityAccuracy })}</p>
            </details>
          ))}
        </div>
      </section>

      <section className="cta container" aria-labelledby="cta-title">
        <h2 id="cta-title">{t('Ten minutes now, or a deposit dispute later.')}</h2>
        <div className="cta__actions">
          <button type="button" className="btn btn--primary btn--lg" onClick={analyzer.pickFile}><Icon name="upload" size={18} /> {t('Check your agreement')}</button>
          <p className="cta__hint">{t('Or drop the file anywhere on this page.')}</p>
        </div>
      </section>
    </>
  )
}
