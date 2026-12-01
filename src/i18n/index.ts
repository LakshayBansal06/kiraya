import { useCallback } from 'react'
import { useSettings } from '../lib/contexts'
import { HI } from './hi'

export type Lang = 'en' | 'hi'
export type Vars = Record<string, string | number>

/**
 * Interface strings are keyed by their English text, so English needs no table and an
 * untranslated string falls back to English instead of breaking. `{name}` placeholders
 * are filled from `vars`.
 */
export function translate(lang: Lang, key: string, vars?: Vars): string {
  const s = lang === 'hi' ? (HI[key] ?? key) : key
  return vars ? s.replace(/\{(\w+)\}/g, (_, k: string) => String(vars[k] ?? `{${k}}`)) : s
}

export function useT() {
  const { settings } = useSettings()
  const lang = settings.lang
  const t = useCallback((key: string, vars?: Vars) => translate(lang, key, vars), [lang])
  return { t, lang }
}
