/**
 * Cache Storage is "best effort" by default: a browser short of disk space may delete it,
 * and the on-device model with it. Asking for persistent storage exempts this site.
 * The browser decides (Chrome silently, Firefox by asking), so a refusal is a normal result.
 */
export type Persistence = 'granted' | 'denied' | 'unavailable'

export async function requestPersistence(): Promise<Persistence> {
  const storage = navigator.storage as StorageManager | undefined
  if (!storage?.persist) return 'unavailable'
  try {
    if (await storage.persisted()) return 'granted'
    return (await storage.persist()) ? 'granted' : 'denied'
  } catch {
    return 'unavailable'
  }
}
