/**
 * Kiraya benchmark runner.
 *
 *   npm run eval                 everything (needs the MiniLM model; downloads once)
 *   npm run eval -- --no-dense   rules and BM25 only
 *
 * Methodology
 *  - dev split: the rules were written and tuned against these clauses. It also includes
 *    the first held-out set (v1), promoted to dev after it was inspected.
 *  - test split (v2): written before any rule change that followed v1, never used for
 *    tuning. Reported as it came out.
 *  - Classifier: k-nearest-neighbour over MiniLM embeddings of the dev clauses. On dev it is
 *    scored leave-one-out; its ensemble thresholds are chosen on dev only.
 *
 * Writes src/data/benchmark.json (rendered in the app) and eval/RESULTS.md.
 */
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { analyzeClause, normalise } from '../src/engine/analyze'
import { primaryTopic } from '../src/engine/classify'
import { ensemble, knnPredict, type EnsemblePolicy, type IndexItem, type KnnResult, type Sev } from '../src/engine/knn'
import { retrieveSync, type RetrievalMode } from '../src/engine/retrieve'
import type { StateCode, Topic } from '../src/engine/types'
import { STATUTES } from '../src/kb/statutes'

interface ClauseItem { id: string; state: StateCode; topic: Topic; severity: Sev; cite: string | null; text: string }
interface QueryItem { id: string; state: StateCode; q: string; relevant: string[] }
interface Prediction { severity: Sev; topic: Topic | null; cites: string[] }

const read = <T>(p: string): T[] =>
  (existsSync(new URL(p, import.meta.url)) ? readFileSync(new URL(p, import.meta.url), 'utf8') : '').split('\n').filter((l) => l.trim()).map((l) => JSON.parse(l) as T)

const SEVS: Sev[] = ['red', 'amber', 'green', 'none']
const pct = (n: number) => Math.round(n * 1000) / 10

function score(items: ClauseItem[], predict: (it: ClauseItem) => Prediction) {
  const confusion = Object.fromEntries(SEVS.map((g) => [g, Object.fromEntries(SEVS.map((p) => [p, 0]))])) as Record<Sev, Record<Sev, number>>
  let topicOk = 0
  let sevOk = 0
  let citeDen = 0
  let citeOk = 0
  let flagged = 0
  let flaggedRight = 0
  const errors: Array<{ id: string; text: string; gold: string; got: string }> = []
  for (const it of items) {
    const p = predict(it)
    const topicHit = p.topic === it.topic
    if (topicHit) topicOk += 1
    if (p.severity === it.severity) sevOk += 1
    confusion[it.severity][p.severity] += 1
    if (it.cite) {
      citeDen += 1
      if (p.cites.includes(it.cite)) citeOk += 1
    }
    // "Needs attention" = red or amber. Useful as a binary view of the same predictions.
    if (p.severity === 'red' || p.severity === 'amber') {
      flagged += 1
      if (it.severity === 'red' || it.severity === 'amber') flaggedRight += 1
    }
    if (p.severity !== it.severity || !topicHit) errors.push({ id: it.id, text: it.text, gold: `${it.severity}/${it.topic}`, got: `${p.severity}/${p.topic ?? '-'}` })
  }
  const perClass = Object.fromEntries(
    SEVS.map((s) => {
      const tp = confusion[s][s]
      const fp = SEVS.reduce((a, g) => a + (g === s ? 0 : confusion[g][s]), 0)
      const fn = SEVS.reduce((a, q) => a + (q === s ? 0 : confusion[s][q]), 0)
      const precision = tp + fp ? tp / (tp + fp) : 1
      const recall = tp + fn ? tp / (tp + fn) : 1
      const f1 = precision + recall ? (2 * precision * recall) / (precision + recall) : 0
      return [s, { precision: pct(precision), recall: pct(recall), f1: pct(f1), support: tp + fn }]
    }),
  ) as Record<Sev, { precision: number; recall: number; f1: number; support: number }>
  const needs = items.filter((i) => i.severity === 'red' || i.severity === 'amber').length
  return {
    n: items.length,
    topicAccuracy: pct(topicOk / items.length),
    severityAccuracy: pct(sevOk / items.length),
    macroF1: pct(SEVS.reduce((a, s) => a + perClass[s].f1, 0) / SEVS.length / 100),
    citationHitRate: pct(citeOk / Math.max(1, citeDen)),
    redRecall: perClass.red.recall,
    redPrecision: perClass.red.precision,
    attentionRecall: pct(flaggedRight / Math.max(1, needs)),
    attentionPrecision: pct(flaggedRight / Math.max(1, flagged)),
    perClass,
    confusion,
    errors,
  }
}

const rulePredict = (it: ClauseItem): Prediction => {
  const r = analyzeClause(it.text, it.state)
  return { severity: (r.severity === 'info' ? 'none' : r.severity) ?? 'none', topic: primaryTopic(normalise(it.text)), cites: r.findings.flatMap((f) => f.citations) }
}

async function retrievalEval(items: QueryItem[], dense: Map<string, Map<string, number>> | null) {
  const modes: RetrievalMode[] = dense ? ['bm25', 'dense', 'hybrid'] : ['bm25', 'hybrid']
  const out: Record<string, { recallAt3: number; mrr: number; hitAt1: number; misses: string[] }> = {}
  for (const mode of modes) {
    let r3 = 0
    let mrr = 0
    let h1 = 0
    const misses: string[] = []
    for (const it of items) {
      const hits = retrieveSync(it.q, { state: it.state, k: 10, mode, dense: dense?.get(it.id) ?? null }).map((h) => h.chunk.id)
      const rel = new Set(it.relevant)
      r3 += hits.slice(0, 3).filter((id) => rel.has(id)).length / rel.size
      const first = hits.findIndex((id) => rel.has(id))
      mrr += first >= 0 ? 1 / (first + 1) : 0
      if (first === 0) h1 += 1
      if (first < 0 || first > 2) misses.push(it.id)
    }
    out[mode] = { recallAt3: pct(r3 / items.length), mrr: Math.round((mrr / items.length) * 1000) / 1000, hitAt1: pct(h1 / items.length), misses }
  }
  return out
}

const dev = read<ClauseItem>('./data/clauses.dev.jsonl')
const test = read<ClauseItem>('./data/clauses.test.jsonl')
// Contributed clauses from real, anonymised agreements. Scored separately and never tuned on.
const real = read<ClauseItem>('./data/clauses.real.jsonl')
const queries = read<QueryItem>('./data/retrieval.jsonl')
const useDense = !process.argv.includes('--no-dense')

let denseQueries: Map<string, Map<string, number>> | null = null
let classifier: null | {
  policy: EnsemblePolicy
  dev: { knn: ReturnType<typeof score>; ensemble: ReturnType<typeof score> }
  test: { knn: ReturnType<typeof score>; ensemble: ReturnType<typeof score> }
} = null

if (useDense) {
  try {
    const { embed, cosine } = await import('./embedder')
    const kb = JSON.parse(readFileSync(new URL('../src/kb/embeddings.json', import.meta.url), 'utf8')) as { vectors: Record<string, number[]> }
    const qv = await embed(queries.map((i) => i.q))
    denseQueries = new Map(queries.map((it, i) => [it.id, new Map(STATUTES.map((c) => [c.id, cosine(qv[i], kb.vectors[c.id])]))]))

    const devV = await embed(dev.map((d) => d.text))
    const testV = await embed(test.map((d) => d.text))
    const index: IndexItem[] = dev.map((d, i) => ({ ...d, v: devV[i] }))
    const devKnn = new Map<string, KnnResult>(dev.map((d, i) => [d.id, knnPredict(devV[i], d.state, index, 7, d.id)]))
    const testKnn = new Map<string, KnnResult>(test.map((d, i) => [d.id, knnPredict(testV[i], d.state, index, 7)]))
    const knnPred = (m: Map<string, KnnResult>) => (it: ClauseItem): Prediction => {
      const k = m.get(it.id)!
      return { severity: k.severity, topic: k.topic, cites: k.neighbours.slice(0, 3).map((n) => n.item.cite).filter((c): c is string => !!c) }
    }
    const ensPred = (m: Map<string, KnnResult>, policy: EnsemblePolicy) => (it: ClauseItem): Prediction => {
      const r = rulePredict(it)
      const k = m.get(it.id)!
      const sev = ensemble(r.severity, k, policy)
      return { severity: sev, topic: r.topic ?? k.topic, cites: sev === r.severity ? r.cites : k.neighbours.slice(0, 3).map((n) => n.item.cite).filter((c): c is string => !!c) }
    }
    // Choose the ensemble thresholds on dev (leave-one-out) only.
    let policy: EnsemblePolicy = { minConfidence: 1.01, minSimilarity: 1.01 }
    let bestF1 = -1
    for (const minConfidence of [0.5, 0.6, 0.7, 0.8, 0.9]) {
      for (const minSimilarity of [0.4, 0.5, 0.6, 0.7, 0.8]) {
        const p = { minConfidence, minSimilarity }
        const f1 = score(dev, ensPred(devKnn, p)).macroF1
        if (f1 > bestF1) {
          bestF1 = f1
          policy = p
        }
      }
    }
    classifier = {
      policy,
      dev: { knn: score(dev, knnPred(devKnn)), ensemble: score(dev, ensPred(devKnn, policy)) },
      test: { knn: score(test, knnPred(testKnn)), ensemble: score(test, ensPred(testKnn, policy)) },
    }
  } catch (e) {
    console.warn('embedding model unavailable, skipping dense retrieval and the classifier:', (e as Error).message)
  }
}

const result = {
  generatedAt: new Date().toISOString().slice(0, 10),
  kb: { chunks: STATUTES.length, primary: STATUTES.filter((c) => c.verification === 'primary').length },
  clauses: { dev: score(dev, rulePredict), test: score(test, rulePredict), real: real.length ? score(real, rulePredict) : null },
  classifier,
  retrieval: { n: queries.length, modes: await retrievalEval(queries, denseQueries) },
}

writeFileSync(new URL('../src/data/benchmark.json', import.meta.url), JSON.stringify(result, null, 2))

type S = ReturnType<typeof score>
const row = (name: string, s: S) =>
  `| ${name} | ${s.n} | ${s.severityAccuracy}% | ${s.macroF1}% | ${s.redPrecision}% | ${s.redRecall}% | ${s.attentionPrecision}% | ${s.attentionRecall}% |`
const head = ['| System | Clauses | Severity acc. | Macro-F1 | Red precision | Red recall | Flag precision | Flag recall |', '| --- | --- | --- | --- | --- | --- | --- | --- |']
const md = [
  '# Benchmark results',
  '',
  `Generated ${result.generatedAt} by \`npm run eval\`. Knowledge base: ${STATUTES.length} provisions (${result.kb.primary} checked against the Act text).`,
  '',
  '"Flag" means red or amber: the clause needs attention.',
  '',
  '## Held-out test set (v2, never used for tuning)',
  '',
  ...head,
  row('Rules', result.clauses.test),
  ...(classifier ? [row('kNN classifier (MiniLM)', classifier.test.knn), row('Ensemble (rules + kNN)', classifier.test.ensemble)] : []),
  '',
  `Topic accuracy (rules): ${result.clauses.test.topicAccuracy}%. Right citation among the rule's citations: ${result.clauses.test.citationHitRate}%.`,
  '',
  '## Real agreements (contributed, anonymised)',
  '',
  ...(result.clauses.real ? [...head, row('Rules', result.clauses.real)] : ['None collected yet. Use “Contribute to the benchmark” in any report.']),
  '',
  '## Dev set (rules tuned here; kNN scored leave-one-out)',
  '',
  ...head,
  row('Rules', result.clauses.dev),
  ...(classifier ? [row('kNN classifier (MiniLM)', classifier.dev.knn), row('Ensemble (rules + kNN)', classifier.dev.ensemble)] : []),
  '',
  classifier ? `Ensemble policy chosen on dev: kNN may add an amber flag only when the rules are silent, vote confidence ≥ ${classifier.policy.minConfidence} and nearest similarity ≥ ${classifier.policy.minSimilarity}.` : '',
  '',
  '## Retrieval',
  '',
  '| Mode | Recall@3 | MRR@10 | Hit@1 |',
  '| --- | --- | --- | --- |',
  ...Object.entries(result.retrieval.modes).map(([m, r]) => `| ${m} | ${r.recallAt3}% | ${r.mrr} | ${r.hitAt1}% |`),
  '',
  '## Held-out errors (rules)',
  '',
  ...(result.clauses.test.errors.length ? result.clauses.test.errors.map((e) => `- **${e.id}** expected \`${e.gold}\`, got \`${e.got}\`: ${e.text}`) : ['None.']),
  '',
].join('\n')
writeFileSync(new URL('./RESULTS.md', import.meta.url), md)
console.log(md)
