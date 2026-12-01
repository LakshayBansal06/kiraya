import { findAmounts, findDurations, findPercents } from './numbers'
import type { Clause, Facts, StateCode } from './types'
import { STATES } from './types'

const ABBREV = /\b(?:rs|no|sr|mr|mrs|ms|smt|shri|sri|dr|viz|i\.e|e\.g|etc|w\.e\.f|nos|flat|plot|s\/o|d\/o|w\/o)\.$/i

/** Sentence split that survives "Rs. 25,000" and "Smt. Rao". */
export function sentences(text: string): string[] {
  const out: string[] = []
  let start = 0
  const re = /[.;]\s+(?=[A-Z(₹"“'‘\d])|\n\s*\n/g
  for (const m of text.matchAll(re)) {
    const end = (m.index ?? 0) + 1
    const candidate = text.slice(start, end)
    if (ABBREV.test(candidate.trimEnd())) continue
    if (candidate.trim()) out.push(candidate.trim())
    start = (m.index ?? 0) + m[0].length
  }
  const tail = text.slice(start).trim()
  if (tail) out.push(tail)
  return out
}

const TENANT = /\b(?:tenants?|licensees?|lessees?|occupants?)\b/i
const LANDLORD = /\b(?:landlords?|licensors?|lessors?|owners?)\b/i
const EITHER = /\b(?:either\s+part(?:y|ies)|both\s+(?:the\s+)?parties|each\s+party|any\s+party)\b/i

export function detectState(text: string): { state: StateCode | null; evidence: string | null } {
  const scores: Record<StateCode, number> = { MH: 0, KA: 0, DL: 0 }
  const evidence: Partial<Record<StateCode, string>> = {}
  const bump = (s: StateCode, w: number, ev: string) => {
    scores[s] += w
    evidence[s] ??= ev
  }
  for (const [code, info] of Object.entries(STATES) as Array<[StateCode, (typeof STATES)[StateCode]]>) {
    const nameRe = new RegExp(`\\b${info.name}\\b`, 'gi')
    for (const m of text.matchAll(nameRe)) bump(code, 3, m[0])
    for (const city of info.cities) {
      const re = new RegExp(`\\b${city.replace(/ /g, '\\s+')}\\b`, 'gi')
      for (const m of text.matchAll(re)) bump(code, 2, m[0])
    }
  }
  if (/maharashtra\s+rent\s+control/i.test(text)) bump('MH', 6, 'Maharashtra Rent Control Act')
  if (/karnataka\s+rent\s+act/i.test(text)) bump('KA', 6, 'Karnataka Rent Act')
  if (/delhi\s+rent\s+control/i.test(text)) bump('DL', 6, 'Delhi Rent Control Act')
  for (const m of text.matchAll(/\b(\d{3})\s?(\d{3})\b/g)) {
    const pin = m[1]
    if (/^(?:40|41|42|43|44)/.test(pin)) bump('MH', 2, `PIN ${m[1]}${m[2]}`)
    else if (/^(?:56|57|58|59)/.test(pin)) bump('KA', 2, `PIN ${m[1]}${m[2]}`)
    else if (/^110/.test(pin)) bump('DL', 2, `PIN ${m[1]}${m[2]}`)
  }
  // Delhi is a substring of "New Delhi"; Bangalore appears in Karnataka addresses: fine.
  const best = (Object.entries(scores) as Array<[StateCode, number]>).sort((a, b) => b[1] - a[1])[0]
  if (!best || best[1] < 2) return { state: null, evidence: null }
  return { state: best[0], evidence: evidence[best[0]] ?? null }
}

const RENT_WORD = /\b(?:rent|licen[cs]e\s+fees?|compensation|monthly\s+charges)\b/i

function firstDurationMonths(s: string, min = 0.2, max = 240): number | null {
  const d = findDurations(s).find((x) => x.months >= min && x.months <= max)
  return d ? d.months : null
}

export function extractFacts(text: string, clauses: Clause[]): Facts {
  const sents = sentences(text)
  const { state, evidence } = detectState(text)

  // Monthly rent: a sentence about rent, per month, that is not about the deposit.
  let monthlyRent: number | null = null
  for (const s of sents) {
    if (!RENT_WORD.test(s)) continue
    if (/deposit|advance/i.test(s) && !/per\s+month|monthly|p\.?m\.?\b|every\s+month|each\s+month/i.test(s)) continue
    const amounts = findAmounts(s)
    if (!amounts.length) continue
    // Prefer the amount that follows the rent keyword.
    const kw = s.search(RENT_WORD)
    const after = amounts.find((a) => a.index > kw) ?? amounts[0]
    // The amount belongs to the rent when nothing about a deposit sits between the keyword and it.
    const between = after.index > kw ? s.slice(kw, after.index) : s.slice(Math.max(0, after.index - 50), after.index)
    if (/deposit|advance/i.test(between)) continue
    if (after.value >= 1_000 && after.value <= 20_00_000) {
      monthlyRent = after.value
      break
    }
  }

  // Deposit: an amount, or "N months' rent".
  let deposit: number | null = null
  let depositMonths: number | null = null
  for (const s of sents) {
    if (!/deposit|advance\s+(?:amount|rent)|\bas\s+(?:interest[\s-]free\s+)?security\b|security\s+(?:amount|money)/i.test(s)) continue
    const kw = s.search(/deposit|advance|security/i)
    const amounts = findAmounts(s).filter((a) => a.value >= 1_000)
    const pick = amounts.find((a) => a.index > kw) ?? amounts.find((a) => Math.abs(a.index - kw) < 120) ?? null
    if (pick && (!monthlyRent || pick.value !== monthlyRent || /equal|equivalent/i.test(s))) {
      deposit = pick.value
    }
    const monthsRent = s.match(/(\d+|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve)\s*(?:\(\s*\w+\s*\)\s*)?months?(?:['’]s?)?\s*(?:of\s+)?(?:the\s+)?(?:monthly\s+)?(?:rent|licen[cs]e\s+fee)/i)
    if (monthsRent) {
      const d = findDurations(monthsRent[0])[0]
      if (d) depositMonths = d.months
    }
    if (deposit || depositMonths) break
  }
  if (deposit && monthlyRent && !depositMonths) depositMonths = Math.round((deposit / monthlyRent) * 10) / 10
  if (!deposit && depositMonths && monthlyRent) deposit = depositMonths * monthlyRent

  // Term.
  let termMonths: number | null = null
  for (const c of clauses.filter((c) => c.topics.includes('term'))) {
    for (const s of sentences(c.text)) {
      if (/lock[\s-]?in|notice/i.test(s)) continue
      if (!/period|term|duration|for\s+a\s+period|commenc/i.test(s)) continue
      const m = firstDurationMonths(s, 1, 240)
      if (m) {
        termMonths = m
        break
      }
    }
    if (termMonths) break
  }
  if (!termMonths) {
    const s = sents.find((x) => /(?:period|term)\s+of\s+(?:this\s+)?(?:agreement|tenancy|licen[cs]e|lease)|for\s+a\s+(?:period|term)\s+of/i.test(x) && !/lock[\s-]?in|notice/i.test(x))
    if (s) termMonths = firstDurationMonths(s, 1, 240)
  }

  // Lock-in.
  let lockInMonths: number | null = null
  for (const s of sents) {
    if (!/lock[\s-]?in|minimum\s+(?:period|stay)/i.test(s)) continue
    const m = firstDurationMonths(s, 0.5, 120)
    if (m) {
      lockInMonths = m
      break
    }
  }

  // Notice, by party.
  let tenantNoticeDays: number | null = null
  let landlordNoticeDays: number | null = null
  for (const s of sents) {
    if (!/notice/i.test(s)) continue
    if (/lock[\s-]?in/i.test(s) && !/after\s+the\s+lock/i.test(s)) {
      // lock-in sentences often mention notice too; still parse but don't overwrite.
    }
    // Each duration belongs to the party named most recently before it:
    // "the Licensee may terminate by 2 months' notice, and the Licensor by 1 month's notice".
    const durations = findDurations(s).filter((d) => d.days >= 1 && d.days <= 365 && /notice/i.test(s.slice(Math.max(0, d.index - 60), d.index + d.raw.length + 40)))
    for (const d of durations) {
      if (/lock[\s-]?in/i.test(s.slice(Math.max(0, d.index - 30), d.index))) continue
      const before = s.slice(0, d.index)
      const last = (re: RegExp) => {
        let at = -1
        for (const m of before.matchAll(new RegExp(re.source, 'gi'))) at = m.index ?? at
        return at
      }
      const e = last(EITHER)
      const t = last(TENANT)
      const l = last(LANDLORD)
      const days = d.days
      if (e > t && e > l) {
        tenantNoticeDays ??= days
        landlordNoticeDays ??= days
      } else if (l > t) {
        landlordNoticeDays ??= days
      } else if (t > l) {
        tenantNoticeDays ??= days
      } else if (e >= 0 || /mutual|either|both/i.test(s)) {
        tenantNoticeDays ??= days
        landlordNoticeDays ??= days
      }
    }
  }

  // Escalation.
  let escalationPct: number | null = null
  let escalationEveryMonths: number | null = null
  for (const c of clauses.filter((c) => c.topics.includes('escalation'))) {
    const p = findPercents(c.text)[0]
    if (p) escalationPct = p.value
    if (/every\s+(?:three|3)\s+years/i.test(c.text)) escalationEveryMonths = 36
    else if (/every\s+(?:two|2)\s+years/i.test(c.text)) escalationEveryMonths = 24
    else if (/(?:every|each)\s+(?:eleven|11)\s+months|on\s+(?:every\s+)?renewal/i.test(c.text)) escalationEveryMonths = 11
    else if (/annual(?:ly)?|every\s+(?:year|twelve\s+months|12\s+months)|per\s+annum|yearly|each\s+year/i.test(c.text)) escalationEveryMonths = 12
    if (escalationPct) {
      escalationEveryMonths ??= 12
      break
    }
  }

  return {
    state,
    stateEvidence: evidence,
    monthlyRent,
    deposit,
    depositMonths,
    termMonths,
    lockInMonths,
    tenantNoticeDays,
    landlordNoticeDays,
    escalationPct,
    escalationEveryMonths,
    isLeaveAndLicence: /leave\s+and\s+licen[cs]e/i.test(text),
    mentionsRegistration: /regist(?:er|ered|ration)|sub[\s-]?registrar/i.test(text),
    mentionsStamp: /stamp\s+(?:duty|paper)|e[\s-]?stamp|non[\s-]judicial/i.test(text),
  }
}
