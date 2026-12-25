/**
 * Scoring, an exact mirror of pipeline/paint_pipeline/scoring.py (parity-tested against
 * shared/fixtures/scoring.json). Daily Dive scoring v2, one view at a time:
 *
 * - Paint levels 0..3 per cell (each stroke adds 1), paint weight p = 0, 0.6, 0.8, 1.0. Paint
 *   outside the brain is ignored.
 * - Truth weight of an answer cell from its overlay value: sort the answer cells' overlay values
 *   ascending into v (n cells), q1 = v[floor(n/3)], q2 = v[floor(2n/3)]; t = 1.0 if >= q2,
 *   0.8 if >= q1, else 0.6. Non-answer cells t = 0.
 * - Halo = answer dilated twice by a 3x3 square, minus the answer, inside the brain; paint
 *   weight there x 0.25.
 * - D = 2 Σ(p·t) / (Σp + Σt), 1 if the denominator is 0.
 * - points = floor(100 · clamp((D − 0.10) / 0.60, 0, 1) + 0.5).
 * - Weights are summed as integers in 1/40 units with one final division, so TS and Python
 *   agree bit for bit.
 * - Largest missed region: 4-connected components of T & ~P per view; largest overall wins,
 *   ties -> view order sagittal, coronal, axial, then smallest first (row-major) cell index.
 *   region = most frequent nonzero label in it (ties -> smallest label index), null if none.
 */
import { type Dims, type Mask, type Masks, type View, VIEWS } from './puzzle.ts'

export interface MissedRegion {
  view: View
  region: string | null
  cells: number
}

export interface ViewScore {
  d: number
  points: number
}

/** paint/truth weights 0, 0.6, 0.8, 1.0 in 1/40 units, by level */
const W40 = [0, 24, 32, 40] as const

/** Answer cells -> 1/2/3 by overlay tercile (integer rule), 0 elsewhere. */
export function truthLevels(answer: Mask, overlay: Uint8Array): Uint8Array {
  const v: number[] = []
  for (let i = 0; i < answer.length; i++) if (answer[i]) v.push(overlay[i])
  const out = new Uint8Array(answer.length)
  if (!v.length) return out
  v.sort((a, b) => a - b)
  const q1 = v[Math.floor(v.length / 3)]
  const q2 = v[Math.floor((2 * v.length) / 3)]
  for (let i = 0; i < answer.length; i++) {
    if (answer[i]) out[i] = overlay[i] >= q2 ? 3 : overlay[i] >= q1 ? 2 : 1
  }
  return out
}

/** 8-connected dilation by one cell (3x3 square), zero outside the grid. */
function dilate(m: Uint8Array, { w, h }: Dims): Uint8Array {
  const out = new Uint8Array(m.length)
  for (let r = 0; r < h; r++) {
    for (let c = 0; c < w; c++) {
      if (!m[r * w + c]) continue
      for (let rr = Math.max(0, r - 1); rr <= Math.min(h - 1, r + 1); rr++) {
        for (let cc = Math.max(0, c - 1); cc <= Math.min(w - 1, c + 1); cc++) out[rr * w + cc] = 1
      }
    }
  }
  return out
}

/** The forgiving 2-cell ring around the answer, inside the brain. */
export function halo(answer: Mask, brain: Mask, dims: Dims): Uint8Array {
  const out = dilate(dilate(answer, dims), dims)
  for (let i = 0; i < out.length; i++) out[i] = out[i] && !answer[i] && brain[i] ? 1 : 0
  return out
}

export function pointsFromD(d: number): number {
  return Math.floor(100 * Math.min(1, Math.max(0, (d - 0.1) / 0.6)) + 0.5)
}

export function viewScore(levels: Uint8Array, answer: Mask, overlay: Uint8Array, brain: Mask, dims: Dims): ViewScore {
  const n = answer.length
  if (levels.length !== n || brain.length !== n || overlay.length !== n) throw new Error('mask length mismatch')
  const truth = truthLevels(answer, overlay)
  const ring = halo(answer, brain, dims)
  let sp = 0
  let st = 0
  let spt = 0
  for (let i = 0; i < n; i++) {
    const lv = brain[i] ? Math.min(3, levels[i]) : 0
    const p = ring[i] ? W40[lv] / 4 : W40[lv]
    const t = W40[truth[i]]
    sp += p
    st += t
    spt += p * t
  }
  const den = 40 * (sp + st)
  const d = den === 0 ? 1 : (2 * spt) / den
  return { d, points: pointsFromD(d) }
}

/** Paint levels with everything outside the brain set to 0. */
export function clipToBrain(painted: Mask, brain: Mask): Mask {
  const out = new Uint8Array(painted.length)
  for (let i = 0; i < painted.length; i++) out[i] = brain[i] !== 0 ? painted[i] : 0
  return out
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
