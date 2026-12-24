import { describe, expect, it } from 'vitest'
import { bandSquares, buildShareText } from './share.ts'

describe('buildShareText', () => {
  it('formats dive number, total, depth, one square per prompt and the streak', () => {
    const text = buildShareText({ number: 12, points: [45, 70, 3, 22, 95, 41, 30], streak: 12 })
    expect(text).toBe(
      'Paint the Brain · Dive #12\n' + '306/700 · 30.6 mm, white matter\n' + '🟧🟦⬜🟨🟥🟧🟨\n' + '12-day streak\n',
    )
  })

  it('omits a zero streak and appends an optional url', () => {
    const text = buildShareText({ number: 1, points: [0, 0, 0, 0, 0, 0, 0], streak: 0, url: 'https://example.com' })
    expect(text.split('\n')).toEqual([
      'Paint the Brain · Dive #1',
      '0/700 · 0.0 mm, scalp',
      '⬜⬜⬜⬜⬜⬜⬜',
      'https://example.com',
      '',
    ])
  })

  it('reaches the deep core with a perfect dive', () => {
    expect(buildShareText({ number: 3, points: Array(7).fill(100), streak: 1 })).toContain(
      '700/700 · 70.0 mm, deep nuclei and thalamus',
    )
  })

  it('band squares follow the rating bands (20-point steps)', () => {
    expect(bandSquares([0, 19, 20, 39, 40, 59, 60, 79, 80, 100])).toBe('⬜⬜🟨🟨🟧🟧🟦🟦🟥🟥')
  })

  it('reveals no term or location', () => {
    const text = buildShareText({ number: 3, points: [50, 50, 50, 50, 50, 50, 50], streak: 2 })
    expect(text).not.toMatch(/left|right|anterior|posterior|superior|inferior|sagittal|coronal|axial|side|top|back/i)
  })
})
