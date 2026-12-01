import { env, pipeline, type FeatureExtractionPipeline } from '@huggingface/transformers'

/** Same model the browser worker uses, so offline and in-app scores match. */
export const EMBED_MODEL = 'Xenova/all-MiniLM-L6-v2'

// onnxruntime-node cannot open model files under a path containing spaces on Windows.
// Point KIRAYA_MODEL_CACHE at a space-free folder if that bites.
if (process.env.KIRAYA_MODEL_CACHE) env.cacheDir = process.env.KIRAYA_MODEL_CACHE

let pipe: FeatureExtractionPipeline | null = null

export async function embed(texts: string[]): Promise<number[][]> {
  pipe ??= (await pipeline('feature-extraction', EMBED_MODEL, { dtype: 'q8' })) as FeatureExtractionPipeline
  const out = await pipe(texts, { pooling: 'mean', normalize: true })
  return out.tolist() as number[][]
}

export const cosine = (a: number[], b: number[]) => {
  let s = 0
  for (let i = 0; i < a.length; i += 1) s += a[i] * b[i]
  return s
}
