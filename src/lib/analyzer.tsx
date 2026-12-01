import { useCallback, useMemo, useRef, useState, type ReactNode } from 'react'
import { useNavigate } from 'react-router-dom'
import type { StateCode } from '../engine/types'
import type { Sample } from '../samples'
import { ACCEPT, IngestError, ingestFile } from './ingest'
import { prefersReducedMotion, runAnalysis } from './run'
import { AnalyzerContext, useSettings, type AnalyzerCtx, type Phase } from './contexts'

/**
 * One analysis pipeline for the whole app: the hero button, page-wide drag and drop,
 * the sample list and the command palette all start a run here, and one dialog shows it.
 */



export function AnalyzerProvider({ children }: { children: ReactNode }) {
  const { settings } = useSettings()
  const navigate = useNavigate()
  const [phase, setPhase] = useState<Phase>({ kind: 'idle' })
  const [state, setState] = useState<StateCode | 'auto'>(settings.defaultState)
  const input = useRef<HTMLInputElement>(null)

  const go = useCallback(
    async (text: string, title: string, name: string, detect = false) => {
      const chosen = detect || state === 'auto' ? null : state
      try {
        const report = await runAnalysis(text, title, chosen, (step) => setPhase({ kind: 'working', step, fraction: 1, name }), prefersReducedMotion())
        setPhase({ kind: 'idle' })
        navigate(`/report/${report.id}`)
      } catch {
        setPhase({ kind: 'error', message: 'Something went wrong while checking this agreement. Try again, or paste the text.' })
      }
    },
    [navigate, state],
  )

  const runFile = useCallback(
    async (file: File) => {
      setPhase({ kind: 'working', step: 'read', fraction: 0, name: file.name })
      try {
        const doc = await ingestFile(file, (stage, fraction, note) =>
          setPhase({ kind: 'working', step: 'read', fraction, note: stage === 'ocr' ? `Recognising text${note ? `, ${note.toLowerCase()}` : ''}` : undefined, name: file.name }),
        )
        await go(doc.text, doc.title, file.name)
      } catch (e) {
        setPhase({ kind: 'error', message: e instanceof IngestError ? e.message : 'That file could not be read. Try another format, or paste the text.' })
      }
    },
    [go],
  )

  const runText = useCallback(
    async (text: string, title: string) => {
      if (text.trim().length < 80) {
        setPhase({ kind: 'error', message: 'Paste the full agreement: at least a few clauses.' })
        return
      }
      setPhase({ kind: 'working', step: 'read', fraction: 1, name: title })
      await go(text, title, title)
    },
    [go],
  )

  const runSample = useCallback(
    async (s: Sample) => {
      setPhase({ kind: 'working', step: 'read', fraction: 1, name: s.title })
      await go(s.text, s.title, s.title, true)
    },
    [go],
  )

  const value = useMemo<AnalyzerCtx>(
    () => ({ phase, state, setState, runFile, runText, runSample, openPaste: () => setPhase({ kind: 'paste' }), pickFile: () => input.current?.click(), dismiss: () => setPhase({ kind: 'idle' }) }),
    [phase, state, runFile, runText, runSample],
  )
  return (
    <AnalyzerContext.Provider value={value}>
      {children}
      <input
        ref={input}
        type="file"
        accept={ACCEPT}
        className="visually-hidden"
        tabIndex={-1}
        aria-hidden="true"
        onChange={(e) => {
          const f = e.target.files?.[0]
          e.target.value = ''
          if (f) void runFile(f)
        }}
      />
    </AnalyzerContext.Provider>
  )
}

