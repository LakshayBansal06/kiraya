import type { WebWorkerMLCEngine } from '@mlc-ai/web-llm'
import { useSyncExternalStore } from 'react'
import { requestPersistence, type Persistence } from './persist'

/**
 * Free generation: a small open model (Qwen2.5 Instruct) compiled for WebGPU by MLC and
 * run on the reader's own GPU. Downloaded once, cached by the browser, no key, no server.
 */
export const LOCAL_MODELS = {
  small: { label: 'Fast, less accurate', size: 'about 400 MB', f16: 'Qwen2.5-0.5B-Instruct-q4f16_1-MLC', f32: 'Qwen2.5-0.5B-Instruct-q4f32_1-MLC' },
  better: { label: 'Better', size: 'about 1 GB', f16: 'Qwen2.5-1.5B-Instruct-q4f16_1-MLC', f32: 'Qwen2.5-1.5B-Instruct-q4f32_1-MLC' },
} as const
export type LocalModelKey = keyof typeof LOCAL_MODELS

export type LocalStatus =
  | { state: 'unsupported'; reason: string }
  | { state: 'idle' }
  | { state: 'loading'; progress: number; text: string }
  | { state: 'ready'; model: LocalModelKey; storage: Persistence | null }
  | { state: 'error'; message: string }

let status: LocalStatus = { state: 'idle' }
const listeners = new Set<() => void>()
const set = (s: LocalStatus) => {
  status = s
  listeners.forEach((l) => l())
}

let engine: WebWorkerMLCEngine | null = null
let loading: Promise<void> | null = null

type GpuNavigator = Navigator & { gpu?: { requestAdapter: () => Promise<{ features: Set<string> } | null> } }

/** Checks WebGPU once; records why it is unavailable so the UI can say so plainly. */
export async function checkSupport(): Promise<{ ok: boolean; f16: boolean }> {
  const gpu = (navigator as GpuNavigator).gpu
  if (!gpu) {
    set({ state: 'unsupported', reason: 'This browser has no WebGPU. Recent Chrome or Edge on a laptop or desktop has it.' })
    return { ok: false, f16: false }
  }
  try {
    const adapter = await gpu.requestAdapter()
    if (!adapter) {
      set({ state: 'unsupported', reason: 'WebGPU is present but no usable graphics adapter was found.' })
      return { ok: false, f16: false }
    }
    if (status.state === 'unsupported') set({ state: 'idle' })
    return { ok: true, f16: adapter.features.has('shader-f16') }
  } catch {
    set({ state: 'unsupported', reason: 'WebGPU could not start on this device.' })
    return { ok: false, f16: false }
  }
}

export async function loadLocalModel(key: LocalModelKey) {
  if (status.state === 'ready' && status.model === key) return
  if (loading) return loading
  loading = (async () => {
    const support = await checkSupport()
    if (!support.ok) return
    set({ state: 'loading', progress: 0, text: 'Preparing' })
    // Not awaited: Firefox shows a prompt, and an unanswered one must not hold up the download.
    let storage: Persistence | null = null
    void requestPersistence().then((p) => {
      storage = p
      if (status.state === 'ready') set({ ...status, storage: p })
    })
    try {
      const { CreateWebWorkerMLCEngine } = await import('@mlc-ai/web-llm')
      if (engine) await engine.unload()
      const model = LOCAL_MODELS[key]
      engine = await CreateWebWorkerMLCEngine(new Worker(new URL('./llm.worker.ts', import.meta.url), { type: 'module' }), support.f16 ? model.f16 : model.f32, {
        initProgressCallback: (r) => set({ state: 'loading', progress: r.progress, text: r.text }),
      })
      set({ state: 'ready', model: key, storage })
    } catch (e) {
      engine = null
      set({ state: 'error', message: (e as Error).message || 'The model could not load.' })
    } finally {
      loading = null
    }
  })()
  return loading
}

export async function* generateLocal(messages: Array<{ role: 'system' | 'user' | 'assistant'; content: string }>, signal?: AbortSignal): AsyncGenerator<string> {
  if (!engine) throw new Error('The on-device model is not loaded.')
  const stream = await engine.chat.completions.create({ messages, stream: true, temperature: 0.2, max_tokens: 450 })
  for await (const chunk of stream) {
    if (signal?.aborted) {
      engine.interruptGenerate()
      return
    }
    const t = chunk.choices[0]?.delta?.content
    if (t) yield t
  }
}

export const useLocalStatus = () =>
  useSyncExternalStore(
    (l) => {
      listeners.add(l)
      return () => listeners.delete(l)
    },
    () => status,
    () => status,
  )
