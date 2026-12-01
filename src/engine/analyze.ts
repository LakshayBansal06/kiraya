import { classifyTopics } from './classify'
import { extractFacts } from './extract'
import { retrieve, retrieveSync } from './retrieve'
import { CLAUSE_RULES, documentRules, type RuleContext } from './rules'
import { segment } from './segment'
import type { Clause, Finding, Report, RetrievedChunk, Severity, StateCode } from './types'

/** Rules whose patterns are generic enough that they only run on clauses about their topic. */
const GATED = new Set([
  'entry.anytime',
  'refund.slow',
  'lockin.terms',
  'holdover.multiplier',
  'penalty.late-fee',
  'subletting.ban',
  'deposit.discretion',
  'deposit.painting',
  'stamp.unstamped',
])

const SEVERITY_ORDER: Record<Severity, number> = { red: 0, amber: 1, green: 2, info: 3 }

export function normalise(text: string): string {
  return text
    .replace(/\r\n?/g, '\n')
    .replace(/[   ]/g, ' ')
    .replace(/[​-‍﻿]/g, '')
    // "Rs. 15,000" and "Mr. Rao" end in a period that is not a sentence end. Swap it for a
    // one-dot leader (renders the same) so clause patterns can read across it.
    .replace(/\b(Rs|No|Mr|Mrs|Ms|Dr|Smt|Shri|Sri|Sr|Nos)\.(?=\s|\d)/g, '$1․')
    .replace(/[ \t]+\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim()
}

function runClauseRules(clauses: Clause[], ctx: RuleContext): Finding[] {
  const out: Finding[] = []
  for (const clause of clauses) {
    const seen = new Set<string>()
    for (const rule of CLAUSE_RULES) {
      if (GATED.has(rule.id) && !rule.topics.some((t) => clause.topics.includes(t))) continue
      const d = rule.test(clause, ctx)
      if (!d || seen.has(d.ruleId)) continue
      seen.add(d.ruleId)
      out.push({ ...d, id: '', clauseId: clause.id })
    }
  }
  return out
}

/** A forfeiture finding already explains a non-refundable deposit; drop weaker duplicates per clause. */
function dedupe(findings: Finding[]): Finding[] {
  const out: Finding[] = []
  for (const f of findings) {
    const clash = out.find(
      (o) => o.clauseId && o.clauseId === f.clauseId && o.topic === f.topic && o.severity === f.severity && o.ruleId.split('.')[0] === f.ruleId.split('.')[0],
    )
    if (!clash) out.push(f)
  }
  return out
}

function sortFindings(findings: Finding[], clauses: Clause[]): Finding[] {
  const pos = new Map(clauses.map((c) => [c.id, c.index]))
  return [...findings]
    .sort((a, b) => SEVERITY_ORDER[a.severity] - SEVERITY_ORDER[b.severity] || (pos.get(a.clauseId ?? '') ?? 999) - (pos.get(b.clauseId ?? '') ?? 999))
    .map((f, i) => ({ ...f, id: `f${i + 1}` }))
}

export interface AnalyzeInput {
  text: string
  title?: string
  /** Overrides detection when the user picks a state. */
  state?: StateCode | null
}

interface Core {
  text: string
  clauses: Clause[]
  facts: Report['facts']
  state: StateCode
  stateSource: Report['stateSource']
  findings: Finding[]
}

function core(input: AnalyzeInput): Core {
  const text = normalise(input.text)
  const clauses = segment(text)
  const facts = extractFacts(text, clauses)
  const state = input.state ?? facts.state ?? 'MH'
  const stateSource: Report['stateSource'] = input.state ? 'chosen' : facts.state ? 'detected' : 'chosen'
  const ctx: RuleContext = { state, facts }
  const findings = sortFindings(dedupe([...runClauseRules(clauses, ctx), ...documentRules(clauses, ctx).map((d) => ({ ...d, id: '', clauseId: d.clauseId ?? null }))]), clauses)
  return { text, clauses, facts, state, stateSource, findings }
}

function finish(c: Core, input: AnalyzeInput, related: Record<string, RetrievedChunk[]>): Report {
  const counts: Record<Severity, number> = { red: 0, amber: 0, green: 0, info: 0 }
  for (const f of c.findings) counts[f.severity] += 1
  const verdict: Report['verdict'] = counts.red > 0 ? 'negotiate' : counts.amber >= 3 ? 'review' : 'fair'
  return {
    id: `r${Date.now().toString(36)}`,
    createdAt: new Date().toISOString(),
    title: input.title?.trim() || 'Untitled agreement',
    state: c.state,
    stateSource: c.stateSource,
    text: c.text,
    facts: c.facts,
    clauses: c.clauses,
    findings: c.findings,
    related,
    counts,
    verdict,
  }
}

const queryFor = (f: Finding, clauses: Clause[]) => {
  const clause = clauses.find((c) => c.id === f.clauseId)
  return `${f.title}. ${clause ? clause.text.slice(0, 600) : f.detail}`
}

/** Related provisions beyond the rule's own citations, so a reader sees the wider law. */
function relatedFor(f: Finding, hits: RetrievedChunk[], c: Core): RetrievedChunk[] {
  const cited = new Set(f.citations)
  const clause = c.clauses.find((x) => x.id === f.clauseId)
  const topics = new Set([f.topic, ...(clause?.topics.slice(0, 2) ?? [])])
  // Above Rs 3,500 a month the Delhi Rent Control Act does not apply; only its threshold section is relevant.
  const delhiActOut = c.state === 'DL' && (c.facts.monthlyRent ?? 0) > 3_500
  return hits
    .filter((h) => !cited.has(h.chunk.id) && h.chunk.topics.some((t) => topics.has(t)))
    .filter((h) => !(delhiActOut && h.chunk.jurisdiction === 'DL' && h.chunk.id !== 'dl-3c'))
    .slice(0, 2)
}

/** Full analysis with hybrid retrieval (dense joins when the embedding worker is ready). */
export async function analyze(input: AnalyzeInput): Promise<Report> {
  const c = core(input)
  const related: Record<string, RetrievedChunk[]> = {}
  await Promise.all(
    c.findings
      .filter((f) => f.severity !== 'info')
      .map(async (f) => {
        const hits = await retrieve(queryFor(f, c.clauses), { state: c.state, k: 5, topics: [f.topic] })
        related[f.id] = relatedFor(f, hits, c)
      }),
  )
  return finish(c, input, related)
}

/** Same analysis, BM25 and topic retrieval only. Used by tests and the benchmark runner. */
export function analyzeSync(input: AnalyzeInput): Report {
  const c = core(input)
  const related: Record<string, RetrievedChunk[]> = {}
  for (const f of c.findings) {
    if (f.severity === 'info') continue
    related[f.id] = relatedFor(f, retrieveSync(queryFor(f, c.clauses), { state: c.state, k: 5, topics: [f.topic] }), c)
  }
  return finish(c, input, related)
}

/** Analyse one clause on its own, as the clause benchmark does. */
export function analyzeClause(text: string, state: StateCode) {
  const t = normalise(text)
  const clause: Clause = { id: 'c1', index: 0, label: '1.', text: t, start: 0, end: t.length, topics: classifyTopics(t) }
  const facts = extractFacts(t, [clause])
  const ctx: RuleContext = { state, facts: { ...facts, state } }
  const findings = dedupe(runClauseRules([clause], ctx))
  // Document rules that need the whole agreement (a missing clause, Maharashtra's registration
  // duty) cannot be judged from one clause, so they are left out here.
  const doc = documentRules([clause], ctx).filter(
    (d) => d.severity !== 'info' && d.ruleId !== 'notice.missing' && !(d.ruleId === 'registration.mh' && !clause.topics.includes('registration')),
  )
  const all = [...findings, ...doc.map((d) => ({ ...d, id: '', clauseId: 'c1' }))]
  const worst = all.reduce<Severity | null>((w, f) => (w === null || SEVERITY_ORDER[f.severity] < SEVERITY_ORDER[w] ? f.severity : w), null)
  return { topics: clause.topics, findings: all, severity: worst }
}
