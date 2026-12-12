/**
 * Puzzle calendar: one puzzle per America/New_York calendar day, unlocked at 00:00 ET.
 * Dates are "YYYY-MM-DD" strings. No libraries: Intl.DateTimeFormat with timeZone only.
 */
import type { IndexEntry, IndexJSON } from './puzzle.ts'

export const PUZZLE_TZ = 'America/New_York'
const DAY_MS = 86_400_000
const DATE_RE = /^(\d{4})-(\d{2})-(\d{2})$/

const fmt = new Intl.DateTimeFormat('en-US', {
  timeZone: PUZZLE_TZ,
  hourCycle: 'h23',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
  second: '2-digit',
})

interface WallClock {
  year: number
  month: number
  day: number
  hour: number
  minute: number
  second: number
}

function wallClock(instantMs: number): WallClock {
  const parts: Record<string, number> = {}
  for (const p of fmt.formatToParts(new Date(instantMs))) {
    if (p.type !== 'literal') parts[p.type] = Number(p.value)
  }
  return {
    year: parts.year,
    month: parts.month,
    day: parts.day,
    hour: parts.hour % 24, // some engines render midnight as 24 even with h23
    minute: parts.minute,
    second: parts.second,
  }
}

const pad = (n: number, w = 2) => String(n).padStart(w, '0')

function formatDate(y: number, m: number, d: number): string {
  return `${pad(y, 4)}-${pad(m)}-${pad(d)}`
}

/** Parse "YYYY-MM-DD" to [y, m, d]; null if malformed or not a real calendar date. */
export function parseDate(s: string): [number, number, number] | null {
  const m = DATE_RE.exec(s)
  if (!m) return null
  const [y, mo, d] = [Number(m[1]), Number(m[2]), Number(m[3])]
  const t = new Date(Date.UTC(y, mo - 1, d))
  if (t.getUTCFullYear() !== y || t.getUTCMonth() !== mo - 1 || t.getUTCDate() !== d) return null
  return [y, mo, d]
}

function utcDay(s: string): number {
  const p = parseDate(s)
  if (!p) throw new Error(`invalid date ${JSON.stringify(s)}`)
  return Date.UTC(p[0], p[1] - 1, p[2])
}

/** The puzzle date (America/New_York calendar date) at instant `now`. */
export function puzzleDateFor(now: Date): string {
  const w = wallClock(now.getTime())
  return formatDate(w.year, w.month, w.day)
}

/** Calendar date arithmetic on "YYYY-MM-DD". */
export function addDays(date: string, n: number): string {
  const t = new Date(utcDay(date) + n * DAY_MS)
  return formatDate(t.getUTCFullYear(), t.getUTCMonth() + 1, t.getUTCDate())
}

/** Whole calendar days from a to b (b - a); negative if b is earlier. */
export function daysBetween(a: string, b: string): number {
  return Math.round((utcDay(b) - utcDay(a)) / DAY_MS)
}

/** ET offset from UTC at an instant, in ms (e.g. -5h for EST, -4h for EDT). */
function offsetMs(instantMs: number): number {
  const w = wallClock(instantMs)
  const asUtc = Date.UTC(w.year, w.month - 1, w.day, w.hour, w.minute, w.second)
  return asUtc - Math.floor(instantMs / 1000) * 1000
}

/** UTC instant (ms) of 00:00 ET on `date`, found by offset search (not by adding 24h). */
export function etMidnightUtcMs(date: string): number {
  const local = utcDay(date) // that wall-clock time read as if it were UTC
  // The true instant is local - offset(instant). Try the offsets in effect around that time
  // and keep the candidate whose ET wall clock really is 00:00 on `date`.
  const candidates = new Set<number>()
  for (const probe of [local - DAY_MS, local, local + DAY_MS]) candidates.add(local - offsetMs(probe))
  const hits = [...candidates]
    .filter((t) => {
      const w = wallClock(t)
      return formatDate(w.year, w.month, w.day) === date && w.hour === 0 && w.minute === 0
    })
    .sort((a, b) => a - b)
  if (hits.length === 0) throw new Error(`no 00:00 in ${PUZZLE_TZ} on ${date}`)
  return hits[0]
}

/** Milliseconds from `now` until the next puzzle unlocks (next 00:00 America/New_York). */
export function msUntilNextPuzzle(now: Date): number {
  return etMidnightUtcMs(addDays(puzzleDateFor(now), 1)) - now.getTime()
}

/**
 * The date whose puzzle to show. `?date=YYYY-MM-DD` overrides it only when `isDev` is true
 * (pass `import.meta.env.DEV`); in production the override is ignored.
 */
export function getActiveDate(now: Date, search: string, isDev: boolean): string {
  if (isDev) {
    const q = new URLSearchParams(search).get('date')
    if (q && parseDate(q)) return q
  }
  return puzzleDateFor(now)
}

export function puzzleEntryFor(index: IndexJSON, date: string): IndexEntry | null {
  return index.puzzles.find((p) => p.date === date) ?? null
}

export function puzzleNumberFor(index: IndexJSON, date: string): number | null {
  return puzzleEntryFor(index, date)?.number ?? null
}
