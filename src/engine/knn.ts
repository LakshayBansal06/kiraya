import type { StateCode, Topic } from './types'

/**
 * Nearest-neighbour clause classifier: a learned second opinion beside the rules.
 *
 * The index holds MiniLM embeddings of the labelled dev clauses. A new clause is
 * compared by cosine similarity; the k nearest vote on severity and topic, weighted
 * by similarity (and a little more when the example is from the same state, since
 * the same words can be lawful in one state and not in another).
 */
export type Sev = 'red' | 'amber' | 'green' | 'none'

export interface IndexItem {
  id: string
  state: StateCode
  topic: Topic
  severity: Sev
  cite: string | null
  text: string
  v: number[]
}

export interface KnnResult {
  severity: Sev
  topic: Topic
  /** Share of the weighted vote won by the predicted severity, 0 to 1. */
  confidence: number
  /** Cosine similarity of the closest example. */
  topSim: number
  neighbours: Array<{ item: IndexItem; sim: number }>
}

export const dot = (a: ArrayLike<number>, b: ArrayLike<number>) => {
  let s = 0
  for (let i = 0; i < a.length; i += 1) s += a[i] * b[i]
  return s
}

export function knnPredict(vec: ArrayLike<number>, state: StateCode, index: IndexItem[], k = 7, exclude?: string): KnnResult {
  const scored = index
    .filter((it) => it.id !== exclude)
    .map((item) => ({ item, sim: dot(vec, item.v) }))
    .sort((a, b) => b.sim - a.sim)
    .slice(0, k)
  const sev = new Map<Sev, number>()
  const top = new Map<Topic, number>()
  let total = 0
  for (const { item, sim } of scored) {
    const w = Math.max(0, sim) ** 3 * (item.state === state ? 1.25 : 1)
    total += w
    sev.set(item.severity, (sev.get(item.severity) ?? 0) + w)
    top.set(item.topic, (top.get(item.topic) ?? 0) + w)
  }
  const best = <K,>(m: Map<K, number>) => [...m.entries()].sort((a, b) => b[1] - a[1])[0]
  const [severity, sw] = best(sev) ?? ['none', 0]
  const [topic] = best(top) ?? ['rent' as Topic, 0]
  return { severity, topic, confidence: total ? sw / total : 0, topSim: scored[0]?.sim ?? 0, neighbours: scored }
}

export interface EnsemblePolicy {
  minConfidence: number
  minSimilarity: number
}

/**
 * Rules decide whenever they fire. Only when the rules are silent may the classifier
 * speak, and then at most "amber": a learned guess never produces a red flag.
 */
export function ensemble(rule: Sev, knn: KnnResult, policy: EnsemblePolicy): Sev {
  if (rule !== 'none') return rule
  if (knn.confidence < policy.minConfidence || knn.topSim < policy.minSimilarity) return 'none'
  if (knn.severity === 'red' || knn.severity === 'amber') return 'amber'
  return 'none'
}
