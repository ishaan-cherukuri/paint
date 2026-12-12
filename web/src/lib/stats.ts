/** Aggregate statistics over the saved history, for the stats screen. */
import { BANDS, bandIndex } from './rating.ts'
import { scoresByDate, type History } from './save.ts'
import { computeStreaks } from './streak.ts'

export interface RecentGame {
  date: string
  number: number
  term: string
  score: number
  band: number
}

export interface Stats {
  played: number
  /** mean score rounded to a whole number; null with no games */
  average: number | null
  current: number
  best: number
  /** games per rating band (BANDS order) */
  distribution: number[]
  /** most recent first */
  recent: RecentGame[]
}

export function computeStats(history: History, today: string, recentLimit = 10): Stats {
  const dates = Object.keys(history).sort().reverse()
  const distribution = BANDS.map(() => 0)
  let sum = 0
  for (const d of dates) {
    const s = history[d].score
    sum += s
    distribution[bandIndex(s)]++
  }
  const { current, best } = computeStreaks(scoresByDate(history), today)
  return {
    played: dates.length,
    average: dates.length ? Math.floor(sum / dates.length + 0.5) : null,
    current,
    best,
    distribution,
    recent: dates.slice(0, recentLimit).map((date) => {
      const e = history[date]
      return { date, number: e.number, term: e.term, score: e.score, band: bandIndex(e.score) }
    }),
  }
}
