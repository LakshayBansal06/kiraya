/// <reference lib="webworker" />
import { pipeline, type FeatureExtractionPipeline } from '@huggingface/transformers'

const MODEL = 'Xenova/all-MiniLM-L6-v2'
let pipe: Promise<FeatureExtractionPipeline> | null = null

function load() {
  pipe ??= pipeline('feature-extraction', MODEL, {
    dtype: 'q8',
    progress_callback: (p: { status: string; progress?: number }) => {
      if (p.status === 'progress' && typeof p.progress === 'number') self.postMessage({ type: 'progress', progress: p.progress / 100 })
    },
  }) as Promise<FeatureExtractionPipeline>
  return pipe
}

self.onmessage = async (e: MessageEvent<{ type: 'init' } | { type: 'embed'; id: number; text: string }>) => {
  const msg = e.data
  try {
    const p = await load()
    if (msg.type === 'init') {
      self.postMessage({ type: 'ready' })
      return
    }
    const out = await p(msg.text, { pooling: 'mean', normalize: true })
    self.postMessage({ type: 'vector', id: msg.id, vector: Array.from(out.data as Float32Array) })
  } catch (err) {
    self.postMessage({ type: 'error', id: 'id' in msg ? msg.id : null, message: (err as Error).message })
  }
}
