import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react'
import { SettingsContext, type Settings } from './contexts'
import { load, save } from './storage'


/** Phones and data-saver connections skip the 23 MB model unless the reader turns it on. */
function lightDevice(): boolean {
  try {
    const conn = (navigator as Navigator & { connection?: { saveData?: boolean } }).connection
    return !!conn?.saveData || window.matchMedia('(max-width: 48rem), (pointer: coarse)').matches
  } catch {
    return false
  }
}

function prefersHindi(): boolean {
  try {
    return navigator.languages.some((l) => l.toLowerCase().startsWith('hi'))
  } catch {
    return false
  }
}

const DEFAULTS: Settings = { theme: 'system', text: 'm', motion: 'system', semantic: !lightDevice(), defaultState: 'auto', showFair: true, lang: prefersHindi() ? 'hi' : 'en' }
const KEY = 'kiraya.settings.v1'


export function SettingsProvider({ children }: { children: ReactNode }) {
  const [settings, setSettings] = useState<Settings>(() => ({ ...DEFAULTS, ...load<Partial<Settings>>(KEY, {}) }))

  useEffect(() => {
    const root = document.documentElement
    if (settings.theme === 'system') root.removeAttribute('data-theme')
    else root.setAttribute('data-theme', settings.theme)
    root.setAttribute('data-text', settings.text)
    root.setAttribute('lang', settings.lang === 'hi' ? 'hi-IN' : 'en-IN')
    if (settings.motion === 'reduce') root.setAttribute('data-motion', 'reduce')
    else root.removeAttribute('data-motion')
    save(KEY, settings)
  }, [settings])

  const update = useCallback((patch: Partial<Settings>) => setSettings((s) => ({ ...s, ...patch })), [])
  const reset = useCallback(() => setSettings(DEFAULTS), [])

  const value = useMemo(() => ({ settings, update, reset }), [settings, update, reset])
  return <SettingsContext.Provider value={value}>{children}</SettingsContext.Provider>
}

