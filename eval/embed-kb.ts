/**
 * Pre-compute embeddings so the browser only embeds the query:
 *  - src/kb/embeddings.json     the knowledge-base provisions (dense retrieval)
 *  - src/kb/clause-index.json   the labelled dev clauses (nearest-neighbour classifier)
 * The held-out test clauses are never put in the index.
 * Run: npm run kb:embed
 */
import { readFileSync, writeFileSync } from 'node:fs'
import { STATUTES } from '../src/kb/statutes'
import { EMBED_MODEL, embed } from './embedder'

const round = (v: number[]) => v.map((x) => Math.round(x * 1e4) / 1e4)

const vectors = await embed(STATUTES.map((c) => `${c.title}. ${c.text}`))
writeFileSync(
  new URL('../src/kb/embeddings.json', import.meta.url),
  JSON.stringify({ model: EMBED_MODEL, dims: vectors[0].length, vectors: Object.fromEntries(STATUTES.map((c, i) => [c.id, round(vectors[i])])) }),
)

const dev = readFileSync(new URL('./data/clauses.dev.jsonl', import.meta.url), 'utf8')
  .split('\n')
  .filter((l) => l.trim())
  .map((l) => JSON.parse(l) as { id: string; state: string; topic: string; severity: string; cite: string | null; text: string })
const dv = await embed(dev.map((d) => d.text))
writeFileSync(
  new URL('../src/kb/clause-index.json', import.meta.url),
  JSON.stringify({ model: EMBED_MODEL, items: dev.map((d, i) => ({ ...d, v: round(dv[i]) })) }),
)
console.log(`embedded ${STATUTES.length} provisions and ${dev.length} labelled clauses with ${EMBED_MODEL}`)
