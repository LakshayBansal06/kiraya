import { describe, expect, it } from 'vitest'
import { extractiveAnswer, finalizeLocalAnswer, ground, letterFor, localMessages } from '../lib/answer'
import { parseCitations } from '../lib/citations'
import { SAMPLES } from '../samples'
import { analyzeSync } from './analyze'
import { ensemble, knnPredict, type IndexItem } from './knn'

const delhi = analyzeSync({ text: SAMPLES.find((s) => s.id === 'delhi-rent')!.text })

describe('grounded answers', () => {
  it('an overview question lists the problems with real citations', async () => {
    const g = await ground(delhi, 'Which changes matter most before I sign?')
    expect(g.intent).toBe('overview')
    const answer = extractiveAnswer(delhi, g)
    expect(answer).toMatch(/need fixing before you sign/)
    const cites = parseCitations(answer).filter((p) => 'cite' in p)
    expect(cites.length).toBeGreaterThan(0)
  })

  it('a specific question is answered from the matching clause', async () => {
    const g = await ground(delhi, 'Can the landlord lock me out if rent is late?')
    const answer = extractiveAnswer(delhi, g)
    expect(answer).toMatch(/lock|eviction|possession/i)
  })

  it('a drafting request returns the request letter', async () => {
    const g = await ground(delhi, 'Draft a message to the landlord asking for changes')
    expect(g.intent).toBe('draft')
    expect(extractiveAnswer(delhi, g)).toContain('Dear Sir/Madam')
  })

  it('the letter lists one numbered request per issue', () => {
    const letter = letterFor(delhi)
    const issues = delhi.findings.filter((f) => (f.severity === 'red' || f.severity === 'amber') && f.ask).length
    expect(letter.match(/^\d+\. /gm)?.length).toBe(issues)
  })

  it('the on-device prompt carries only retrieved passages, never the whole agreement', async () => {
    const g = await ground(delhi, 'What does the agreement say about repairs?')
    const [system] = localMessages(delhi, g, [], 'What does the agreement say about repairs?')
    const passages = system.content.split('AGREEMENT PASSAGES:')[1].split('FLAGS FROM THE RULE ENGINE:')[0]
    expect((passages.match(/^Clause /gm) ?? []).length).toBeLessThanOrEqual(3)
    expect(passages).toMatch(/repairs/i)
    expect(system.content).toMatch(/\[[a-z]+-[a-z0-9-]+\]/)
  })
})

describe('on-device answers are never left unverified', () => {
  const mumbai = analyzeSync({ text: SAMPLES.find((s) => s.id === 'mumbai-licence')!.text })

  it('everyday phrasing finds the lock-in and deposit checks', async () => {
    const g = await ground(mumbai, 'What happens to my deposit if I leave early?')
    const rules = g.findings.map((f) => f.ruleId)
    expect(rules).toContain('lockin.remaining-rent')
    expect(rules.some((r) => r.startsWith('deposit.'))).toBe(true)
  })

  it('an uncited model answer is followed by the rule engine’s cited answer', async () => {
    const g = await ground(mumbai, 'What happens to my deposit if I leave early?')
    const out = finalizeLocalAnswer('If you leave early, the deposit will be returned to you.', mumbai, g)
    expect(out).toContain('The model cited no source')
    expect(out).toMatch(/rest of the lock-in|remaining lock-in/i)
    expect(parseCitations(out).some((p) => 'cite' in p)).toBe(true)
  })

  it('a cited model answer keeps its text and lists its sources', async () => {
    const g = await ground(mumbai, 'What happens to my deposit if I leave early?')
    const out = finalizeLocalAnswer('You may owe rent for the rest of the lock-in [ica-74].', mumbai, g)
    expect(out.startsWith('You may owe rent')).toBe(true)
    expect(out).toContain('Sources given to the model')
  })

  it('an invented id does not count as a citation', async () => {
    const g = await ground(mumbai, 'Can the landlord cut my water?')
    expect(finalizeLocalAnswer('They cannot [mh-999].', mumbai, g)).toContain('The model cited no source')
  })

  it('the prompt puts the checks first, with their ids', async () => {
    const g = await ground(mumbai, 'What happens to my deposit if I leave early?')
    const [system] = localMessages(mumbai, g, [], 'What happens to my deposit if I leave early?')
    const checks = system.content.split('CHECKS ON THIS AGREEMENT:')[1].split('AGREEMENT PASSAGES:')[0]
    expect(checks).toMatch(/Negotiate: Leaving early means paying rent for the rest of the lock-in.*\[ica-74\]/)
  })
})

describe('nearest-neighbour classifier', () => {
  const unit = (v: number[]) => {
    const n = Math.hypot(...v)
    return v.map((x) => x / n)
  }
  const index: IndexItem[] = [
    { id: 'a', state: 'MH', topic: 'deposit', severity: 'red', cite: 'ica-74', text: '', v: unit([1, 0, 0]) },
    { id: 'b', state: 'MH', topic: 'deposit', severity: 'red', cite: 'ica-74', text: '', v: unit([0.9, 0.1, 0]) },
    { id: 'c', state: 'KA', topic: 'rent', severity: 'none', cite: null, text: '', v: unit([0, 1, 0]) },
  ]

  it('votes with the nearest examples', () => {
    const r = knnPredict(unit([1, 0.05, 0]), 'MH', index, 2)
    expect(r.severity).toBe('red')
    expect(r.topic).toBe('deposit')
    expect(r.confidence).toBeGreaterThan(0.9)
  })

  it('never lets a learned guess override a rule, or raise more than amber', () => {
    const r = knnPredict(unit([1, 0, 0]), 'MH', index, 2)
    const policy = { minConfidence: 0.5, minSimilarity: 0.5 }
    expect(ensemble('green', r, policy)).toBe('green')
    expect(ensemble('none', r, policy)).toBe('amber')
  })
})
