import { describe, expect, it } from 'vitest'
import { analyzeSync } from '../engine/analyze'
import { SAMPLES } from '../samples'
import { anonymise } from './anonymise'

describe('anonymiser', () => {
  it('removes names, relations, addresses, contact and ID numbers', () => {
    const { text } = anonymise(
      'Shri Vikram Malhotra S/o Rajinder Malhotra, residing at C-14, Greater Kailash Part I, New Delhi 110048 (the LANDLORD), mobile +91 98765 43210, email vikram.m@example.com, PAN ABCDE1234F, Aadhaar 1234 5678 9012.',
    )
    for (const leak of ['Vikram', 'Malhotra', 'Rajinder', 'C-14', 'Greater Kailash', '110048', '98765', 'example.com', 'ABCDE1234F', '1234 5678 9012']) {
      expect(text).not.toContain(leak)
    }
    expect(text).toMatch(/\[NAME\]/)
    expect(text).toContain('[ADDRESS]')
    expect(text).toContain('(the LANDLORD)')
  })

  it('removes the property address from every sample', () => {
    const leaks: Record<string, string[]> = {
      'mumbai-licence': ['Sea Breeze', 'Shivaji Park', '400053', '400028', 'Rajesh', 'Ananya'],
      'bengaluru-rental': ['B-1204', 'Prestige Lakeside', '560087', '560041', 'Lakshmi', 'Arjun'],
      'delhi-rent': ['D-27', 'Lajpat Nagar II', '110024', '110048', 'Vikram', 'Priya'],
    }
    for (const s of SAMPLES) {
      const { text } = anonymise(s.text)
      for (const leak of leaks[s.id]) expect(text, `${s.id} leaks ${leak}`).not.toContain(leak)
    }
  })

  it('keeps the terms the rules read', () => {
    const { text } = anonymise('The Tenant shall pay a monthly rent of Rs. 28,000/- and a deposit of 2 months. The rent shall be increased by 10% every year.')
    expect(text).toContain('Rs. 28,000/-')
    expect(text).toContain('2 months')
    expect(text).toContain('10% every year')
  })

  it('leaves every sample agreement giving the same verdict after anonymising', () => {
    for (const s of SAMPLES) {
      const before = analyzeSync({ text: s.text })
      const after = analyzeSync({ text: anonymise(s.text).text, state: before.state })
      expect(after.verdict).toBe(before.verdict)
      expect(after.counts.red).toBe(before.counts.red)
    }
  })

  it('counts what it removed', () => {
    const { redactions } = anonymise('Mr. Arjun Mehta and Mrs. Lakshmi Narayan, 9876543210.')
    expect(redactions.find((r) => r.kind === 'name')?.count).toBe(2)
    expect(redactions.find((r) => r.kind === 'phone')?.count).toBe(1)
  })
})
