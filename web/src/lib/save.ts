/**
 * Saved game state on top of storage.ts: the in-progress painting per date and the history of
 * submitted results. Paintings are stored as base64 bitsets (puzzle.ts encoding).
 *
 *   ptb:v1:progress:<date> -> { v: 1, views: { sagittal: b64, coronal: b64, axial: b64 }, step?: 0|1|2 }
 *   ptb:v1:history         -> { "<date>": HistoryEntry, ... }
 *   ptb:v1:landing         -> "YYYY-MM-DD" (the last day the landing screen was shown)
 */
import { decodeBitset, encodeBitset, VIEWS, type Dims, type Masks, type View } from './puzzle.ts'
import { store as defaultStore, type SafeStore } from './storage.ts'

export interface HistoryEntry {
  number: number
  term: string
  score: number
  views: Record<View, number>
  /** base64 bitsets of the submitted painting */
  painting?: Record<View, string>
  submittedAt: string
}

export type History = Record<string, HistoryEntry>

interface ProgressJSON {
  v: 1
  views: Record<View, string>
  /** the view being painted (0 side, 1 back, 2 top); missing in saves from before steps */
  step?: number
}

export interface Progress {
  masks: Masks
  step: number
}

const progressKey = (date: string) => `progress:${date}`
const HISTORY_KEY = 'history'
const LANDING_KEY = 'landing'

const isObj = (x: unknown): x is Record<string, unknown> =>
  typeof x === 'object' && x !== null && !Array.isArray(x)

function isViewRecord<T>(x: unknown, item: (y: unknown) => y is T): x is Record<View, T> {
  return isObj(x) && VIEWS.every((v) => item(x[v]))
}
const isString = (x: unknown): x is string => typeof x === 'string'
const isFiniteNum = (x: unknown): x is number => typeof x === 'number' && Number.isFinite(x)

function isProgress(x: unknown): x is ProgressJSON {
  return isObj(x) && x.v === 1 && isViewRecord(x.views, isString)
}

export function isHistoryEntry(x: unknown): x is HistoryEntry {
  return (
    isObj(x) &&
    isFiniteNum(x.number) &&
    isString(x.term) &&
    isFiniteNum(x.score) &&
    isViewRecord(x.views, isFiniteNum) &&
    isString(x.submittedAt) &&
    (x.painting === undefined || isViewRecord(x.painting, isString))
  )
}

function isHistoryObject(x: unknown): x is Record<string, unknown> {
  return isObj(x)
}

/** Encode a painting for storage. */
export function encodePainting(masks: Masks): Record<View, string> {
  return {
    sagittal: encodeBitset(masks.sagittal),
    coronal: encodeBitset(masks.coronal),
    axial: encodeBitset(masks.axial),
  }
}

/** Decode a stored painting; null if any view is malformed for these dims. */
export function decodePainting(
  enc: Record<View, string>,
  dims: Record<View, Dims>,
): Masks | null {
  try {
    const out = {} as Masks
    for (const v of VIEWS) out[v] = decodeBitset(enc[v], dims[v].w * dims[v].h)
    return out
  } catch {
    return null
  }
}

export function createSave(s: SafeStore = defaultStore) {
  return {
    loadProgress(date: string, dims: Record<View, Dims>): Progress | null {
      const p = s.getJSON(progressKey(date), isProgress)
      const masks = p ? decodePainting(p.views, dims) : null
      return p && masks ? { masks, step: isFiniteNum(p.step) ? p.step : 0 } : null
    },
    saveProgress(date: string, masks: Masks, step = 0): boolean {
      const body: ProgressJSON = { v: 1, views: encodePainting(masks), step }
      return s.setJSON(progressKey(date), body)
    },
    /** The last date the landing screen was shown, or null. */
    landingSeen(): string | null {
      return s.get(LANDING_KEY)
    },
    markLandingSeen(date: string): void {
      s.set(LANDING_KEY, date)
    },
    clearProgress(date: string): void {
      s.remove(progressKey(date))
    },
    /** Valid entries only; corrupted entries are dropped. */
    loadHistory(): History {
      const raw = s.getJSON(HISTORY_KEY, isHistoryObject) ?? {}
      const out: History = {}
      for (const [date, e] of Object.entries(raw)) if (isHistoryEntry(e)) out[date] = e
      return out
    },
    /** Records a result. Returns false (and changes nothing) if `date` already has one. */
    saveResult(date: string, entry: HistoryEntry): boolean {
      const h = this.loadHistory()
      if (h[date]) return false
      h[date] = entry
      s.setJSON(HISTORY_KEY, h)
      return true
    },
    resultFor(date: string): HistoryEntry | null {
      return this.loadHistory()[date] ?? null
    },
    /** Dev helper: forget the result and progress of one date. */
    resetDate(date: string): void {
      const h = this.loadHistory()
      delete h[date]
      s.setJSON(HISTORY_KEY, h)
      s.remove(progressKey(date))
    },
    resetAll(): void {
      s.clearAll()
    },
    /** What this device holds, for the About page: saved results and unfinished paintings. */
    summary(): { games: number; unfinished: number } {
      const keys = s.keys()
      return {
        games: Object.keys(this.loadHistory()).length,
        unfinished: keys.filter((k) => k.startsWith('progress:')).length,
      }
    },
    /**
     * "Clear my data": removes every ptb:v1:* key (history, streak source, unfinished paintings)
     * through storage.ts and nothing else. Returns how many keys were removed.
     */
    deleteAll(): number {
      const n = s.keys().length
      s.clearAll()
      return n
    },
  }
}

export type Save = ReturnType<typeof createSave>
export const save: Save = createSave()

/** date -> score, the shape streak.ts expects. */
export function scoresByDate(h: History): Record<string, number> {
  const out: Record<string, number> = {}
  for (const [d, e] of Object.entries(h)) out[d] = e.score
  return out
}
