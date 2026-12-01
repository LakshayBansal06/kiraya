// Dev-split tuning view. Reads only the dev split, never the held-out test split.
import { readFileSync } from 'node:fs'
import { analyzeClause, normalise } from '../src/engine/analyze'
import { primaryTopic } from '../src/engine/classify'

const items = readFileSync(new URL('./data/clauses.dev.jsonl', import.meta.url), 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l))
let ok = 0
for (const it of items) {
  const r = analyzeClause(it.text, it.state)
  const sev = r.severity === 'info' ? 'none' : (r.severity ?? 'none')
  const topic = primaryTopic(normalise(it.text))
  const citeOk = !it.cite || r.findings.some((f) => f.citations.includes(it.cite))
  if (sev === it.severity && topic === it.topic && citeOk) {
    ok += 1
    continue
  }
  console.log(`${it.id} gold=${it.severity}/${it.topic}/${it.cite} got=${sev}/${topic}[${r.topics.join(',')}] rules=${r.findings.map((f) => `${f.ruleId}:${f.severity}`).join(',')} :: ${it.text.slice(0, 100)}`)
}
console.log(`${ok}/${items.length} fully correct on dev`)
