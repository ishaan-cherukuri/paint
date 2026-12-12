import { describe, expect, it } from 'vitest'
import { cells, countdownWords, formatCountdown, formatMni, pct } from './format.ts'

describe('format', () => {
  it('pct rounds half up and clamps', () => {
    expect(pct(0.644)).toBe(64)
    expect(pct(0.645)).toBe(65)
    expect(pct(-1)).toBe(0)
    expect(pct(2)).toBe(100)
  })
  it('formatCountdown', () => {
    expect(formatCountdown(0)).toBe('00:00:00')
    expect(formatCountdown(-5)).toBe('00:00:00')
    expect(formatCountdown((6 * 3600 + 2 * 60 + 9) * 1000 + 999)).toBe('06:02:09')
    expect(formatCountdown(25 * 3600 * 1000)).toBe('25:00:00')
  })
  it('countdownWords', () => {
    expect(countdownWords(30_000)).toBe('less than a minute')
    expect(countdownWords(61_000)).toBe('1 minute')
    expect(countdownWords((3600 + 120) * 1000)).toBe('1 hour 2 minutes')
  })
  it('formatMni uses a true minus sign', () => {
    expect(formatMni([30, 0, -18])).toBe('30, 0, −18')
  })
  it('cells pluralises', () => {
    expect(cells(1)).toBe('1 cell')
    expect(cells(1234)).toBe('1,234 cells')
  })
})
