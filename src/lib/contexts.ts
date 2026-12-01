import { createContext, useContext } from 'react'
import type { LawChunk, Severity, StateCode } from '../engine/types'
import type { Sample } from '../samples'
import type { Step } from './run'

/**
 * React contexts and their hooks, kept apart from the provider components so that
 * component modules export only components (fast refresh works on every file).
 */

// ── Settings ──
export interface Settings {
  theme: 'system' | 'light' | 'dark'
  text: 's' | 'm' | 'l'
  motion: 'system' | 'reduce'
  /** Download the 23 MB embedding model and use dense retrieval alongside BM25. */
  semantic: boolean
  defaultState: StateCode | 'auto'
  /** Show green and info findings as well as red and amber. */
  showFair: boolean
  /** Interface language. Findings, letters and answers follow it; legal summaries stay in English. */
  lang: 'en' | 'hi'
}
export interface SettingsCtx {
  settings: Settings
  update: (patch: Partial<Settings>) => void
  reset: () => void
}
export const SettingsContext = createContext<SettingsCtx | null>(null)
export function useSettings() {
  const ctx = useContext(SettingsContext)
  if (!ctx) throw new Error('useSettings outside SettingsProvider')
  return ctx
}

// ── Analyzer ──
export type Phase =
  | { kind: 'idle' }
  | { kind: 'paste' }
  | { kind: 'working'; step: Step; fraction: number; note?: string; name: string }
  | { kind: 'error'; message: string }
export interface AnalyzerCtx {
  phase: Phase
  state: StateCode | 'auto'
  setState: (s: StateCode | 'auto') => void
  runFile: (f: File) => Promise<void>
  runText: (text: string, title: string) => Promise<void>
  runSample: (s: Sample) => Promise<void>
  openPaste: () => void
  pickFile: () => void
  dismiss: () => void
}
export const AnalyzerContext = createContext<AnalyzerCtx | null>(null)
export function useAnalyzer() {
  const ctx = useContext(AnalyzerContext)
  if (!ctx) throw new Error('useAnalyzer outside AnalyzerProvider')
  return ctx
}

// ── Toasts ──
export const ToastContext = createContext<(text: string, tone?: 'ok' | 'error') => void>(() => {})
export const useToast = () => useContext(ToastContext)

// ── Law drawer ──
export const ProvisionContext = createContext<(id: string) => void>(() => {})
export const useOpenProvision = () => useContext(ProvisionContext)
export const citeLabel = (c: LawChunk) => (c.section ? `${c.actShort} s. ${c.section}` : c.actShort)

// ── Shared labels and small helpers ──
export const SEV_LABEL: Record<Severity, string> = { red: 'Fix before signing', amber: 'Negotiate', green: 'Fair', info: 'Context' }

export async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text)
    return true
  } catch {
    return false
  }
}

export const openPalette = () => window.dispatchEvent(new Event('kiraya:palette'))
export const openSettings = () => window.dispatchEvent(new Event('kiraya:open-settings'))
