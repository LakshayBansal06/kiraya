import { AnimatePresence, motion } from 'motion/react'
import { useEffect, useMemo, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { retrieveSync } from '../engine/retrieve'
import { citeLabel, useAnalyzer, useOpenProvision, useSettings } from '../lib/contexts'
import { SAMPLES } from '../samples'
import { Icon, type IconName } from './Icon'
import { useT } from '../i18n'
import { provisionTitle } from '../i18n/provisions'

interface Item {
  id: string
  group: 'Actions' | 'Pages' | 'Samples' | 'Law'
  label: string
  hint?: string
  icon: IconName
  run: () => void
}


export function CommandPalette() {
  const [open, setOpen] = useState(false)
  const [q, setQ] = useState('')
  const [i, setI] = useState(0)
  const input = useRef<HTMLInputElement>(null)
  const navigate = useNavigate()
  const analyzer = useAnalyzer()
  const openProvision = useOpenProvision()
  const { settings, update } = useSettings()
  const { t, lang } = useT()

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault()
        setOpen((o) => {
          if (!o) {
            setQ('')
            setI(0)
          }
          return !o
        })
      }
    }
    const onOpen = () => {
      setQ('')
      setI(0)
      setOpen(true)
    }
    window.addEventListener('keydown', onKey)
    window.addEventListener('kiraya:palette', onOpen)
    return () => {
      window.removeEventListener('keydown', onKey)
      window.removeEventListener('kiraya:palette', onOpen)
    }
  }, [])

  useEffect(() => {
    if (!open) return
    const t = setTimeout(() => input.current?.focus(), 20)
    return () => clearTimeout(t)
  }, [open])

  const items = useMemo<Item[]>(() => {
    const close = (fn: () => void) => () => {
      setOpen(false)
      fn()
    }
    const base: Item[] = [
      { id: 'a-upload', group: 'Actions', label: t('Check an agreement file'), hint: 'PDF, photo, Word', icon: 'upload', run: close(analyzer.pickFile) },
      { id: 'a-paste', group: 'Actions', label: t('Paste agreement text'), icon: 'file', run: close(analyzer.openPaste) },
      { id: 'a-theme', group: 'Actions', label: t(settings.theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'), icon: settings.theme === 'dark' ? 'sun' : 'moon', run: close(() => update({ theme: settings.theme === 'dark' ? 'light' : 'dark' })) },
      { id: 'a-settings', group: 'Actions', label: t('Open settings'), icon: 'settings', run: close(() => window.dispatchEvent(new Event('kiraya:open-settings'))) },
      { id: 'p-home', group: 'Pages', label: t('Home'), icon: 'arrow', run: close(() => navigate('/')) },
      { id: 'p-law', group: 'Pages', label: t('Law library'), icon: 'scale', run: close(() => navigate('/law')) },
      { id: 'p-bench', group: 'Pages', label: t('Benchmark'), icon: 'chart', run: close(() => navigate('/benchmark')) },
      { id: 'p-method', group: 'Pages', label: t('How it works'), icon: 'arrow', run: close(() => navigate('/method')) },
      { id: 'p-history', group: 'Pages', label: t('Your reports'), icon: 'file', run: close(() => navigate('/history')) },
      ...SAMPLES.map<Item>((s) => ({ id: `s-${s.id}`, group: 'Samples', label: t('Sample: {t}', { t: t(s.title) }), hint: t(s.city), icon: 'file', run: close(() => void analyzer.runSample(s)) })),
    ]
    const query = q.trim().toLowerCase()
    if (!query) return base
    const matched = base.filter((x) => `${x.label} ${x.hint ?? ''}`.toLowerCase().includes(query))
    const law = query.length > 2
      ? retrieveSync(q, { state: settings.defaultState === 'auto' ? 'MH' : settings.defaultState, k: 5 }).map<Item>((h) => ({
          id: `l-${h.chunk.id}`,
          group: 'Law',
          label: provisionTitle(h.chunk, lang),
          hint: citeLabel(h.chunk),
          icon: 'scale',
          run: close(() => openProvision(h.chunk.id)),
        }))
      : []
    return [...matched, ...law]
  }, [q, analyzer, navigate, openProvision, settings.theme, settings.defaultState, update, t, lang])


  const groups = ['Actions', 'Pages', 'Samples', 'Law'] as const

  return (
    <AnimatePresence>
      {open && (
        <div className="dialog-layer dialog-layer--top">
          <motion.div className="dialog-scrim" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={() => setOpen(false)} />
          <motion.div
            className="palette"
            role="dialog"
            aria-modal="true"
            aria-label={t('Command menu')}
            initial={{ opacity: 0, y: -8, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -4 }}
            transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
            onKeyDown={(e) => {
              if (e.key === 'Escape') setOpen(false)
              else if (e.key === 'ArrowDown') {
                e.preventDefault()
                setI((x) => Math.min(items.length - 1, x + 1))
              } else if (e.key === 'ArrowUp') {
                e.preventDefault()
                setI((x) => Math.max(0, x - 1))
              } else if (e.key === 'Enter') {
                e.preventDefault()
                items[i]?.run()
              }
            }}
          >
            <div className="palette__search">
              <Icon name="search" />
              <input
                ref={input}
                className="palette__input"
                placeholder={t('Search pages, samples and the law…')}
                value={q}
                onChange={(e) => {
                  setQ(e.target.value)
                  setI(0)
                }}
                role="combobox"
                aria-expanded="true"
                aria-controls="palette-list"
                aria-activedescendant={items[i] ? `pal-${items[i].id}` : undefined}
              />
              <kbd className="kbd">Esc</kbd>
            </div>
            <div id="palette-list" className="palette__list" role="listbox">
              {items.length === 0 && <p className="palette__empty">{t('Nothing matches “{q}”.', { q })}</p>}
              {groups.map((g) => {
                const list = items.filter((x) => x.group === g)
                if (!list.length) return null
                return (
                  <div key={g} role="group" aria-label={t(g)}>
                    <p className="palette__group">{t(g)}</p>
                    {list.map((x) => {
                      const idx = items.indexOf(x)
                      return (
                        <div
                          key={x.id}
                          id={`pal-${x.id}`}
                          role="option"
                          aria-selected={idx === i}
                          className="palette__item"
                          onMouseMove={() => setI(idx)}
                          onClick={x.run}
                        >
                          <Icon name={x.icon} size={16} />
                          <span className="palette__label">{x.label}</span>
                          {x.hint && <span className="palette__hint">{x.hint}</span>}
                        </div>
                      )
                    })}
                  </div>
                )
              })}
            </div>
            <div className="palette__foot">
              <span><kbd className="kbd">↑</kbd><kbd className="kbd">↓</kbd> {t('to move')}</span>
              <span><kbd className="kbd">Enter</kbd> {t('to open')}</span>
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  )
}
