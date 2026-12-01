import { lazy, type ComponentType } from 'react'

/** Every page except Home is split into its own chunk and loaded on first visit. */
const LOADERS = {
  report: () => import('../pages/Report'),
  history: () => import('../pages/History'),
  law: () => import('../pages/Library'),
  benchmark: () => import('../pages/Benchmark'),
  method: () => import('../pages/Method'),
  notFound: () => import('../pages/NotFound'),
} satisfies Record<string, () => Promise<{ default: ComponentType }>>
type Key = keyof typeof LOADERS

/** Chunks already fetched render at once, with no loading state, so a pre-rendered page does not flash. */
const ready: Partial<Record<Key, ComponentType>> = {}

export function split(key: Key) {
  const Lazy = lazy(LOADERS[key])
  return function SplitPage() {
    const Loaded = ready[key]
    return Loaded ? <Loaded /> : <Lazy />
  }
}

/** Fetches the chunk for the page being opened before the first render. */
export async function preloadRoute(path: string) {
  const first = path.replace(/^\/+/, '').split('/')[0]
  const key: Key | null = first === '' ? null : first in LOADERS && first !== 'notFound' ? (first as Key) : 'notFound'
  if (!key) return
  try {
    ready[key] = (await LOADERS[key]()).default
  } catch {
    // Offline with nothing cached: the page's own loading state takes over.
  }
}
