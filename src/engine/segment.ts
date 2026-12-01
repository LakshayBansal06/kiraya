import type { Clause } from './types'
import { classifyTopics } from './classify'

/**
 * Split an agreement into clauses while keeping character offsets into the original
 * text, so the report can highlight exactly what triggered a finding.
 *
 * Indian rent agreements number clauses as "1.", "1)", "Clause 3", "THIRDLY" or put a
 * capitalised heading on its own line. Sub-clauses "(a)" stay with their parent.
 */
const NUMBERED = /^[ \t]*(?:clause|article|section)?[ \t]*(\d{1,2})(?:\.\d{1,2})?[.):-][ \t]+(?=\S)/i
const ORDINAL = /^[ \t]*(first(?:ly)?|second(?:ly)?|third(?:ly)?|fourth(?:ly)?|fifth(?:ly)?|sixth(?:ly)?|seventh(?:ly)?|eighth(?:ly)?|ninth(?:ly)?|tenth(?:ly)?|eleventh(?:ly)?|twelfth(?:ly)?|thirteenth(?:ly)?|fourteenth(?:ly)?|fifteenth(?:ly)?)\b[ \t]*[:.,-]?/i
const HEADING = /^[ \t]*([A-Z][A-Z &/,'’-]{3,48}):?[ \t]*$/

interface Boundary {
  start: number
  label: string
}

function lineStarts(text: string): Array<{ start: number; line: string }> {
  const out: Array<{ start: number; line: string }> = []
  let pos = 0
  for (const line of text.split('\n')) {
    out.push({ start: pos, line })
    pos += line.length + 1
  }
  return out
}

function boundaries(text: string): Boundary[] {
  const found: Boundary[] = []
  for (const { start, line } of lineStarts(text)) {
    const n = line.match(NUMBERED)
    if (n) {
      found.push({ start, label: `${n[1]}.` })
      continue
    }
    const o = line.match(ORDINAL)
    if (o && line.trim().length > o[0].trim().length + 8) {
      found.push({ start, label: o[1][0].toUpperCase() + o[1].slice(1).toLowerCase() })
      continue
    }
    const h = line.match(HEADING)
    if (h && !/^(and|between|witnesseth|whereas)$/i.test(h[1].trim())) {
      found.push({ start, label: titleCase(h[1].trim()) })
    }
  }
  return found
}

function titleCase(s: string) {
  return s.toLowerCase().replace(/(^|\s)\S/g, (c) => c.toUpperCase())
}

function paragraphBoundaries(text: string): Boundary[] {
  const out: Boundary[] = []
  const re = /(?:^|\n[ \t]*\n)(?=[ \t]*\S)/g
  let i = 0
  for (const m of text.matchAll(re)) {
    i += 1
    out.push({ start: (m.index ?? 0) + (m[0].length > 0 && m.index !== 0 ? m[0].length : 0), label: `¶${i}` })
  }
  return out
}

function sentenceBoundaries(text: string): Boundary[] {
  const out: Boundary[] = [{ start: 0, label: '¶1' }]
  const re = /[.;]\s+(?=[A-Z(])/g
  let lastStart = 0
  let i = 1
  for (const m of text.matchAll(re)) {
    const at = (m.index ?? 0) + m[0].length
    if (at - lastStart > 260) {
      i += 1
      out.push({ start: at, label: `¶${i}` })
      lastStart = at
    }
  }
  return out
}

export function segment(text: string): Clause[] {
  let marks = boundaries(text)
  if (marks.length < 3) marks = paragraphBoundaries(text)
  if (marks.length < 3) marks = sentenceBoundaries(text)

  // A preamble before the first marker is a clause of its own (parties, address).
  if (marks.length && marks[0].start > 0 && text.slice(0, marks[0].start).trim().length > 20) {
    marks = [{ start: 0, label: 'Preamble' }, ...marks]
  }

  const clauses: Clause[] = []
  marks.forEach((mark, i) => {
    const end = i + 1 < marks.length ? marks[i + 1].start : text.length
    const raw = text.slice(mark.start, end)
    const lead = raw.length - raw.trimStart().length
    const body = raw.trim()
    if (body.length < 12) return
    const start = mark.start + lead
    clauses.push({
      id: `c${clauses.length + 1}`,
      index: clauses.length,
      label: mark.label,
      text: body,
      start,
      end: start + body.length,
      topics: classifyTopics(body),
    })
  })

  // A bare heading line ("SECURITY DEPOSIT", "NOW THIS AGREEMENT WITNESSETH:") is not a clause.
  // Before a numbered clause it closes the preamble, so it joins the clause before it;
  // otherwise it titles the clause after it.
  const isHeading = (c: Clause) => c.text.length < 70 && !c.text.includes('\n') && !/[.;]$/.test(c.text) && /^[A-Z][A-Za-z &/,'’-]+:?$/.test(c.text)
  for (let i = clauses.length - 2; i >= 0; i -= 1) {
    const c = clauses[i]
    if (!isHeading(c)) continue
    const next = clauses[i + 1]
    if (/^\d/.test(next.label) && i > 0) {
      const prev = clauses[i - 1]
      const merged = text.slice(prev.start, c.end)
      clauses.splice(i - 1, 2, { ...prev, text: merged, end: c.end, topics: classifyTopics(merged) })
    } else {
      const merged = text.slice(c.start, next.end)
      clauses.splice(i, 2, { ...next, id: c.id, label: c.label, text: merged, start: c.start, topics: classifyTopics(merged) })
    }
  }
  // The opening block (title, parties, recitals) reads better labelled as what it is.
  if (clauses[0] && !/^\d/.test(clauses[0].label)) clauses[0] = { ...clauses[0], label: 'Preamble' }
  return clauses.map((c, i) => ({ ...c, id: `c${i + 1}`, index: i }))
}
