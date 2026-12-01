import { AnimatePresence, motion } from 'motion/react'
import { useEffect, useRef, useState } from 'react'
import { useAnalyzer } from '../lib/contexts'
import { STEPS } from '../lib/run'
import { Icon } from './Icon'
import { useT } from '../i18n'

/** Progress, paste and error states for a run, as one centred dialog over the page. */
export function AnalyzeDialog() {
  const { phase, dismiss, runText } = useAnalyzer()
  const { t } = useT()
  const [text, setText] = useState('')
  const [title, setTitle] = useState('')
  const box = useRef<HTMLDivElement>(null)
  const open = phase.kind !== 'idle'
  const closable = phase.kind === 'paste' || phase.kind === 'error'

  useEffect(() => {
    if (!open) return
    const prev = document.activeElement as HTMLElement | null
    const t = setTimeout(() => box.current?.querySelector<HTMLElement>('textarea, button')?.focus(), 40)
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && closable) dismiss()
    }
    document.addEventListener('keydown', onKey)
    return () => {
      clearTimeout(t)
      document.removeEventListener('keydown', onKey)
      prev?.focus?.()
    }
  }, [open, closable, dismiss])

  const stepIndex = phase.kind === 'working' ? STEPS.findIndex((s) => s.id === phase.step) : -1

  return (
    <AnimatePresence>
      {open && (
        <div className="dialog-layer">
          <motion.div className="dialog-scrim" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={closable ? dismiss : undefined} />
          <motion.div
            ref={box}
            className={`dialog ${phase.kind === 'paste' ? 'dialog--wide' : ''}`}
            role="dialog"
            aria-modal="true"
            aria-labelledby="dialog-title"
            initial={{ opacity: 0, y: 16, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 8, scale: 0.99 }}
            transition={{ duration: 0.26, ease: [0.16, 1, 0.3, 1] }}
          >
            {phase.kind === 'working' && (
              <div role="status" aria-live="polite">
                <h2 id="dialog-title" className="dialog__title">{phase.name}</h2>
                <p className="dialog__kicker">{t('Checked on this device; nothing is uploaded.')}</p>
                <ol className="steps">
                  {STEPS.map((s, i) => (
                    <li key={s.id} className={`steps__item ${i < stepIndex ? 'is-done' : i === stepIndex ? 'is-current' : ''}`}>
                      <span className="steps__mark" aria-hidden="true">{i < stepIndex ? <Icon name="check" size={14} /> : <span className="num">{i + 1}</span>}</span>
                      <span className="steps__label">{s.id === 'read' && phase.note ? phase.note : t(s.label)}</span>
                      {i === stepIndex && s.id === 'read' && phase.fraction > 0 && phase.fraction < 1 && <span className="steps__pct num">{Math.round(phase.fraction * 100)}%</span>}
                    </li>
                  ))}
                </ol>
                <div className="meter" aria-hidden="true">
                  <motion.span className="meter__fill" initial={false} animate={{ scaleX: (stepIndex + (phase.step === 'read' ? phase.fraction : 1)) / STEPS.length }} transition={{ duration: 0.35, ease: [0.16, 1, 0.3, 1] }} />
                </div>
              </div>
            )}

            {phase.kind === 'paste' && (
              <form
                onSubmit={(e) => {
                  e.preventDefault()
                  void runText(text, title.trim() || 'Pasted agreement')
                }}
              >
                <div className="dialog__head">
                  <h2 id="dialog-title" className="dialog__title">{t('Paste the agreement')}</h2>
                  <button type="button" className="icon-btn" onClick={dismiss} aria-label={t('Close')}><Icon name="close" /></button>
                </div>
                <label className="field">
                  <span className="field__label">{t('Name, for your own reference')}</span>
                  <input className="input" value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Flat in Indiranagar" />
                </label>
                <label className="field">
                  <span className="field__label">{t('Agreement text')}</span>
                  <textarea className="input paste__area" value={text} onChange={(e) => setText(e.target.value)} placeholder={t('Paste the whole agreement, clause numbers and all.')} />
                </label>
                <div className="dialog__actions">
                  <span className="dialog__count num">{text.trim() ? t('{n} words', { n: text.trim().split(/\s+/).length }) : ''}</span>
                  <button type="button" className="btn btn--quiet" onClick={dismiss}>{t('Cancel')}</button>
                  <button type="submit" className="btn btn--primary" disabled={text.trim().length < 80}>{t('Check this text')}</button>
                </div>
              </form>
            )}

            {phase.kind === 'error' && (
              <div role="alert">
                <div className="dialog__head">
                  <h2 id="dialog-title" className="dialog__title">{t('That didn’t work')}</h2>
                  <button type="button" className="icon-btn" onClick={dismiss} aria-label={t('Close')}><Icon name="close" /></button>
                </div>
                <p className="dialog__text">{phase.message}</p>
                <div className="dialog__actions">
                  <button type="button" className="btn btn--primary" onClick={dismiss}>{t('OK')}</button>
                </div>
              </div>
            )}
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  )
}

/** Drop a file anywhere on the page. */
export function DropOverlay() {
  const { runFile, phase } = useAnalyzer()
  const [active, setActive] = useState(false)
  const { t } = useT()
  useEffect(() => {
    let depth = 0
    const hasFiles = (e: DragEvent) => Array.from(e.dataTransfer?.types ?? []).includes('Files')
    const enter = (e: DragEvent) => {
      if (!hasFiles(e)) return
      depth += 1
      setActive(true)
    }
    const leave = (e: DragEvent) => {
      if (!hasFiles(e)) return
      depth = Math.max(0, depth - 1)
      if (!depth) setActive(false)
    }
    const over = (e: DragEvent) => {
      if (hasFiles(e)) e.preventDefault()
    }
    const drop = (e: DragEvent) => {
      if (!hasFiles(e)) return
      e.preventDefault()
      depth = 0
      setActive(false)
      const f = e.dataTransfer?.files?.[0]
      if (f && phase.kind !== 'working') void runFile(f)
    }
    window.addEventListener('dragenter', enter)
    window.addEventListener('dragleave', leave)
    window.addEventListener('dragover', over)
    window.addEventListener('drop', drop)
    return () => {
      window.removeEventListener('dragenter', enter)
      window.removeEventListener('dragleave', leave)
      window.removeEventListener('dragover', over)
      window.removeEventListener('drop', drop)
    }
  }, [runFile, phase.kind])
  return (
    <AnimatePresence>
      {active && (
        <motion.div className="drop-overlay" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.15 }} aria-hidden="true">
          <div className="drop-overlay__frame">
            <Icon name="upload" size={32} />
            <p className="drop-overlay__title">{t('Drop to check this agreement')}</p>
            <p className="drop-overlay__hint">{t('PDF, scan, photo, Word or text. It stays on this device.')}</p>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  )
}
