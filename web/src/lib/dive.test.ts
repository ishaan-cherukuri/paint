import { describe, expect, it } from 'vitest'
import { depthMm, diveState, diveTotal, formatDepth, LAYERS, layerAt, MAX_TOTAL, PROMPT_MS, promptPoints, remainingMs } from './dive.ts'
import { viewScore } from './scoring.ts'

describe('dive scoring', () => {
  it('scores a prompt on the v2 curve of weighted Dice, empty = 0', () => {
    expect(promptPoints(1, 10)).toBe(100)
    expect(promptPoints(0.7, 10)).toBe(100)
    expect(promptPoints(0.4, 10)).toBe(50)
    expect(promptPoints(0.1, 10)).toBe(0)
    expect(promptPoints(0.1031, 10)).toBe(1)
    expect(promptPoints(0.5, 0)).toBe(0)
    expect(promptPoints(Number.NaN, 3)).toBe(0)
    // D of an empty painting against an empty answer is 1, but an empty view still scores 0
    const empty = new Uint8Array(4)
    expect(promptPoints(viewScore(empty, empty, empty, empty, { w: 2, h: 2 }).d, 0)).toBe(0)
  })

  it('totals 7 prompts out of 700', () => {
    expect(MAX_TOTAL).toBe(700)
    expect(diveTotal([100, 100, 100, 100, 100, 100, 100])).toBe(700)
    expect(diveTotal([62, 0, 45, 13, 80, 7, 9])).toBe(216)
    expect(diveTotal([])).toBe(0)
  })

  it('maps points to depth, 0.1 mm per point, 700 = 70 mm', () => {
    expect(depthMm(0)).toBe(0)
    expect(depthMm(412)).toBeCloseTo(41.2)
    expect(depthMm(700)).toBe(70)
    expect(depthMm(900)).toBe(70)
    expect(formatDepth(depthMm(412))).toBe('41.2 mm')
  })

  it('names the layer a depth falls in, scalp to deep core', () => {
    expect(layerAt(0).name).toBe('Scalp')
    expect(layerAt(70).name).toBe('Deep nuclei and thalamus')
    for (let i = 1; i < LAYERS.length; i++) {
      expect(LAYERS[i].from).toBeGreaterThan(LAYERS[i - 1].from)
      expect(layerAt(LAYERS[i].from)).toBe(LAYERS[i])
      expect(layerAt(LAYERS[i].from - 0.1)).toBe(LAYERS[i - 1])
    }
    expect(LAYERS.at(-1)!.from).toBeLessThan(70)
  })
})

describe('dive timer', () => {
  it('counts down from a stored deadline, clamped to [0, 30 s]', () => {
    expect(remainingMs(30_000, 0)).toBe(PROMPT_MS)
    expect(remainingMs(30_000, 12_500)).toBe(17_500)
    expect(remainingMs(30_000, 31_000)).toBe(0)
    // a clock moved backwards never grants more than 30 s
    expect(remainingMs(30_000, -60_000)).toBe(PROMPT_MS)
  })

  it('resumes a reloaded dive where it stood', () => {
    expect(diveState(0, null, 5)).toEqual({ kind: 'fresh', k: 0 })
    expect(diveState(3, { deadline: 40_000 }, 25_000)).toEqual({ kind: 'running', k: 3, remaining: 15_000 })
    expect(diveState(3, { deadline: 40_000 }, 40_000)).toEqual({ kind: 'expired', k: 3 })
    expect(diveState(3, { deadline: 40_000 }, 90_000)).toEqual({ kind: 'expired', k: 3 })
    expect(diveState(7, null, 0)).toEqual({ kind: 'done' })
    expect(diveState(7, { deadline: 1 }, 0)).toEqual({ kind: 'done' })
  })
})
