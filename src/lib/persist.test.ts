import { afterEach, describe, expect, it, vi } from 'vitest'
import { requestPersistence } from './persist'

vi.mock('@mlc-ai/web-llm', () => ({ CreateWebWorkerMLCEngine: vi.fn(async () => ({ unload: vi.fn() })) }))

const withStorage = (storage: unknown, gpu?: unknown) => vi.stubGlobal('navigator', { storage, gpu })

afterEach(() => vi.unstubAllGlobals())

describe('persistent storage', () => {
  it('reports what the browser decided', async () => {
    withStorage({ persisted: async () => false, persist: async () => true })
    expect(await requestPersistence()).toBe('granted')
    withStorage({ persisted: async () => false, persist: async () => false })
    expect(await requestPersistence()).toBe('denied')
  })

  it('does not ask again once granted', async () => {
    const persist = vi.fn(async () => true)
    withStorage({ persisted: async () => true, persist })
    expect(await requestPersistence()).toBe('granted')
    expect(persist).not.toHaveBeenCalled()
  })

  it('copes with browsers that lack it or throw', async () => {
    withStorage(undefined)
    expect(await requestPersistence()).toBe('unavailable')
    withStorage({ persisted: async () => { throw new Error('blocked') }, persist: async () => true })
    expect(await requestPersistence()).toBe('unavailable')
  })

  it('is requested when the on-device model is downloaded, and never blocks the download', async () => {
    const persist = vi.fn(() => new Promise<boolean>(() => {})) // an unanswered permission prompt
    withStorage({ persisted: async () => false, persist }, { requestAdapter: async () => ({ features: new Set(['shader-f16']) }) })
    vi.stubGlobal('Worker', class {})
    const { loadLocalModel } = await import('./localLlm')
    await loadLocalModel('small')
    expect(persist).toHaveBeenCalledOnce()
  })
})
