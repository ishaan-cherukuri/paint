import { describe, expect, it } from 'vitest'
import fixtures from '../../../shared/fixtures/scoring.json'
import { VIEWS, decodeBitset, decodeUint8, decodeView, encodeBitset, type Dims, type Masks, type TermJSON, type View } from './puzzle.ts'
import { components4, halo, largestMissedRegion, pointsFromD, truthLevels, viewScore, type MissedRegion, type ViewScore } from './scoring.ts'

interface FixtureView {
  w: number
  h: number
  brain: string
  answer: string
  painted: string
  overlay: string
  labels: string
}
interface FixtureCase {
  name: string
  description: string
  regions: string[]
  views: Record<View, FixtureView>
  expected: { views: Record<View, ViewScore>; missed: MissedRegion | null }
}

const cases = (fixtures as unknown as { cases: FixtureCase[] }).cases

function decode(c: FixtureCase) {
  const brain = {} as Masks
  const answer = {} as Masks
  const painted = {} as Masks
  const overlay = {} as Masks
  const labels = {} as Masks
  const dims = {} as Record<View, Dims>
  for (const v of VIEWS) {
    const g = c.views[v]
    const n = g.w * g.h
    brain[v] = decodeBitset(g.brain, n)
    answer[v] = decodeBitset(g.answer, n)
    painted[v] = decodeUint8(g.painted, n)
    overlay[v] = decodeUint8(g.overlay, n)
    labels[v] = decodeUint8(g.labels, n)
    dims[v] = { w: g.w, h: g.h }
  }
  return { brain, answer, painted, overlay, labels, dims }
}

describe('parity with pipeline/paint_pipeline/scoring.py (shared/fixtures/scoring.json)', () => {
  it('has at least 25 cases incl. 6 real puzzles', () => {
    expect(cases.length).toBeGreaterThanOrEqual(25)
    expect(cases.filter((c) => c.name.startsWith('real_')).length).toBe(6)
  })

  it.each(cases.map((c) => [c.name, c] as const))('%s', (_name, c) => {
    const { brain, answer, painted, overlay, labels, dims } = decode(c)
    for (const v of VIEWS) expect(viewScore(painted[v], answer[v], overlay[v], brain[v], dims[v])).toEqual(c.expected.views[v])
    expect(largestMissedRegion(painted, answer, labels, c.regions, dims)).toEqual(c.expected.missed)
  })
})

describe('scoring rules', () => {
  const m = (...xs: number[]) => Uint8Array.from(xs)

  it('splits the answer into overlay terciles with the integer rule', () => {
    const all = m(1, 1, 1, 1, 1, 1)
    expect(truthLevels(all, m(60, 10, 50, 20, 40, 30))).toEqual(m(3, 1, 3, 1, 2, 2))
    expect(truthLevels(all, m(9, 9, 9, 9, 9, 9))).toEqual(m(3, 3, 3, 3, 3, 3)) // ties -> top
    // n = 5: q1 = v[1] = 20, q2 = v[3] = 40; non-answer cells 0
    expect(truthLevels(m(0, 1, 1, 1, 1, 1), m(60, 10, 50, 20, 40, 30))).toEqual(m(0, 1, 3, 2, 3, 2))
    expect(truthLevels(m(0, 0), m(5, 5))).toEqual(m(0, 0))
  })

  it('halo is a 2-cell 8-connected ring inside the brain, paint there counts a quarter', () => {
    const dims = { w: 9, h: 9 }
    const a = new Uint8Array(81)
    a[40] = 1
    const brain = new Uint8Array(81).fill(1)
    for (let r = 0; r < 9; r++) brain[r * 9] = 0
    const ring = halo(a, brain, dims)
    expect(ring.reduce((x, y) => x + y, 0)).toBe(24)
    expect([ring[2 * 9 + 2], ring[6 * 9 + 6], ring[9 + 4], ring[40]]).toEqual([1, 1, 0, 0])
    const row = { w: 9, h: 1 }
    const ans = m(0, 0, 0, 0, 1, 0, 0, 0, 0)
    const full = new Uint8Array(9).fill(1)
    const zero = new Uint8Array(9)
    expect(viewScore(m(0, 0, 3, 0, 3, 0, 0, 0, 0), ans, zero, full, row).d).toBe(2 / 2.25)
    expect(viewScore(m(0, 3, 0, 0, 3, 0, 0, 0, 0), ans, zero, full, row).d).toBe(2 / 3)
  })

  it('maps D to points: 0 at 0.10, 100 from 0.70, rounded half up', () => {
    expect(pointsFromD(0)).toBe(0)
    expect(pointsFromD(0.1)).toBe(0)
    expect(pointsFromD(0.4)).toBe(50)
    expect(pointsFromD(0.7)).toBe(100)
    expect(pointsFromD(1)).toBe(100)
    expect(pointsFromD(0.1031)).toBe(1)
    expect(pointsFromD(0.1029)).toBe(0)
  })

  it('weights levels and ignores paint outside the brain', () => {
    const row = { w: 3, h: 1 }
    const a = m(1, 1, 0)
    const brain = m(1, 1, 0)
    const ov = m(0, 255, 0)
    expect(truthLevels(a, ov)).toEqual(m(2, 3, 0))
    expect(viewScore(m(2, 3, 3), a, ov, brain, row)).toEqual({ d: (2 * (32 * 32 + 40 * 40)) / (40 * 144), points: 100 })
    expect(viewScore(m(1, 1, 0), a, ov, brain, row).d).toBeCloseTo(0.72, 12)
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

describe('sanity on a real term (web/public/terms)', () => {
  const files = import.meta.glob<TermJSON>('../../public/terms/*.json', { import: 'default' })
  const first = Object.keys(files).sort()[0]

  it.runIf(first)('perfect shading 100, painting the whole brain 0', async () => {
    const t = await files[first]()
    for (const v of t.playable_views) {
      const g = decodeView(t.views[v])
      const dims = { w: g.w, h: g.h }
      const score = (levels: Uint8Array) => viewScore(levels, g.answer, g.overlay, g.brain, dims).points
      expect(score(truthLevels(g.answer, g.overlay))).toBe(100)
      expect(score(g.answer)).toBeGreaterThanOrEqual(90)
      expect(score(g.brain)).toBe(0)
      expect(score(g.brain.map((x) => 3 * x))).toBe(0)
    }
  })
})
