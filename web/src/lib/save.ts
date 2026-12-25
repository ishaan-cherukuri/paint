/**
 * Saved game state on top of storage.ts (never throws). The Daily Dive (docs/DIVE.md):
 *
 *   ptb:v2:dive:<date> -> DiveSave: finished prompts (with their paintings) and the prompt in
 *                         progress (its stored deadline and autosaved strokes)
 *   ptb:v2:history     -> { "<date>": HistoryEntry, ... }   one entry per finished dive
 *   ptb:v2:landing     -> "YYYY-MM-DD" (the last day the landing screen was shown)
 *
 * Only today's dive record is kept (paintings are for the results screen); history keeps the
 * scores for stats and streaks.
 */
import { diveTotal, PROMPTS_PER_DIVE, type PromptResult } from './dive.ts'
import { decodeBitset, decodeUint8, encodeBase64, VIEWS } from './puzzle.ts'
import { store as defaultStore, type SafeStore } from './storage.ts'

export interface HistoryEntry {
  number: number
  total: number
  /** points of the 7 prompts, in order */
  points: number[]
  finishedAt: string
}

export type History = Record<string, HistoryEntry>

export interface CurrentPrompt {
  /** epoch ms when the prompt's 30 s run out */
  deadline: number
  /** autosaved strokes: the prompt's view as paint levels (encodeView) */
  painting?: string
}

export interface DiveSave {
  v: 2
  number: number
  done: PromptResult[]
  current: CurrentPrompt | null
}

const diveKey = (date: string) => `dive:${date}`
const HISTORY_KEY = 'history'
const LANDING_KEY = 'landing'

const isObj = (x: unknown): x is Record<string, unknown> =>
  typeof x === 'object' && x !== null && !Array.isArray(x)
const isString = (x: unknown): x is string => typeof x === 'string'
const isFiniteNum = (x: unknown): x is number => typeof x === 'number' && Number.isFinite(x)

function isPromptResult(x: unknown): x is PromptResult {
  return (
    isObj(x) &&
    isString(x.id) &&
    isString(x.term) &&
    VIEWS.includes(x.view as never) &&
    isFiniteNum(x.dice) &&
    isFiniteNum(x.points) &&
    isString(x.painting)
  )
}

function isDiveSave(x: unknown): x is DiveSave {
  return (
    isObj(x) &&
    x.v === 2 &&
    isFiniteNum(x.number) &&
    Array.isArray(x.done) &&
    x.done.length <= PROMPTS_PER_DIVE &&
    x.done.every(isPromptResult) &&
    (x.current === null ||
      (isObj(x.current) &&
        isFiniteNum(x.current.deadline) &&
        (x.current.painting === undefined || isString(x.current.painting))))
  )
}

export function isHistoryEntry(x: unknown): x is HistoryEntry {
  return (
    isObj(x) &&
    isFiniteNum(x.number) &&
    isFiniteNum(x.total) &&
    Array.isArray(x.points) &&
    x.points.every(isFiniteNum) &&
    isString(x.finishedAt)
  )
}

/** Encode one view's painting (paint levels 0..3, one byte per cell) for storage. */
export const encodeView = (levels: Uint8Array): string => encodeBase64(levels)

/**
 * Decode a stored view painting; null if malformed for `n` cells. Saves from before paint
 * levels hold a bitset (ceil(n/8) bytes), read as level 1.
 */
export function decodeView(enc: string | undefined, n: number): Uint8Array | null {
  if (!enc) return null
  try {
    return decodeUint8(enc, n).map((x) => Math.min(3, x))
  } catch {
    try {
      return decodeBitset(enc, n)
    } catch {
      return null
    }
  }
}

export function createSave(s: SafeStore = defaultStore) {
  const write = (date: string, d: DiveSave) => s.setJSON(diveKey(date), d)
  const self = {
    loadDive(date: string): DiveSave | null {
      return s.getJSON(diveKey(date), isDiveSave)
    },
    /**
     * Starts the timer of the next prompt unless one is already running (a reload keeps the
     * first deadline). Returns the prompt in progress. Drops other days' dive records.
     */
    startPrompt(date: string, number: number, deadline: number): CurrentPrompt {
      const d = self.loadDive(date) ?? { v: 2, number, done: [], current: null }
      if (d.current) return d.current
      if (!d.done.length) for (const k of s.keys()) if (k.startsWith('dive:') && k !== diveKey(date)) s.remove(k)
      d.current = { deadline }
      write(date, d)
      return d.current
    },
    /** Autosave the strokes of the prompt in progress. */
    autosave(date: string, painting: string): void {
      const d = self.loadDive(date)
      if (!d?.current) return
      d.current.painting = painting
      write(date, d)
    },
    /**
     * Records a finished prompt (index `k`; ignored if it is not the next one, so a double
     * submit cannot record twice). After the 7th, writes the day to history.
     */
    finishPrompt(date: string, k: number, result: PromptResult): DiveSave | null {
      const d = self.loadDive(date)
      if (!d || d.done.length !== k) return d
      d.done.push(result)
      d.current = null
      write(date, d)
      if (d.done.length === PROMPTS_PER_DIVE) {
        const h = self.loadHistory()
        if (!h[date]) {
          const points = d.done.map((p) => p.points)
          h[date] = { number: d.number, total: diveTotal(points), points, finishedAt: new Date().toISOString() }
          s.setJSON(HISTORY_KEY, h)
        }
      }
      return d
    },
    /** The last date the landing screen was shown, or null. */
    landingSeen(): string | null {
      return s.get(LANDING_KEY)
    },
    markLandingSeen(date: string): void {
      s.set(LANDING_KEY, date)
    },
    /** Valid entries only; corrupted entries are dropped. */
    loadHistory(): History {
      const raw = s.getJSON(HISTORY_KEY, isObj) ?? {}
      const out: History = {}
      for (const [date, e] of Object.entries(raw)) if (isHistoryEntry(e)) out[date] = e
      return out
    },
    resultFor(date: string): HistoryEntry | null {
      return self.loadHistory()[date] ?? null
    },
    /** Dev helper: forget the dive and result of one date. */
    resetDate(date: string): void {
      const h = self.loadHistory()
      delete h[date]
      s.setJSON(HISTORY_KEY, h)
      s.remove(diveKey(date))
    },
    resetAll(): void {
      s.clearAll()
    },
    /** What this device holds, for the About page: finished dives and unfinished ones. */
    summary(): { games: number; unfinished: number } {
      const h = self.loadHistory()
      return {
        games: Object.keys(h).length,
        unfinished: s.keys().filter((k) => k.startsWith('dive:') && !h[k.slice(5)]).length,
      }
    },
    /**
     * "Clear my data": removes every ptb:v2:* key (history, streak source, dive in progress)
     * through storage.ts and nothing else. Returns how many keys were removed.
     */
    deleteAll(): number {
      const n = s.keys().length
      s.clearAll()
      return n
    },
  }
  return self
}

export type Save = ReturnType<typeof createSave>
export const save: Save = createSave()

/** date -> total, the shape streak.ts expects. */
export function scoresByDate(h: History): Record<string, number> {
  const out: Record<string, number> = {}
  for (const [d, e] of Object.entries(h)) out[d] = e.total
  return out
}
