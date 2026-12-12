/**
 * Scoring, an exact mirror of pipeline/paint_pipeline/scoring.py (parity-tested against
 * shared/fixtures/scoring.json). Rules:
 *
 * - dice(P, T) = 2|P∩T| / (|P| + |T|); 1.0 when |P| + |T| = 0 (two empty sets match).
 * - The painting is clipped to the brain before scoring: painting outside it is ignored.
 * - total = floor(100 * ((d_sagittal + d_coronal + d_axial) / 3) + 0.5)  (round half up).
 * - Largest missed region: 4-connected components of T & ~P per view; largest overall wins,
 *   ties -> view order sagittal, coronal, axial, then smallest first (row-major) cell index.
 *   region = most frequent nonzero label in it (ties -> smallest label index), null if none.
 */
import { VIEWS, type Dims, type Mask, type Masks, type View } from './puzzle.ts'

export interface ScoreResult {
  views: Record<View, number>
  total: number
}

export interface MissedRegion {
  view: View
  region: string | null
  cells: number
}

export function dice(painted: Mask, answer: Mask): number {
  if (painted.length !== answer.length) throw new Error('mask length mismatch')
  let p = 0
  let t = 0
  let both = 0
  for (let i = 0; i < answer.length; i++) {
    const a = answer[i] !== 0
    const b = painted[i] !== 0
    if (a) t++
    if (b) p++
    if (a && b) both++
  }
  if (p + t === 0) return 1.0
  return (2 * both) / (p + t)
}

export function totalFromDices(d: readonly [number, number, number]): number {
  const mean = (d[0] + d[1] + d[2]) / 3
  return Math.floor(100 * mean + 0.5)
}

export function clipToBrain(painted: Mask, brain: Mask): Mask {
  const out = new Uint8Array(painted.length)
  for (let i = 0; i < painted.length; i++) out[i] = painted[i] !== 0 && brain[i] !== 0 ? 1 : 0
  return out
}

export function score(painted: Masks, answer: Masks, brain: Masks): ScoreResult {
  const views = {} as Record<View, number>
  for (const v of VIEWS) views[v] = dice(clipToBrain(painted[v], brain[v]), answer[v])
  return { views, total: totalFromDices([views.sagittal, views.coronal, views.axial]) }
}

/** 4-connected components as sorted cell-index arrays, ordered by first (lowest) index. */
export function components4(mask: Mask, { w, h }: Dims): number[][] {
  if (mask.length !== w * h) throw new Error('mask size does not match dims')
  const seen = new Uint8Array(mask.length)
  const out: number[][] = []
  for (let start = 0; start < mask.length; start++) {
    if (!mask[start] || seen[start]) continue
    seen[start] = 1
    const stack = [start]
    const comp: number[] = []
    while (stack.length) {
      const i = stack.pop()!
      comp.push(i)
      const r = Math.floor(i / w)
      const c = i - r * w
      const nbs: [number, boolean][] = [
        [i - w, r > 0],
        [i + w, r < h - 1],
        [i - 1, c > 0],
        [i + 1, c < w - 1],
      ]
      for (const [nb, ok] of nbs) {
        if (ok && mask[nb] && !seen[nb]) {
          seen[nb] = 1
          stack.push(nb)
        }
      }
    }
    comp.sort((a, b) => a - b)
    out.push(comp)
  }
  return out
}

export function largestMissedRegion(
  painted: Masks,
  answer: Masks,
  labels: Masks,
  regionNames: readonly string[],
  dims: Record<View, Dims>,
): MissedRegion | null {
  let best: { view: View; comp: number[] } | null = null
  for (const v of VIEWS) {
    const a = answer[v]
    const p = painted[v]
    const missed = new Uint8Array(a.length)
    for (let i = 0; i < a.length; i++) missed[i] = a[i] !== 0 && p[i] === 0 ? 1 : 0
    for (const comp of components4(missed, dims[v])) {
      // strict ">" keeps the earlier view / earlier first index on ties
      if (best === null || comp.length > best.comp.length) best = { view: v, comp }
    }
  }
  if (best === null) return null
  const counts = new Array<number>(256).fill(0)
  const lab = labels[best.view]
  for (const i of best.comp) if (lab[i] > 0) counts[lab[i]]++
  let region: string | null = null
  let top = 0
  for (let k = 1; k < counts.length; k++) {
    if (counts[k] > top) {
      top = counts[k]
      region = regionNames[k] ?? null
    }
  }
  return { view: best.view, region, cells: best.comp.length }
}
