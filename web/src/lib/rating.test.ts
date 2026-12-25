import { describe, expect, it } from 'vitest'
import { BANDS, bandFor, bandIndex, bandRange, NEAR_PERFECT_SCORE, RANDOM_SCORE } from './rating.ts'

describe('rating bands', () => {
  it('covers 0..100 contiguously in five bands', () => {
    expect(BANDS).toHaveLength(5)
    expect(BANDS[0].min).toBe(0)
    expect(BANDS[4].max).toBe(100)
    for (let k = 1; k < BANDS.length; k++) expect(BANDS[k].min).toBe(BANDS[k - 1].max + 1)
  })
  it('maps band edges', () => {
    expect([0, 19, 20, 39, 40, 59, 60, 79, 80, 100].map(bandIndex)).toEqual([0, 0, 1, 1, 2, 2, 3, 3, 4, 4])
  })
  it('clamps out-of-range and non-finite scores', () => {
    expect(bandIndex(-3)).toBe(0)
    expect(bandIndex(140)).toBe(4)
    expect(bandIndex(Number.NaN)).toBe(0)
  })
  it('puts the calibration anchors where expected', () => {
    expect(bandFor(RANDOM_SCORE).name).toBe('Static')
    expect(bandFor(NEAR_PERFECT_SCORE).name).toBe('Bullseye')
    expect(bandRange(BANDS[2])).toBe('40–59')
  })
})
