import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { analyzeClause, analyzeSync } from '../engine/analyze'
import { STATUTES } from '../kb/statutes'
import { SAMPLES } from '../samples'
import { findingText, hasHindi } from './findings'
import { HI } from './hi'
import { hasHindiTitle } from './provisions'

const DEVANAGARI = /[ऀ-ॿ]/

const clauses = ['dev', 'test'].flatMap((split) =>
  readFileSync(`eval/data/clauses.${split}.jsonl`, 'utf8')
    .split('\n')
    .filter(Boolean)
    .map((l) => JSON.parse(l) as { text: string; state: 'MH' | 'KA' | 'DL' }),
)

describe('Hindi coverage', () => {
  it('every finding on the samples has a Hindi title, detail and question', () => {
    for (const s of SAMPLES) {
      const r = analyzeSync({ text: s.text })
      for (const f of r.findings) {
        expect(hasHindi(f.ruleId), f.ruleId).toBe(true)
        const t = findingText(f, r, 'hi')
        expect(t.title, f.ruleId).toMatch(DEVANAGARI)
        expect(t.title, f.ruleId).not.toMatch(/\{\w+\}|undefined|NaN/)
      }
    }
  })

  it('every rule the benchmark clauses trigger has a Hindi template', () => {
    const missing = new Set<string>()
    for (const c of clauses) for (const f of analyzeClause(c.text, c.state).findings) if (!hasHindi(f.ruleId)) missing.add(f.ruleId)
    expect([...missing]).toEqual([])
  })

  it('every provision has a Hindi title', () => {
    expect(STATUTES.filter((c) => !hasHindiTitle(c.id)).map((c) => c.id)).toEqual([])
  })

  it('Hindi strings keep their placeholders', () => {
    for (const [en, hi] of Object.entries(HI)) {
      const vars = (s: string) => [...s.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort()
      expect(vars(hi), en).toEqual(vars(en))
    }
  })
})
