/**
 * The only module that touches Web Storage. It never throws: blocked storage (privacy modes,
 * sandboxed iframes, `localStorage` getters that throw SecurityError), quota errors and
 * corrupted JSON all degrade to an in-memory copy for the rest of the session.
 *
 * Every write goes to memory first and is then written through to the backend if possible;
 * reads prefer the in-memory copy, so the app sees a consistent view even when the backend
 * rejects writes. All keys are namespaced with PREFIX.
 */

export const PREFIX = 'ptb:v2:'

/** The subset of the Storage interface we use (lets tests pass fakes). */
export interface KV {
  readonly length: number
  key(index: number): string | null
  getItem(key: string): string | null
  setItem(key: string, value: string): void
  removeItem(key: string): void
}

export interface SafeStore {
  get(key: string): string | null
  /** Returns true when the value reached persistent storage. */
  set(key: string, value: string): boolean
  remove(key: string): void
  /** Parsed JSON that passes `guard`, else null (corrupted entries are ignored, not thrown). */
  getJSON<T>(key: string, guard: (x: unknown) => x is T): T | null
  setJSON(key: string, value: unknown): boolean
  /** All namespaced keys (without the prefix), from memory and backend. */
  keys(): string[]
  /** Remove every namespaced key. */
  clearAll(): void
  /** False once the backend is unavailable or has rejected a write. */
  persistent(): boolean
}

export function createStore(getBackend: () => KV | null | undefined): SafeStore {
  /** key -> value, or null for a key removed this session (tombstone). */
  const mem = new Map<string, string | null>()
  let backend: KV | null = null
  let healthy = true
  try {
    backend = getBackend() ?? null
  } catch {
    backend = null
  }
  if (!backend) healthy = false

  const full = (key: string) => PREFIX + key

  function backendGet(key: string): string | null {
    if (!backend) return null
    try {
      return backend.getItem(full(key))
    } catch {
      healthy = false
      return null
    }
  }

  function get(key: string): string | null {
    if (mem.has(key)) return mem.get(key) ?? null
    return backendGet(key)
  }

  function set(key: string, value: string): boolean {
    mem.set(key, value)
    if (!backend) return false
    try {
      backend.setItem(full(key), value)
      return true
    } catch {
      healthy = false
      return false
    }
  }

  function remove(key: string): void {
    mem.set(key, null)
    if (!backend) return
    try {
      backend.removeItem(full(key))
    } catch {
      healthy = false
    }
  }

  function getJSON<T>(key: string, guard: (x: unknown) => x is T): T | null {
    const raw = get(key)
    if (raw === null) return null
    try {
      const parsed: unknown = JSON.parse(raw)
      return guard(parsed) ? parsed : null
    } catch {
      return null
    }
  }

  function setJSON(key: string, value: unknown): boolean {
    let raw: string
    try {
      raw = JSON.stringify(value)
    } catch {
      return false
    }
    return set(key, raw)
  }

  function keys(): string[] {
    const out = new Set<string>()
    if (backend) {
      try {
        for (let i = 0; i < backend.length; i++) {
          const k = backend.key(i)
          if (k !== null && k.startsWith(PREFIX)) out.add(k.slice(PREFIX.length))
        }
      } catch {
        healthy = false
      }
    }
    for (const [k, v] of mem) {
      if (v === null) out.delete(k)
      else out.add(k)
    }
    return [...out].sort()
  }

  function clearAll(): void {
    for (const k of keys()) remove(k)
  }

  return { get, set, remove, getJSON, setJSON, keys, clearAll, persistent: () => healthy }
}

/** The app-wide store, backed by localStorage when it is usable. */
export const store: SafeStore = createStore(() =>
  typeof localStorage === 'undefined' ? null : localStorage,
)
