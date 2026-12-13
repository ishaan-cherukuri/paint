import { describe, expect, it } from 'vitest'
import {
  analyzeView,
  centroid,
  describeView,
  displayRegion,
  heatColor,
  luminance,
  missedCells,
  missedSentence,
  outlinePath,
  peakPhrase,
  regionPhrase,
} from './reveal.ts'
import { dice, largestMissedRegion } from './scoring.ts'
import type { Masks } from './puzzle.ts'

// 4x3 grid
//  brain: all but the last column      answer:  . X X .      painted: X X . X
const w = 4
const h = 3
const brain = Uint8Array.from([1, 1, 1, 0, 1, 1, 1, 0, 1, 1, 1, 0])
const answer = Uint8Array.from([0, 1, 1, 0, 0, 1, 1, 0, 0, 0, 0, 0])
const painted = Uint8Array.from([1, 1, 0, 1, 0, 0, 0, 0, 0, 0, 0, 0]) // last cell outside brain
const overlay = Uint8Array.from([10, 200, 255, 0, 5, 150, 90, 0, 0, 0, 0, 0])
const labels = Uint8Array.from([0, 1, 2, 0, 0, 1, 1, 0, 0, 0, 0, 0])
const regions = ['none', 'Left Amygdala', 'Right Amygdala']

describe('analyzeView', () => {
  it('counts the clipped painting, the answer and the overlap like scoring does', () => {
    const a = analyzeView('coronal', painted, answer, brain, overlay, labels, regions)
    expect(a).toMatchObject({ painted: 2, truth: 4, overlap: 1, peakCell: 2, peakRegion: 'Right Amygdala' })
    const clipped = painted.map((v, i) => v & brain[i])
    expect(a.dice).toBeCloseTo(dice(clipped, answer))
  })
  it('handles a missing painting and an empty answer', () => {
    const a = analyzeView('axial', null, answer, brain, overlay, labels, regions)
    expect(a.painted).toBe(0)
    expect(a.dice).toBe(0)
    const e = analyzeView('axial', null, new Uint8Array(12), brain, overlay, labels, regions)
    expect(e).toMatchObject({ truth: 0, dice: 1, peakCell: -1, peakRegion: null })
  })
})

describe('descriptions', () => {
  it('describes a view in words', () => {
    const a = analyzeView('coronal', painted, answer, brain, overlay, labels, regions)
    expect(describeView(a, null)).toBe(
      'Coronal (back) view: you painted 2 cells; the true map covers 4 cells; 1 overlap (Dice 33%). ' +
        'Strongest true activation near Right Amygdala.',
    )
  })
  it('mentions an unpainted view and the outlined miss', () => {
    const a = analyzeView('sagittal', null, answer, brain, overlay, labels, regions)
    const s = describeView(a, { view: 'sagittal', region: 'Left Amygdala', cells: 3 })
    expect(s).toContain('you left this view unpainted')
    expect(s).toContain('Your biggest miss, Left Amygdala, is outlined in this view.')
    expect(describeView(a, { view: 'axial', region: 'X', cells: 3 })).not.toContain('biggest miss')
  })
  it('phrases unlabelled regions', () => {
    expect(regionPhrase('Unlabeled (outside Harvard-Oxford atlas)')).toBe('an unlabeled area (not in the atlas, such as the cerebellum or a boundary area)')
    expect(regionPhrase(null)).toMatch(/^an unlabeled area/)
    expect(regionPhrase('Unlabeled area (not in the atlas)')).toMatch(/^an unlabeled area \(not in the atlas/)
    expect(regionPhrase('Brain-Stem')).toBe('Brain-Stem')
  })
  it('builds the missed sentence', () => {
    expect(missedSentence({ view: 'coronal', region: 'Left Amygdala', cells: 40 })).toBe(
      'Biggest region you missed: Left Amygdala (back view)',
    )
    expect(missedSentence({ view: 'axial', region: null, cells: 12 })).toBe(
      'Biggest area you missed: an unlabelled 12-cell patch (top view)',
    )
    expect(missedSentence(null)).toMatch(/Nothing missed/)
  })
})

describe('missedCells', () => {
  it('returns the component largestMissedRegion chose', () => {
    const dims = { w, h }
    const masks = (m: Uint8Array): Masks => ({ sagittal: m, coronal: m, axial: m })
    const missed = largestMissedRegion(masks(painted), masks(answer), masks(labels), regions, {
      sagittal: dims,
      coronal: dims,
      axial: dims,
    })!
    expect(missed).toEqual({ view: 'sagittal', region: 'Left Amygdala', cells: 3 })
    expect(missedCells(painted, answer, dims, missed)).toEqual([2, 5, 6])
  })
})

describe('outlinePath', () => {
  it('traces a single cell', () => {
    expect(outlinePath([5], { w: 4, h: 3 })).toBe('M1 1H2M1 2H2M1 1V2M2 1V2')
  })
  it('merges collinear edges of a 2x1 block', () => {
    expect(outlinePath([0, 1], { w: 4, h: 3 })).toBe('M0 0H2M0 1H2M0 0V1M2 0V1')
  })
  it('centroid', () => {
    expect(centroid([0, 1], { w: 4, h: 3 })).toEqual([1, 0.5])
    expect(centroid([], { w: 4, h: 3 })).toEqual([0, 0])
  })
})

describe('heatColor', () => {
  it('is perceptually ordered: luminance strictly increases', () => {
    let prev = -1
    for (let k = 0; k <= 50; k++) {
      const l = luminance(heatColor(k / 50))
      expect(l).toBeGreaterThan(prev)
      prev = l
    }
  })
  it('clamps and hits the reserved --heat orange', () => {
    expect(heatColor(-1)).toEqual(heatColor(0))
    expect(heatColor(2)).toEqual([255, 244, 204])
    expect(heatColor(0.68)).toEqual([255, 138, 61])
  })
})

describe('display aliases for long atlas names', () => {
  it('maps the two long Harvard-Oxford names, keeping the side', () => {
    expect(displayRegion('Juxtapositional Lobule Cortex (formerly Supplementary Motor Cortex)')).toBe('Supplementary Motor Cortex')
    expect(displayRegion('Left Juxtapositional Lobule Cortex (formerly Supplementary Motor Cortex)')).toBe('Left Supplementary Motor Cortex')
    expect(displayRegion("Right Heschl's Gyrus (includes H1 and H2)")).toBe("Right Heschl's Gyrus")
    expect(displayRegion("Heschl's Gyrus (includes H1 and H2)")).toBe("Heschl's Gyrus")
  })
  it('leaves other names (and other parentheticals) alone', () => {
    expect(displayRegion('Left Amygdala')).toBe('Left Amygdala')
    expect(displayRegion('Left Lateral Occipital Cortex, superior division')).toBe('Left Lateral Occipital Cortex, superior division')
    expect(displayRegion('Unlabeled area (not in the atlas)')).toBe('Unlabeled area (not in the atlas)')
  })
  it('is used in the peak, missed sentence and descriptions', () => {
    const long = "Left Heschl's Gyrus (includes H1 and H2)"
    expect(regionPhrase(long)).toBe("Left Heschl's Gyrus")
    expect(peakPhrase({ region: long })).toBe("Left Heschl's Gyrus")
    expect(peakPhrase({ region: 'Right Amygdala', near: true })).toBe('near Right Amygdala')
    expect(peakPhrase({ region: 'Right Amygdala', near: false })).toBe('Right Amygdala')
    expect(missedSentence({ view: 'sagittal', region: 'Right Juxtapositional Lobule Cortex (formerly Supplementary Motor Cortex)', cells: 9 })).toBe(
      'Biggest region you missed: Right Supplementary Motor Cortex (side view)',
    )
    const a = analyzeView('sagittal', null, answer, brain, overlay, labels, regions)
    expect(describeView(a, { view: 'sagittal', region: long, cells: 3 })).toContain("Your biggest miss, Left Heschl's Gyrus, is outlined")
  })
})
