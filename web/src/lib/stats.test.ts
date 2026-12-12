import { describe, expect, it } from 'vitest'
import { computeStats } from './stats.ts'
import type { History, HistoryEntry } from './save.ts'

const e = (number: number, score: number, term = 't'): HistoryEntry => ({
  number,
  term,
  score,
  views: { sagittal: 0, coronal: 0, axial: 0 },
  submittedAt: '2026-12-12T12:00:00.000Z',
})

describe('computeStats', () => {
  it('handles an empty history', () => {
    expect(computeStats({}, '2026-12-14')).toEqual({
      played: 0,
      average: null,
      current: 0,
      best: 0,
      distribution: [0, 0, 0, 0, 0],
      recent: [],
    })
  })

  it('aggregates played, average, streaks, bands and recent order', () => {
    const h: History = {
      '2026-12-10': e(1, 5, 'pain'),
      '2026-12-12': e(3, 44, 'fear'),
      '2026-12-13': e(4, 61, 'reward'),
      '2026-12-14': e(5, 80, 'faces'),
    }
    const s = computeStats(h, '2026-12-14')
    expect(s.played).toBe(4)
    expect(s.average).toBe(48) // 190 / 4 = 47.5 -> 48
    expect(s.current).toBe(3)
    expect(s.best).toBe(3)
    expect(s.distribution).toEqual([1, 0, 1, 1, 1])
    expect(s.recent.map((r) => r.date)).toEqual(['2026-12-14', '2026-12-13', '2026-12-12', '2026-12-10'])
    expect(s.recent[0]).toEqual({ date: '2026-12-14', number: 5, term: 'faces', score: 80, band: 4 })
  })

  it('limits the recent list', () => {
    const h: History = {}
    for (let d = 1; d <= 9; d++) h[`2026-12-0${d}`] = e(d, 10 * d)
    const s = computeStats(h, '2026-12-09', 3)
    expect(s.recent.map((r) => r.number)).toEqual([9, 8, 7])
    expect(s.played).toBe(9)
  })
})
