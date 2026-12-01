import { STATUTES } from '../kb/statutes'
import { classifyTopics } from './classify'
import { withEnglishTerms } from './hindi'
import type { Jurisdiction, LawChunk, RetrievedChunk, StateCode, Topic } from './types'

/**
 * Hybrid retrieval over the statute knowledge base.
 *
 *  1. Jurisdiction filter: central law, the Model Act benchmark, and the chosen state only.
 *     A Delhi agreement never retrieves a Maharashtra section.
 *  2. BM25 over a legal-synonym-normalised index.
 *  3. Dense cosine similarity when embeddings are available (MiniLM, in a Web Worker).
 *  4. Topic match from the clause classifier.
 *  Fused with reciprocal rank fusion (k = 60).
 */

const STOP = new Set(
  'a an the of to in on for by with and or as at be is are was were shall will may any all this that such from under into its it their his her he she they them than then there these those which who whom whose not no if so do does done upon said such per other each every same also been being have has had herein hereby thereof hereto whereas'.split(' '),
)

const SYNONYMS: Array<[RegExp, string]> = [
  [/\blicen[cs]ors?\b|\blessors?\b|\bowners?\b/g, 'landlord'],
  [/\blicen[cs]ees?\b|\blessees?\b|\boccupants?\b/g, 'tenant'],
  [/\blicen[cs]e\s+fees?\b|\bmonthly\s+compensation\b/g, 'rent'],
  [/\bcaution\s+money\b|\badvance\s+amount\b/g, 'deposit'],
  [/\bvacate\b|\bquit\b/g, 'vacate terminate'],
  [/\bevict\w*\b|\bdispossess\w*\b|\bthrow\s+out\b/g, 'eviction possession'],
  [/\bhike\b|\bescalat\w*\b|\benhance\w*\b|\bincrement\b/g, 'increase revision'],
  [/\bcut\s*off\b|\bdisconnect\w*\b|\bwithh[oe]ld\w*\b/g, 'cut withhold essential supply'],
  [/\belectricity\b|\bpower\b|\bwater\b|\blift\b/g, 'essential supply'],
  [/\bforfeit\w*\b|\bfine\b/g, 'penalty forfeit'],
  [/\b11\s*months?\b|\beleven\s+months?\b/g, 'eleven month term year registration'],
  [/\bstamp\s+paper\b|\be-?stamp\b/g, 'stamp duty'],
  [/\boverstay\w*\b|\bholding\s+over\b/g, 'overstay holdover vacate'],
  [/\bpaint\w*\b|\bwhitewash\w*\b/g, 'painting wear tear repairs'],
  [/\bcourt\b|\bsuit\b|\blegal\s+proceedings?\b/g, 'court legal proceedings'],
]

function stem(w: string): string {
  if (w.length > 5 && w.endsWith('ing')) return w.slice(0, -3)
  if (w.length > 4 && w.endsWith('ed')) return w.slice(0, -2)
  if (w.length > 4 && w.endsWith('ies')) return w.slice(0, -3) + 'y'
  if (w.length > 3 && w.endsWith('s') && !w.endsWith('ss')) return w.slice(0, -1)
  return w
}

export function tokenize(text: string): string[] {
  let t = withEnglishTerms(text).toLowerCase().replace(/[’']/g, '')
  for (const [re, rep] of SYNONYMS) t = t.replace(re, (m) => `${m} ${rep}`)
  return t
    .split(/[^a-z0-9₹]+/)
    .filter((w) => w.length > 1 && !STOP.has(w))
    .map(stem)
}

interface Doc {
  chunk: LawChunk
  tf: Map<string, number>
  len: number
}

class BM25 {
  private docs: Doc[]
  private df = new Map<string, number>()
  private avg: number
  private k1 = 1.2
  private b = 0.75
  constructor(chunks: LawChunk[]) {
    this.docs = chunks.map((chunk) => {
      const tokens = tokenize(`${chunk.title} ${chunk.title} ${chunk.text} ${chunk.act} ${chunk.topics.join(' ')}`)
      const tf = new Map<string, number>()
      for (const w of tokens) tf.set(w, (tf.get(w) ?? 0) + 1)
      for (const w of tf.keys()) this.df.set(w, (this.df.get(w) ?? 0) + 1)
      return { chunk, tf, len: tokens.length }
    })
    this.avg = this.docs.reduce((s, d) => s + d.len, 0) / Math.max(1, this.docs.length)
  }
  score(query: string, allow: (c: LawChunk) => boolean): Array<{ chunk: LawChunk; score: number }> {
    const q = [...new Set(tokenize(query))]
    const N = this.docs.length
    const out: Array<{ chunk: LawChunk; score: number }> = []
    for (const d of this.docs) {
      if (!allow(d.chunk)) continue
      let s = 0
      for (const w of q) {
        const f = d.tf.get(w)
        if (!f) continue
        const df = this.df.get(w) ?? 0
        const idf = Math.log(1 + (N - df + 0.5) / (df + 0.5))
        s += idf * ((f * (this.k1 + 1)) / (f + this.k1 * (1 - this.b + (this.b * d.len) / this.avg)))
      }
      if (s > 0) out.push({ chunk: d.chunk, score: s })
    }
    return out.sort((a, b) => b.score - a.score)
  }
}

const index = new BM25(STATUTES)

export const allowedIn = (state: StateCode) => {
  const ok = new Set<Jurisdiction>(['IN', 'MODEL', state])
  return (c: LawChunk) => ok.has(c.jurisdiction)
}

/** Dense similarity provider: returns chunk id → cosine similarity, or null if unavailable. */
export type DenseScorer = (query: string) => Promise<Map<string, number> | null>

let denseScorer: DenseScorer | null = null
export function setDenseScorer(fn: DenseScorer | null) {
  denseScorer = fn
}
export const hasDense = () => denseScorer !== null

export type RetrievalMode = 'bm25' | 'dense' | 'hybrid'

export interface RetrieveOptions {
  state: StateCode
  k?: number
  mode?: RetrievalMode
  topics?: Topic[]
  /** Pre-computed dense scores (lets the eval inject them without a worker). */
  dense?: Map<string, number> | null
}

const RRF_K = 60

/** Synchronous BM25 + topic retrieval; used everywhere a promise is inconvenient. */
export function retrieveSync(query: string, opts: RetrieveOptions): RetrievedChunk[] {
  return fuse(query, opts, opts.dense ?? null)
}

export async function retrieve(query: string, opts: RetrieveOptions): Promise<RetrievedChunk[]> {
  const mode = opts.mode ?? 'hybrid'
  let dense = opts.dense ?? null
  if (!dense && mode !== 'bm25' && denseScorer) {
    try {
      dense = await denseScorer(query)
    } catch {
      dense = null
    }
  }
  return fuse(query, opts, dense)
}

function fuse(query: string, opts: RetrieveOptions, dense: Map<string, number> | null): RetrievedChunk[] {
  const mode = opts.mode ?? 'hybrid'
  const k = opts.k ?? 4
  const allow = allowedIn(opts.state)
  const fused = new Map<string, { chunk: LawChunk; score: number; via: Set<'bm25' | 'dense' | 'topic'> }>()
  const add = (chunk: LawChunk, rank: number, via: 'bm25' | 'dense' | 'topic', weight = 1) => {
    const e = fused.get(chunk.id) ?? { chunk, score: 0, via: new Set() }
    e.score += weight / (RRF_K + rank)
    e.via.add(via)
    fused.set(chunk.id, e)
  }

  if (mode !== 'dense') index.score(query, allow).slice(0, 20).forEach((r, i) => add(r.chunk, i + 1, 'bm25'))

  if (mode !== 'bm25' && dense) {
    STATUTES.filter(allow)
      .map((c) => ({ c, s: dense.get(c.id) ?? -1 }))
      .sort((a, b) => b.s - a.s)
      .slice(0, 20)
      .forEach((r, i) => add(r.c, i + 1, 'dense'))
  } else if (mode === 'dense') {
    return []
  }

  if (mode === 'hybrid') {
    const topics = opts.topics ?? classifyTopics(withEnglishTerms(query))
    if (topics.length) {
      const primary = new Set(topics.slice(0, 2))
      STATUTES.filter(allow)
        .filter((c) => c.topics.some((t) => primary.has(t)))
        // Binding state law first, then central statute, then the Model Act benchmark.
        .sort((a, b) => order(a, opts.state) - order(b, opts.state))
        .forEach((c, i) => add(c, i + 1, 'topic', 0.8))
    }
  }

  return [...fused.values()]
    .sort((a, b) => b.score - a.score)
    .slice(0, k)
    .map((e) => ({ chunk: e.chunk, score: e.score, via: [...e.via] }))
}

function order(c: LawChunk, state: StateCode) {
  if (c.jurisdiction === state && c.kind === 'statute') return 0
  if (c.jurisdiction === 'IN') return 1
  if (c.kind === 'model') return 2
  return 3
}
