import { describe, expect, it } from 'vitest'
import { buildShareText, viewRow } from './share.ts'
import { score } from './scoring.ts'
import type { Masks } from './puzzle.ts'

describe('buildShareText', () => {
  it('formats header, score/streak and one row per view', () => {
    const text = buildShareText({
      number: 12,
      term: 'fear',
      total: 71,
      streak: 12,
      views: { sagittal: 0.78, coronal: 0.64, axial: 0.72 },
    })
    expect(text).toBe(
      'Paint the Brain #12 · fear\n' +
        'Score 71 · 12-day streak\n' +
        'S 🟩🟩🟩🟩⬜ 78%\n' +
        'C 🟩🟩🟩⬜⬜ 64%\n' +
        'A 🟩🟩🟩🟩⬜ 72%\n',
    )
  })

  it('omits a zero streak and appends an optional url', () => {
    const text = buildShareText({
      number: 1,
      term: 'pain',
      total: 0,
      streak: 0,
      views: { sagittal: 0, coronal: 0, axial: 0 },
      url: 'https://example.com',
    })
    expect(text.split('\n')).toEqual([
      'Paint the Brain #1 · pain',
      'Score 0',
      'S ⬜⬜⬜⬜⬜ 0%',
      'C ⬜⬜⬜⬜⬜ 0%',
      'A ⬜⬜⬜⬜⬜ 0%',
      'https://example.com',
      '',
    ])
  })

  it('buckets: 5 squares, round half up, clamped', () => {
    expect(viewRow('sagittal', 1)).toBe('S 🟩🟩🟩🟩🟩 100%')
    expect(viewRow('coronal', 0.5)).toBe('C 🟩🟩🟩⬜⬜ 50%')
    expect(viewRow('axial', 0.09)).toBe('A ⬜⬜⬜⬜⬜ 9%')
    expect(viewRow('axial', 1.2)).toBe('A 🟩🟩🟩🟩🟩 100%')
  })

  it('reveals no location: identical scores from different paintings give identical text', () => {
    // 1x8 strip, answer in the middle; two paintings on opposite sides with the same overlap
    const u = (...xs: number[]) => Uint8Array.from(xs)
    const all = (m: Uint8Array): Masks => ({ sagittal: m, coronal: m, axial: m })
    const brain = all(u(1, 1, 1, 1, 1, 1, 1, 1))
    const answer = all(u(0, 0, 1, 1, 1, 1, 0, 0))
    const left = all(u(1, 1, 1, 1, 0, 0, 0, 0))
    const right = all(u(0, 0, 0, 0, 1, 1, 1, 1))
    const a = score(left, answer, brain)
    const b = score(right, answer, brain)
    expect(a).toEqual(b)
    const share = (s: typeof a) =>
      buildShareText({ number: 3, term: 'x', total: s.total, streak: 2, views: s.views })
    expect(share(a)).toBe(share(b))
    expect(share(a)).not.toMatch(/left|right|anterior|posterior|superior|inferior|\(/i)
  })
})
