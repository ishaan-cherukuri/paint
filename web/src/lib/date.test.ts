import { describe, expect, it } from 'vitest'
import {
  addDays,
  daysBetween,
  etMidnightUtcMs,
  getActiveDate,
  msUntilNextPuzzle,
  parseDate,
  puzzleDateFor,
  puzzleNumberFor,
} from './date.ts'
import type { IndexJSON } from './puzzle.ts'

const H = 3_600_000
const M = 60_000
const at = (iso: string) => new Date(iso)

describe('puzzleDateFor (America/New_York calendar date)', () => {
  it('23:59 ET is still the same day, 00:00 ET is the next', () => {
    expect(puzzleDateFor(at('2026-12-12T23:59:00-05:00'))).toBe('2026-12-12')
    expect(puzzleDateFor(at('2026-12-13T00:00:00-05:00'))).toBe('2026-12-13')
    expect(puzzleDateFor(at('2026-07-04T23:59:59-04:00'))).toBe('2026-07-04')
    expect(puzzleDateFor(at('2026-07-05T00:00:00-04:00'))).toBe('2026-07-05')
  })

  it('a player in Tokyo gets the ET date, not their local date', () => {
    // 2026-12-13 09:00 in Tokyo (UTC+9) = 2026-12-12 19:00 ET
    expect(puzzleDateFor(at('2026-12-13T09:00:00+09:00'))).toBe('2026-12-12')
    // 2026-12-13 14:00 in Tokyo = 00:00 ET on the 13th
    expect(puzzleDateFor(at('2026-12-13T14:00:00+09:00'))).toBe('2026-12-13')
  })

  it('a player in Los Angeles gets the ET date', () => {
    // 2026-12-12 21:30 in LA (UTC-8) = 2026-12-13 00:30 ET
    expect(puzzleDateFor(at('2026-12-12T21:30:00-08:00'))).toBe('2026-12-13')
    expect(puzzleDateFor(at('2026-12-12T20:59:00-08:00'))).toBe('2026-12-12')
  })
})

describe('msUntilNextPuzzle', () => {
  it('ordinary day: 00:30 ET -> 23h30m', () => {
    expect(msUntilNextPuzzle(at('2026-12-12T00:30:00-05:00'))).toBe(23 * H + 30 * M)
  })

  it('one minute before midnight', () => {
    expect(msUntilNextPuzzle(at('2026-12-12T23:59:00-05:00'))).toBe(1 * M)
    expect(msUntilNextPuzzle(at('2026-12-13T00:00:00-05:00'))).toBe(24 * H)
  })

  it('fall back 2026-11-01: the 25-hour ET day', () => {
    // day before the transition is a normal 24h day
    expect(msUntilNextPuzzle(at('2026-10-31T00:30:00-04:00'))).toBe(23 * H + 30 * M)
    // 00:30 EDT on Nov 1 -> 00:00 EST on Nov 2 is 24h30m (clocks repeat 01:00-02:00)
    expect(msUntilNextPuzzle(at('2026-11-01T00:30:00-04:00'))).toBe(24 * H + 30 * M)
    // 01:30 EST (the second 01:30) on Nov 1
    expect(msUntilNextPuzzle(at('2026-11-01T01:30:00-05:00'))).toBe(22 * H + 30 * M)
    expect(etMidnightUtcMs('2026-11-01')).toBe(Date.parse('2026-11-01T04:00:00Z'))
    expect(etMidnightUtcMs('2026-11-02')).toBe(Date.parse('2026-11-02T05:00:00Z'))
  })

  it('spring forward 2027-03-14: the 23-hour ET day', () => {
    expect(msUntilNextPuzzle(at('2027-03-13T00:30:00-05:00'))).toBe(23 * H + 30 * M)
    // 00:30 EST on Mar 14 -> 00:00 EDT on Mar 15 is 22h30m (02:00-03:00 skipped)
    expect(msUntilNextPuzzle(at('2027-03-14T00:30:00-05:00'))).toBe(22 * H + 30 * M)
    expect(msUntilNextPuzzle(at('2027-03-14T03:30:00-04:00'))).toBe(20 * H + 30 * M)
    expect(etMidnightUtcMs('2027-03-14')).toBe(Date.parse('2027-03-14T05:00:00Z'))
    expect(etMidnightUtcMs('2027-03-15')).toBe(Date.parse('2027-03-15T04:00:00Z'))
  })

  it('from Tokyo the countdown targets ET midnight', () => {
    // 2026-12-13 13:00 Tokyo = 2026-12-12 23:00 ET -> 1h
    expect(msUntilNextPuzzle(at('2026-12-13T13:00:00+09:00'))).toBe(1 * H)
  })
})

describe('getActiveDate', () => {
  const now = at('2026-12-12T12:00:00-05:00')
  it('honors ?date= only in dev', () => {
    expect(getActiveDate(now, '?date=2027-01-05', true)).toBe('2027-01-05')
    expect(getActiveDate(now, '?date=2027-01-05', false)).toBe('2026-12-12')
  })
  it('ignores malformed overrides', () => {
    expect(getActiveDate(now, '?date=2027-02-30', true)).toBe('2026-12-12')
    expect(getActiveDate(now, '?date=tomorrow', true)).toBe('2026-12-12')
    expect(getActiveDate(now, '', true)).toBe('2026-12-12')
  })
})

describe('calendar helpers', () => {
  it('daysBetween counts calendar days, across DST and years', () => {
    expect(daysBetween('2026-12-12', '2026-12-12')).toBe(0)
    expect(daysBetween('2026-12-12', '2027-01-20')).toBe(39)
    expect(daysBetween('2027-03-13', '2027-03-15')).toBe(2)
    expect(daysBetween('2026-11-02', '2026-10-31')).toBe(-2)
  })
  it('addDays and parseDate', () => {
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01')
    expect(addDays('2028-03-01', -1)).toBe('2028-02-29')
    expect(parseDate('2026-02-29')).toBeNull()
    expect(parseDate('2026-2-01')).toBeNull()
  })
  it('puzzle number lookup from index.json', () => {
    const index: IndexJSON = {
      schema_version: 1,
      puzzles: [
        { date: '2026-12-12', number: 1, id: 'a' },
        { date: '2026-12-13', number: 2, id: 'b' },
      ],
    }
    expect(puzzleNumberFor(index, '2026-12-13')).toBe(2)
    expect(puzzleNumberFor(index, '2026-12-14')).toBeNull()
  })
})
