/** Aggregate statistics over the saved history of finished dives, for the stats screen. */
import { depthMm } from './dive.ts'
import { BANDS, bandIndex } from './rating.ts'
import { scoresByDate, type History } from './save.ts'
import { computeStreaks } from './streak.ts'

export interface RecentGame {
  date: string
  number: number
  total: number
  depth: number
}

export interface Stats {
  played: number
  /** mean dive total (0-700) rounded to a whole number; null with no games */
  average: number | null
  /** deepest dive in mm; null with no games */
  deepest: number | null
  current: number
  best: number
  /** prompts per rating band (BANDS order), over every finished prompt */
  distribution: number[]
  /** most recent first */
  recent: RecentGame[]
}

export function computeStats(history: History, today: string, recentLimit = 10): Stats {
  const dates = Object.keys(history).sort().reverse()
  const distribution = BANDS.map(() => 0)
  let sum = 0
  let max = 0
  for (const d of dates) {
    const e = history[d]
    sum += e.total
    max = Math.max(max, e.total)
    for (const p of e.points) distribution[bandIndex(p)]++
  }
  const { current, best } = computeStreaks(scoresByDate(history), today)
  return {
    played: dates.length,
    average: dates.length ? Math.floor(sum / dates.length + 0.5) : null,
    deepest: dates.length ? depthMm(max) : null,
    current,
    best,
    distribution,
    recent: dates.slice(0, recentLimit).map((date) => {
      const e = history[date]
      return { date, number: e.number, total: e.total, depth: depthMm(e.total) }
    }),
  }
}
