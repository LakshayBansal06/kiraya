import { describe, expect, it } from 'vitest'
import { parseCitations } from '../lib/citations'
import { CHUNK_BY_ID, STATUTES } from '../kb/statutes'
import { SAMPLES } from '../samples'
import { analyzeClause, analyzeSync } from './analyze'
import { detectState, extractFacts } from './extract'
import { findAmounts, findDurations, findPercents, wordsToNumber } from './numbers'
import { retrieveSync } from './retrieve'
import { segment } from './segment'

const sample = (id: string) => SAMPLES.find((s) => s.id === id)!

describe('numbers', () => {
  it('parses Indian money in digits and words', () => {
    expect(findAmounts('Rs. 1,50,000/- (Rupees One Lakh Fifty Thousand Only)').map((a) => a.value)).toEqual([150000, 150000])
    expect(findAmounts('₹25,000 a month or 2.5 lakh deposit').map((a) => a.value)).toEqual([25000, 250000])
    expect(wordsToNumber('twenty-five thousand')).toBe(25000)
  })
  it('parses durations written as digits, words or both', () => {
    expect(findDurations('11 (Eleven) months')[0].months).toBe(11)
    expect(findDurations('fifteen days')[0].days).toBe(15)
    expect(findDurations('one year')[0].months).toBe(12)
    expect(findDurations('often months')).toHaveLength(0)
  })
  it('parses percentages', () => {
    expect(findPercents('5% or ten per cent').map((p) => p.value)).toEqual([5, 10])
  })
})

describe('segmentation', () => {
  it('splits numbered clauses and keeps offsets into the text', () => {
    const text = sample('delhi-rent').text
    const clauses = segment(text)
    expect(clauses[0].label).toBe('Preamble')
    expect(clauses.filter((c) => /^\d+\.$/.test(c.label))).toHaveLength(12)
    for (const c of clauses) expect(text.slice(c.start, c.end)).toBe(c.text)
  })
})

describe('facts', () => {
  it('detects the state from the address', () => {
    expect(detectState('Flat 4, Andheri West, Mumbai 400053').state).toBe('MH')
    expect(detectState('Whitefield, Bengaluru 560066').state).toBe('KA')
    expect(detectState('Lajpat Nagar, New Delhi 110024').state).toBe('DL')
  })
  it('separates the two notice periods in one sentence', () => {
    const text = sample('mumbai-licence').text
    const f = extractFacts(text, segment(text))
    expect(f.tenantNoticeDays).toBe(60)
    expect(f.landlordNoticeDays).toBe(30)
    expect(f.monthlyRent).toBe(42000)
    expect(f.depositMonths).toBeCloseTo(6, 0)
  })
})

describe('rules on the samples', () => {
  const ids = (id: string) => analyzeSync({ text: sample(id).text }).findings.map((f) => `${f.severity}:${f.ruleId}`)

  it('Mumbai: registration and essential supply are red under Maharashtra law', () => {
    const r = analyzeSync({ text: sample('mumbai-licence').text })
    expect(r.state).toBe('MH')
    expect(ids('mumbai-licence')).toEqual(expect.arrayContaining(['red:registration.mh', 'red:essential.cutoff', 'amber:holdover.steep', 'amber:notice.asymmetric']))
    expect(r.findings.find((f) => f.ruleId === 'essential.cutoff')?.citations).toContain('mh-29')
  })
  it('Bengaluru: high deposit is negotiable, not unlawful', () => {
    const r = analyzeSync({ text: sample('bengaluru-rental').text })
    expect(r.state).toBe('KA')
    expect(r.counts.red).toBe(0)
    expect(ids('bengaluru-rental')).toEqual(expect.arrayContaining(['amber:deposit.size', 'amber:refund.slow', 'green:entry.notice']))
  })
  it('Delhi: the Rent Control Act is out above Rs 3,500 and never cited as binding', () => {
    const r = analyzeSync({ text: sample('delhi-rent').text })
    expect(r.state).toBe('DL')
    expect(ids('delhi-rent')).toEqual(expect.arrayContaining(['red:notice.landlord-none', 'red:eviction.self-help', 'red:remedies.waiver', 'red:registration.long-term']))
    const cited = r.findings.filter((f) => f.ruleId !== 'applicability.delhi').flatMap((f) => f.citations)
    expect(cited.some((c) => ['dl-14', 'dl-45', 'dl-6a', 'dl-5'].includes(c))).toBe(false)
  })
  it('every finding quote really appears in its clause', () => {
    for (const s of SAMPLES) {
      const r = analyzeSync({ text: s.text })
      for (const f of r.findings) {
        if (!f.quote || !f.clauseId) continue
        const clause = r.clauses.find((c) => c.id === f.clauseId)!
        expect(clause.text.toLowerCase()).toContain(f.quote.toLowerCase())
      }
    }
  })
  it('every citation points at a real provision', () => {
    for (const s of SAMPLES) for (const f of analyzeSync({ text: s.text }).findings) for (const c of f.citations) expect(CHUNK_BY_ID[c]).toBeDefined()
  })
  it('flags a clause on its own', () => {
    expect(analyzeClause('The security deposit is non-refundable.', 'KA').severity).toBe('red')
    expect(analyzeClause('The premises shall be used for residential purposes only.', 'KA').severity).toBeNull()
  })
})

describe('retrieval', () => {
  it('never returns another state’s law', () => {
    for (const state of ['MH', 'KA', 'DL'] as const) {
      const hits = retrieveSync('landlord cut off water supply and evicted the tenant', { state, k: 10 })
      for (const h of hits) expect(['IN', 'MODEL', state]).toContain(h.chunk.jurisdiction)
    }
  })
  it('finds the Maharashtra registration section for an 11-month question', () => {
    const hits = retrieveSync('Does my 11 month leave and licence need registration?', { state: 'MH', k: 3 })
    expect(hits.map((h) => h.chunk.id)).toContain('mh-55')
  })
})

describe('knowledge base', () => {
  it('has unique ids and a source for every provision', () => {
    expect(new Set(STATUTES.map((c) => c.id)).size).toBe(STATUTES.length)
    for (const c of STATUTES) expect(c.sourceUrl).toMatch(/^https:\/\//)
  })
  it('drops citation ids the model invents', () => {
    const parts = parseCitations('See [tpa-106] and [tpa-999].')
    expect(parts.filter((p) => 'cite' in p)).toEqual([{ cite: 'tpa-106' }])
  })
})
