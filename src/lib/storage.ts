/** localStorage that never throws: private windows, blocked storage and quota errors all degrade to memory. */
const memory = new Map<string, string>()

export function load<T>(key: string, fallback: T): T {
  try {
    const raw = window.localStorage.getItem(key) ?? memory.get(key) ?? null
    return raw === null ? fallback : (JSON.parse(raw) as T)
  } catch {
    const raw = memory.get(key)
    try {
      return raw ? (JSON.parse(raw) as T) : fallback
    } catch {
      return fallback
    }
  }
}

export function save(key: string, value: unknown): boolean {
  const raw = JSON.stringify(value)
  memory.set(key, raw)
  try {
    window.localStorage.setItem(key, raw)
    return true
  } catch {
    return false
  }
}

export function remove(key: string) {
  memory.delete(key)
  try {
    window.localStorage.removeItem(key)
  } catch {
    /* storage unavailable */
  }
}

/** sessionStorage for secrets that must not outlive the tab. */
export const session = {
  get(key: string): string | null {
    try {
      return window.sessionStorage.getItem(key)
    } catch {
      return memory.get(`s:${key}`) ?? null
    }
  },
  set(key: string, value: string | null) {
    try {
      if (value === null) window.sessionStorage.removeItem(key)
      else window.sessionStorage.setItem(key, value)
    } catch {
      if (value === null) memory.delete(`s:${key}`)
      else memory.set(`s:${key}`, value)
    }
  },
}
