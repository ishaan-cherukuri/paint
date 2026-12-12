import { describe, expect, it } from 'vitest'
import fixtures from '../../../shared/fixtures/scoring.json'
import { VIEWS, decodeBitset, decodeUint8, encodeBitset, type Dims, type Masks, type View } from './puzzle.ts'
import { components4, dice, largestMissedRegion, score, totalFromDices, type MissedRegion } from './scoring.ts'

interface FixtureView {
  w: number
  h: number
  brain: string
  answer: string
  painted: string
  labels: string
}
interface FixtureCase {
  name: string
  description: string
  regions: string[]
  views: Record<View, FixtureView>
  expected: { views: Record<View, number>; total: number; missed: MissedRegion | null }
}

const cases = (fixtures as unknown as { cases: FixtureCase[] }).cases

function decode(c: FixtureCase) {
  const brain = {} as Masks
  const answer = {} as Masks
  const painted = {} as Masks
  const labels = {} as Masks
  const dims = {} as Record<View, Dims>
  for (const v of VIEWS) {
    const g = c.views[v]
    const n = g.w * g.h
    brain[v] = decodeBitset(g.brain, n)
    answer[v] = decodeBitset(g.answer, n)
    painted[v] = decodeBitset(g.painted, n)
    labels[v] = decodeUint8(g.labels, n)
    dims[v] = { w: g.w, h: g.h }
  }
  return { brain, answer, painted, labels, dims }
}

describe('parity with pipeline/paint_pipeline/scoring.py (shared/fixtures/scoring.json)', () => {
  it('has at least 25 cases incl. 6 real puzzles', () => {
    expect(cases.length).toBeGreaterThanOrEqual(25)
    expect(cases.filter((c) => c.name.startsWith('real_')).length).toBe(6)
  })

  it.each(cases.map((c) => [c.name, c] as const))('%s', (_name, c) => {
    const { brain, answer, painted, labels, dims } = decode(c)
    const s = score(painted, answer, brain)
    for (const v of VIEWS) expect(Math.abs(s.views[v] - c.expected.views[v])).toBeLessThanOrEqual(1e-12)
    expect(s.total).toBe(c.expected.total)
    expect(largestMissedRegion(painted, answer, labels, c.regions, dims)).toEqual(c.expected.missed)
  })
})

describe('scoring rules', () => {
  const m = (...xs: number[]) => Uint8Array.from(xs)

  it('dice of two empty masks is 1', () => {
    expect(dice(m(0, 0), m(0, 0))).toBe(1)
    expect(dice(m(1, 0), m(0, 0))).toBe(0)
    expect(dice(m(1, 0, 1, 0), m(1, 1, 0, 0))).toBe(0.5)
  })

  it('rounds half up', () => {
    expect(totalFromDices([0.5, 0.5, 0.5])).toBe(50)
    expect(totalFromDices([0.375, 0, 0])).toBe(13)
    expect(totalFromDices([1, 1, 0])).toBe(67)
  })

  it('ignores paint outside the brain', () => {
    const brain = { sagittal: m(0, 1, 1), coronal: m(0, 1, 1), axial: m(0, 1, 1) }
    const ans = { sagittal: m(0, 1, 0), coronal: m(0, 1, 0), axial: m(0, 1, 0) }
    const paint = { sagittal: m(1, 1, 0), coronal: m(1, 1, 0), axial: m(1, 1, 0) }
    expect(score(paint, ans, brain).total).toBe(100)
  })

  it('uses 4-connectivity', () => {
    expect(components4(m(1, 0, 0, 1), { w: 2, h: 2 })).toEqual([[0], [3]])
    expect(components4(m(1, 1, 0, 1), { w: 2, h: 2 })).toEqual([[0, 1, 3]])
  })

  it('bitsets round-trip LSB-first with padding', () => {
    const mask = m(1, 0, 0, 0, 0, 0, 0, 0, 0, 1)
    const b64 = encodeBitset(mask)
    expect(b64).toBe('AQI=')
    expect(decodeBitset(b64, 10)).toEqual(mask)
  })
})
