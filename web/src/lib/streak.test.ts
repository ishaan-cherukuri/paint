import { describe, expect, it } from 'vitest'
import { computeStreaks } from './streak.ts'

describe('computeStreaks', () => {
  it('empty history', () => {
    expect(computeStreaks({}, '2026-12-12')).toEqual({ current: 0, best: 0 })
  })
  it('streak ending today', () => {
    const h = { '2026-12-10': 50, '2026-12-11': 60, '2026-12-12': 70 }
    expect(computeStreaks(h, '2026-12-12')).toEqual({ current: 3, best: 3 })
  })
  it('streak ending yesterday is still alive', () => {
    const h = { '2026-12-10': 50, '2026-12-11': 60 }
    expect(computeStreaks(h, '2026-12-12')).toEqual({ current: 2, best: 2 })
  })
  it('missed day breaks the current streak but best is kept', () => {
    const h = { '2026-12-01': 1, '2026-12-02': 1, '2026-12-03': 1, '2026-12-05': 1 }
    expect(computeStreaks(h, '2026-12-07')).toEqual({ current: 0, best: 3 })
    expect(computeStreaks(h, '2026-12-05')).toEqual({ current: 1, best: 3 })
  })
  it('a score of 0 still counts as played', () => {
    expect(computeStreaks({ '2026-12-12': 0 }, '2026-12-12')).toEqual({ current: 1, best: 1 })
  })
  it('crosses month/year boundaries and DST dates', () => {
    const h = { '2026-12-31': 1, '2027-01-01': 1, '2027-03-13': 1, '2027-03-14': 1, '2027-03-15': 1 }
    expect(computeStreaks(h, '2027-03-15')).toEqual({ current: 3, best: 3 })
    expect(computeStreaks({ '2026-10-31': 1, '2026-11-01': 1, '2026-11-02': 1 }, '2026-11-02')).toEqual({
      current: 3,
      best: 3,
    })
  })
  it('ignores future dates and junk keys', () => {
    const h = { '2026-12-12': 1, '2026-12-13': 1, nope: 5, '2026-13-01': 1 }
    expect(computeStreaks(h, '2026-12-12')).toEqual({ current: 1, best: 1 })
  })
})
