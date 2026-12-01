import { analyze } from '../engine/analyze'
import type { Report, StateCode } from '../engine/types'
import { reportStore } from './reports'

export type Step = 'read' | 'segment' | 'check' | 'cite'
export const STEPS: Array<{ id: Step; label: string }> = [
  { id: 'read', label: 'Reading the document' },
  { id: 'segment', label: 'Finding the clauses' },
  { id: 'check', label: 'Checking each clause against the law' },
  { id: 'cite', label: 'Retrieving the sections to cite' },
]

const pause = (ms: number) => new Promise((r) => setTimeout(r, ms))

/**
 * Run the analysis with visible steps. The engine itself takes milliseconds; the short
 * pauses let a reader see what is happening, and are skipped when motion is reduced.
 */
export async function runAnalysis(text: string, title: string, state: StateCode | null, onStep: (s: Step) => void, quick = false): Promise<Report> {
  const beat = quick ? 0 : 260
  onStep('segment')
  await pause(beat)
  onStep('check')
  await pause(beat)
  onStep('cite')
  const report = await analyze({ text, title, state })
  await pause(beat)
  reportStore.put(report)
  return report
}

export function prefersReducedMotion() {
  if (document.documentElement.dataset.motion === 'reduce') return true
  try {
    return window.matchMedia('(prefers-reduced-motion: reduce)').matches
  } catch {
    return false
  }
}
