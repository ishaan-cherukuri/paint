/**
 * Streaks over America/New_York puzzle dates. `history` maps "YYYY-MM-DD" -> score for every
 * day the player finished the puzzle. Dates after `today` are ignored.
 *
 * - current: consecutive played days ending today, or ending yesterday if today is not played
 *   yet (the streak is still alive until today's puzzle is missed); otherwise 0.
 * - best: longest run of consecutive played days (>= current).
 */
import { addDays, daysBetween, parseDate } from './date.ts'

export interface Streaks {
  current: number
  best: number
}

export function computeStreaks(history: Readonly<Record<string, number>>, today: string): Streaks {
  const played = new Set(
    Object.keys(history).filter((d) => parseDate(d) !== null && daysBetween(d, today) >= 0),
  )
  let start: string | null = null
  if (played.has(today)) start = today
  else if (played.has(addDays(today, -1))) start = addDays(today, -1)
  let current = 0
  if (start !== null) {
    for (let d = start; played.has(d); d = addDays(d, -1)) current++
  }
  const sorted = [...played].sort()
  let best = 0
  let run = 0
  for (let i = 0; i < sorted.length; i++) {
    run = i > 0 && daysBetween(sorted[i - 1], sorted[i]) === 1 ? run + 1 : 1
    best = Math.max(best, run)
  }
  return { current, best: Math.max(best, current) }
}
