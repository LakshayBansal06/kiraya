import { useSyncExternalStore } from 'react'
import { setDenseScorer } from '../engine/retrieve'

/**
 * Dense retrieval in the browser. The knowledge base vectors ship with the app
 * (src/kb/embeddings.json, built by `npm run kb:embed`); only the query is embedded,
 * in a Web Worker, with the same MiniLM model the benchmark uses.
 */
export type DenseStatus = { state: 'off' | 'loading' | 'ready' | 'error'; progress: number; message?: string }

let status: DenseStatus = { state: 'off', progress: 0 }
const listeners = new Set<() => void>()
const set = (s: DenseStatus) => {
  status = s
  listeners.forEach((l) => l())
}

let worker: Worker | null = null
let seq = 0
const pending = new Map<number, (v: number[] | null) => void>()
let kb: Record<string, number[]> | null = null

export async function enableDense() {
  if (worker) return
  set({ state: 'loading', progress: 0 })
  try {
    kb = ((await import('../kb/embeddings.json')).default as { vectors: Record<string, number[]> }).vectors
    worker = new Worker(new URL('./embed.worker.ts', import.meta.url), { type: 'module' })
  } catch (e) {
    set({ state: 'error', progress: 0, message: (e as Error).message })
    return
  }
  worker.onmessage = (e: MessageEvent) => {
    const m = e.data
    if (m.type === 'progress') set({ state: 'loading', progress: Math.max(status.progress, m.progress) })
    else if (m.type === 'ready') {
      set({ state: 'ready', progress: 1 })
      setDenseScorer(scoreQuery)
    } else if (m.type === 'vector') {
      pending.get(m.id)?.(m.vector)
      pending.delete(m.id)
    } else if (m.type === 'error') {
      if (m.id !== null && pending.has(m.id)) {
        pending.get(m.id)?.(null)
        pending.delete(m.id)
      } else {
        set({ state: 'error', progress: 0, message: m.message })
        disableDense(true)
      }
    }
  }
  worker.postMessage({ type: 'init' })
}

export function disableDense(keepError = false) {
  worker?.terminate()
  worker = null
  setDenseScorer(null)
  pending.forEach((r) => r(null))
  pending.clear()
  if (!keepError) set({ state: 'off', progress: 0 })
}

function embedQuery(text: string): Promise<number[] | null> {
  if (!worker) return Promise.resolve(null)
  const id = ++seq
  return new Promise((resolve) => {
    pending.set(id, resolve)
    worker!.postMessage({ type: 'embed', id, text })
    setTimeout(() => {
      if (pending.has(id)) {
        pending.delete(id)
        resolve(null)
      }
    }, 8000)
  })
}

async function scoreQuery(text: string): Promise<Map<string, number> | null> {
  const v = await embedQuery(text.slice(0, 1200))
  if (!v || !kb) return null
  const out = new Map<string, number>()
  for (const [id, w] of Object.entries(kb)) {
    let s = 0
    for (let i = 0; i < v.length; i += 1) s += v[i] * w[i]
    out.set(id, s)
  }
  return out
}

export const useDenseStatus = () =>
  useSyncExternalStore(
    (l) => {
      listeners.add(l)
      return () => listeners.delete(l)
    },
    () => status,
    () => status,
  )
