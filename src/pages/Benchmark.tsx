import { motion } from 'motion/react'
import bench from '../data/benchmark.json'
import { usePageMeta } from '../lib/meta'
import { useT } from '../i18n'

type Sev = 'red' | 'amber' | 'green' | 'none'
const SEVS: Sev[] = ['red', 'amber', 'green', 'none']
const SEV_NAME: Record<Sev, string> = { red: 'Fix', amber: 'Negotiate', green: 'Fair', none: 'No flag' }
const MODE_NAME: Record<string, string> = { bm25: 'Keywords (BM25)', dense: 'Meaning (MiniLM)', hybrid: 'Hybrid, rank-fused' }

interface Split {
  n: number
  topicAccuracy: number
  severityAccuracy: number
  macroF1: number
  citationHitRate: number
  redRecall: number
  redPrecision: number
  attentionRecall: number
  attentionPrecision: number
  confusion: Record<Sev, Record<Sev, number>>
  errors: Array<{ id: string; text: string; gold: string; got: string }>
}

function Confusion({ s }: { s: Split }) {
  const max = Math.max(1, ...SEVS.flatMap((g) => SEVS.map((p) => s.confusion[g][p])))
  return (
    <div className="table-wrap">
      <table className="confusion">
        <caption className="label">Rules on the held-out set: expected (rows) against predicted (columns)</caption>
        <thead>
          <tr><th scope="col"><span className="visually-hidden">Expected</span></th>{SEVS.map((p) => <th key={p} scope="col">{SEV_NAME[p]}</th>)}</tr>
        </thead>
        <tbody>
          {SEVS.map((g) => (
            <tr key={g}>
              <th scope="row">{SEV_NAME[g]}</th>
              {SEVS.map((p) => {
                const n = s.confusion[g][p]
                return <td key={p} className={`num ${g === p ? 'is-diag' : n ? 'is-off' : ''} ${g === p && n / max > 0.45 ? 'is-strong' : ''}`} style={{ ['--w' as string]: n / max }}>{n || ''}</td>
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

function SystemRow({ name, s, best }: { name: string; s: Split; best?: boolean }) {
  return (
    <tr className={best ? 'is-best' : undefined}>
      <th scope="row">{name}</th>
      <td className="num">{s.severityAccuracy}%</td>
      <td className="num">{s.macroF1}%</td>
      <td className="num">{s.redPrecision}%</td>
      <td className="num">{s.redRecall}%</td>
      <td className="num">{s.attentionPrecision}%</td>
      <td className="num">{s.attentionRecall}%</td>
    </tr>
  )
}

const HEAD = (
  <thead>
    <tr>
      <th scope="col">System</th>
      <th scope="col" className="num">Risk level</th>
      <th scope="col" className="num">Macro-F1</th>
      <th scope="col" className="num">Red precision</th>
      <th scope="col" className="num">Red recall</th>
      <th scope="col" className="num">Flag precision</th>
      <th scope="col" className="num">Flag recall</th>
    </tr>
  </thead>
)

export default function Benchmark() {
  usePageMeta('Benchmark', 'How accurate Kiraya is: a blind held-out test set, rules against a learned classifier, and retrieval measured three ways. Every miss is listed.')
  const { t, lang } = useT()
  const dev = bench.clauses.dev as Split
  const test = bench.clauses.test as Split
  const cls = bench.classifier as null | { policy: { minConfidence: number; minSimilarity: number }; dev: { knn: Split; ensemble: Split }; test: { knn: Split; ensemble: Split } }
  const modes = bench.retrieval.modes as Record<string, { recallAt3: number; mrr: number; hitAt1: number }>
  const best = Math.max(...Object.values(modes).map((m) => m.recallAt3))

  return (
    <div className="container page">
      {lang === 'hi' && <p className="lang-note" lang="hi">{t('This page is in English: it describes how the system is built and measured.')}</p>}
      <header className="page__head">
        <h1>The benchmark.</h1>
        <p className="lead">
          {dev.n + test.n} hand-labelled clauses and {bench.retrieval.n} legal questions across three states, run by <code>npm run eval</code>.
        </p>
      </header>

      <section className="method-note" aria-label="How the sets were made">
        <div>
          <p className="method-note__h">Dev, {dev.n} clauses</p>
          <p>The rules were written and tuned here. It includes the first held-out set, moved into dev once its errors had been looked at.</p>
        </div>
        <div>
          <p className="method-note__h">Held out, {test.n} clauses</p>
          <p>Written after that, before any further rule change, and never used for tuning. One label was corrected after review, and the file says why.</p>
        </div>
        <div>
          <p className="method-note__h">The honest caveat</p>
          <p>One person wrote the rules and both sets. Real agreements are messier; expect lower numbers on them, and report wrong flags from any report.</p>
        </div>
      </section>

      <section className="bench-section" aria-labelledby="b-systems">
        <h2 id="b-systems" className="bench-h">Rules, a learned classifier, or both</h2>
        <hr className="rule--double" />
        <div className="table-wrap">
          <table className="data">
            <caption className="label">Held-out set, {test.n} clauses. “Flag” means red or amber.</caption>
            {HEAD}
            <tbody>
              <SystemRow name="Rules" s={test} best />
              {cls && <SystemRow name="kNN on MiniLM embeddings" s={cls.test.knn} />}
              {cls && <SystemRow name="Ensemble: rules, then kNN" s={cls.test.ensemble} />}
            </tbody>
          </table>
        </div>
        {cls && (
          <p className="bench-note">
            The learned classifier votes with the {dev.n} labelled dev clauses nearest in meaning. With so few examples it is right {cls.test.knn.severityAccuracy}% of the time, against {test.severityAccuracy}% for the rules, and letting it add amber flags where the rules are silent (thresholds chosen on dev: confidence ≥ {cls.policy.minConfidence}, similarity ≥ {cls.policy.minSimilarity}) cost {Math.round((test.severityAccuracy - cls.test.ensemble.severityAccuracy) * 10) / 10} points. So the app keeps rules in charge. A learned model earns its place once real labelled agreements exist; the wrong-flag reports in every report are how they will.
          </p>
        )}
        <Confusion s={test} />
        <details className="bench-more">
          <summary>Dev-set results</summary>
          <div className="table-wrap">
            <table className="data">
              <caption className="label">Dev set, {dev.n} clauses. The kNN rows are leave-one-out.</caption>
              {HEAD}
              <tbody>
                <SystemRow name="Rules" s={dev} />
                {cls && <SystemRow name="kNN on MiniLM embeddings" s={cls.dev.knn} />}
                {cls && <SystemRow name="Ensemble: rules, then kNN" s={cls.dev.ensemble} />}
              </tbody>
            </table>
          </div>
        </details>
        <p className="bench-note">
          Topic right on the held-out set: {test.topicAccuracy}%. The expected section among a flag’s citations: {test.citationHitRate}%.
        </p>
      </section>

      <section className="bench-section" aria-labelledby="b-real">
        <h2 id="b-real" className="bench-h">Real agreements</h2>
        <hr className="rule--double" />
        {bench.clauses.real ? (
          <div className="table-wrap">
            <table className="data">
              <caption className="label">Clauses from real, anonymised agreements, labelled by the people who contributed them.</caption>
              {HEAD}
              <tbody>
                <SystemRow name="Rules" s={bench.clauses.real as Split} best />
              </tbody>
            </table>
          </div>
        ) : (
          <div className="real-empty">
            <p className="real-empty__n num">0</p>
            <p>
              No real agreements yet. This is the number that matters most, and it can only come from people checking their own. Open any report, choose <strong>Contribute to the benchmark</strong>, correct the labels, and submit. Names, addresses and ID numbers are removed on your device first.
            </p>
          </div>
        )}
      </section>

      <section className="bench-section" aria-labelledby="b-retrieval">
        <h2 id="b-retrieval" className="bench-h">Retrieval</h2>
        <hr className="rule--double" />
        <div className="bars" aria-label="Recall at 3 by retrieval mode">
          {Object.entries(modes).map(([m, r]) => (
            <div key={m} className="bars__row">
              <span className="bars__name">{MODE_NAME[m] ?? m}</span>
              <span className="bars__track">
                <motion.span className={`bars__fill ${r.recallAt3 === best ? 'is-best' : ''}`} initial={{ scaleX: 0 }} whileInView={{ scaleX: r.recallAt3 / 100 }} viewport={{ once: true }} transition={{ duration: 0.8, ease: [0.16, 1, 0.3, 1] }} />
              </span>
              <span className="bars__n num">{r.recallAt3}%</span>
            </div>
          ))}
        </div>
        <div className="table-wrap">
          <table className="data">
            <thead><tr><th scope="col">Mode</th><th scope="col" className="num">Recall@3</th><th scope="col" className="num">MRR@10</th><th scope="col" className="num">Hit@1</th></tr></thead>
            <tbody>
              {Object.entries(modes).map(([m, r]) => (
                <tr key={m} className={r.recallAt3 === best ? 'is-best' : undefined}><th scope="row">{MODE_NAME[m] ?? m}</th><td className="num">{r.recallAt3}%</td><td className="num">{r.mrr}</td><td className="num">{r.hitAt1}%</td></tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="bench-note">
          Every question is filtered to central law, the Model Act and its own state before ranking. Keywords alone miss paraphrases; meaning alone misses exact legal terms; reciprocal rank fusion of both, plus the clause topic, beats either.
        </p>
      </section>

      <section className="bench-section" aria-labelledby="b-errors">
        <h2 id="b-errors" className="bench-h">Every held-out miss</h2>
        <hr className="rule--double" />
        {test.errors.length ? (
          <ul className="errors">
            {test.errors.map((e) => (
              <li key={e.id} className="error">
                <p className="error__text">{e.text}</p>
                <p className="error__meta"><span className="num">{e.id}</span> expected {e.gold.replace('/', ', ')}; got {e.got.replace('/', ', ')}</p>
              </li>
            ))}
          </ul>
        ) : <p>No errors on the held-out set.</p>}
      </section>

      <p className="page__note">Generated {bench.generatedAt}. The clauses were written for the benchmark, not taken from real agreements.</p>
    </div>
  )
}
