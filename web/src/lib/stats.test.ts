import { describe, expect, it } from 'vitest'
import { computeStats } from './stats.ts'
import type { History, HistoryEntry } from './save.ts'

const e = (number: number, points: number[]): HistoryEntry => ({
  number,
  total: points.reduce((a, b) => a + b, 0),
  points,
  finishedAt: '2026-12-12T12:00:00.000Z',
})

describe('computeStats', () => {
  it('handles an empty history', () => {
    expect(computeStats({}, '2026-12-14')).toEqual({
      played: 0,
      average: null,
      deepest: null,
      current: 0,
      best: 0,
      distribution: [0, 0, 0, 0, 0],
      recent: [],
    })
  })

  it('aggregates played, average, depth, streaks, prompt bands and recent order', () => {
    const h: History = {
      '2026-12-10': e(1, [5, 5, 5, 5, 5, 5, 5]),
      '2026-12-12': e(3, [44, 44, 44, 44, 44, 44, 44]),
      '2026-12-13': e(4, [61, 61, 61, 61, 61, 61, 61]),
      '2026-12-14': e(5, [80, 80, 80, 80, 80, 20, 0]),
    }
    const s = computeStats(h, '2026-12-14')
    expect(s.played).toBe(4)
    expect(s.average).toBe(298) // (35 + 308 + 427 + 420) / 4 = 297.5 -> 298
    expect(s.deepest).toBeCloseTo(42.7)
    expect(s.current).toBe(3)
    expect(s.best).toBe(3)
    expect(s.distribution).toEqual([8, 1, 7, 7, 5])
    expect(s.recent.map((r) => r.date)).toEqual(['2026-12-14', '2026-12-13', '2026-12-12', '2026-12-10'])
    expect(s.recent[0]).toEqual({ date: '2026-12-14', number: 5, total: 420, depth: 42 })
  })

  it('limits the recent list', () => {
    const h: History = {}
    for (let d = 1; d <= 9; d++) h[`2026-12-0${d}`] = e(d, [10 * d])
    const s = computeStats(h, '2026-12-09', 3)
    expect(s.recent.map((r) => r.number)).toEqual([9, 8, 7])
    expect(s.played).toBe(9)
  })
})
