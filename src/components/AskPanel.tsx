import { useEffect, useRef, useState } from 'react'
import type { Report } from '../engine/types'
import { useT } from '../i18n'
import { extractiveAnswer, finalizeLocalAnswer, ground, localMessages } from '../lib/answer'
import { parseCitations } from '../lib/citations'
import { checkSupport, generateLocal, loadLocalModel, LOCAL_MODELS, useLocalStatus, type LocalModelKey } from '../lib/localLlm'
import { load, save } from '../lib/storage'
import { Icon } from './Icon'
import { CiteChip } from './LawDrawer'
import { Segmented } from './Segmented'

type Mode = 'instant' | 'local'
interface Turn {
  role: 'user' | 'assistant'
  content: string
  mode?: Mode
}

const STARTERS = ['Which changes matter most before I sign?', 'What happens to my deposit if I leave early?', 'Draft a message asking the landlord for these changes.']

const MODE_NOTE: Record<Mode, string> = {
  instant: 'Assembled from the findings and the retrieved law. No AI, nothing downloaded.',
  local: 'A small open model (Qwen2.5) running on your GPU. Free, private, downloaded once.',
}

function Answer({ text }: { text: string }) {
  return (
    <>
      {text.split(/\n{2,}/).map((para, i) => (
        <p key={i} className={para.includes('\n') ? 'turn__pre' : undefined}>
          {parseCitations(para).map((part, j) => ('cite' in part ? <CiteChip key={j} id={part.cite} /> : <span key={j}>{part.text}</span>))}
        </p>
      ))}
    </>
  )
}

export function AskPanel({ report }: { report: Report }) {
  const { t, lang } = useT()
  const local = useLocalStatus()
  const [mode, setMode] = useState<Mode>(() => load<Mode>('kiraya.ask-mode', 'instant'))
  const [model, setModel] = useState<LocalModelKey>(() => load<LocalModelKey>('kiraya.local-model', 'better'))
  const [turns, setTurns] = useState<Turn[]>([])
  const [draft, setDraft] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const abort = useRef<AbortController | null>(null)
  const end = useRef<HTMLDivElement>(null)

  useEffect(() => {
    checkSupport().catch(() => {})
  }, [])
  useEffect(() => () => abort.current?.abort(), [])
  useEffect(() => {
    end.current?.scrollIntoView({ block: 'nearest' })
  }, [turns])
  useEffect(() => {
    save('kiraya.ask-mode', mode)
  }, [mode])
  useEffect(() => {
    save('kiraya.local-model', model)
  }, [model])

  const ready = mode === 'instant' || (mode === 'local' && local.state === 'ready')

  const ask = async (q: string) => {
    const question = q.trim()
    if (!question || busy || !ready) return
    setError(null)
    setDraft('')
    const history = turns.map(({ role, content }) => ({ role, content }))
    const push = (content: string) => setTurns([...turns, { role: 'user', content: question }, { role: 'assistant', content, mode }])
    push('')
    setBusy(true)
    abort.current = new AbortController()
    try {
      const g = await ground(report, question)
      if (mode === 'instant') {
        push(extractiveAnswer(report, g, lang))
      } else {
        let acc = ''
        for await (const piece of generateLocal(localMessages(report, g, history, question, lang), abort.current.signal)) {
          acc += piece
          push(acc)
        }
        // A small model can be fluent and wrong; it never gets the last word unverified.
        push(finalizeLocalAnswer(acc, report, g, lang))
      }
    } catch (e) {
      setError((e as Error).message || t('Something went wrong.'))
      setTurns((list) => (list.at(-1)?.role === 'assistant' && !list.at(-1)?.content ? list.slice(0, -2) : list))
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="chat">
      <Segmented<Mode>
        label={t('Answer with')}
        value={mode}
        onChange={setMode}
        options={[
          { value: 'instant', label: t('Instant') },
          { value: 'local', label: t('On-device AI') },
        ]}
      />
      <p className="chat__mode-note">{t(MODE_NOTE[mode])}</p>

      {mode === 'local' && local.state !== 'ready' && (
        <div className="model-card">
          {local.state === 'unsupported' ? (
            <p className="model-card__text">
              {t(local.reason)} {t('The Instant mode works everywhere.')}
            </p>
          ) : local.state === 'loading' ? (
            <>
              <p className="model-card__text">{t('Downloading and compiling the model. Later visits load it from the browser cache.')}</p>
              <div className="meter">
                <span className="meter__fill" style={{ transform: `scaleX(${local.progress})` }} />
              </div>
              <p className="model-card__sub num">{Math.round(local.progress * 100)}%</p>
            </>
          ) : (
            <>
              <Segmented<LocalModelKey>
                label={t('Model')}
                value={model}
                onChange={setModel}
                options={(Object.keys(LOCAL_MODELS) as LocalModelKey[]).map((k) => ({ value: k, label: `${t(LOCAL_MODELS[k].label)}, ${LOCAL_MODELS[k].size}` }))}
              />
              {local.state === 'error' && <p className="alert">{t('The model failed to load: {m}', { m: local.message })}</p>}
              <button type="button" className="btn btn--primary btn--sm" onClick={() => void loadLocalModel(model)}>
                <Icon name="spark" size={16} /> {t('Load the on-device model')}
              </button>
              <p className="model-card__sub">{t('Needs WebGPU (recent Chrome or Edge on a laptop or desktop). Small models make mistakes; every answer shows its citations so you can check.')}</p>
            </>
          )}
        </div>
      )}

      {mode === 'local' && local.state === 'ready' && (local.storage === 'denied' || local.storage === 'unavailable') && (
        <p className="model-card__sub">{t('Your browser may delete the model if this device runs low on space; it would then download again.')}</p>
      )}

      {turns.length === 0 ? (
        <div className="chat__starters">
          <p className="label">{t('Try')}</p>
          {STARTERS.map((s) => (
            <button key={s} type="button" className="starter" disabled={!ready} onClick={() => void ask(t(s))}>
              {t(s)}
            </button>
          ))}
        </div>
      ) : (
        <div className="chat__log" aria-live="polite">
          {turns.map((turn, i) => (
            <div key={i} className={`turn turn--${turn.role}`}>
              {turn.role === 'user' ? <p>{turn.content}</p> : turn.content ? <Answer text={turn.content} /> : <p className="turn__wait">{t('Reading the provisions…')}</p>}
              {turn.role === 'assistant' && turn.content && turn.mode && <p className="turn__by">{t(turn.mode === 'instant' ? 'Instant answer' : 'On-device model')}</p>}
            </div>
          ))}
          <div ref={end} />
        </div>
      )}
      {error && (
        <p className="alert" role="alert">
          {error}
        </p>
      )}
      <form
        className="chat__form"
        onSubmit={(e) => {
          e.preventDefault()
          void ask(draft)
        }}
      >
        <label htmlFor="ask-input" className="visually-hidden">
          {t('Your question')}
        </label>
        <textarea
          id="ask-input"
          className="input chat__input"
          rows={2}
          value={draft}
          disabled={!ready}
          placeholder={t(ready ? 'Ask about any clause…' : 'Choose a ready answer mode first')}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && !e.shiftKey) {
              e.preventDefault()
              void ask(draft)
            }
          }}
        />
        {busy ? (
          <button type="button" className="icon-btn icon-btn--solid" onClick={() => abort.current?.abort()} aria-label={t('Stop')}>
            <Icon name="stop" />
          </button>
        ) : (
          <button type="submit" className="icon-btn icon-btn--solid" disabled={!draft.trim() || !ready} aria-label={t('Send')}>
            <Icon name="send" />
          </button>
        )}
      </form>
      <p className="chat__note">{t('Legal information, not legal advice. Check the cited sources.')}</p>
    </div>
  )
}
