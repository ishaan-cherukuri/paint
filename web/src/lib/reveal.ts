/**
 * Pure reveal logic: per-view overlap counts, where the true map peaks in each view, the
 * screen-reader description of each view, the cells of the largest missed component (to
 * outline it) and the heat colormap used to draw the published map.
 */
import { clipToBrain, components4, type MissedRegion } from './scoring.ts'
import type { Dims, Mask, View } from './puzzle.ts'
import { cells, pct } from './format.ts'
import { VIEW_META } from './views.ts'

export interface ViewAnalysis {
  view: View
  /** painted cells inside the brain (what was scored) */
  painted: number
  /** true-map (answer) cells */
  truth: number
  /** painted AND true */
  overlap: number
  dice: number
  /** answer cell with the highest overlay intensity (-1 if the answer is empty) */
  peakCell: number
  /** region label of peakCell, null if unlabelled / no answer */
  peakRegion: string | null
}

/** "Coronal (back) view" */
export function viewName(v: View): string {
  const m = VIEW_META[v]
  return `${m.title} (${m.short.toLowerCase()}) view`
}

export function analyzeView(
  view: View,
  painted: Mask | null,
  answer: Mask,
  brain: Mask,
  overlay: Uint8Array,
  labels: Uint8Array,
  regions: readonly string[],
): ViewAnalysis {
  const p = painted ? clipToBrain(painted, brain) : new Uint8Array(answer.length)
  let nP = 0
  let nT = 0
  let nB = 0
  let peakCell = -1
  for (let i = 0; i < answer.length; i++) {
    const a = answer[i] !== 0
    if (p[i]) nP++
    if (a) {
      nT++
      if (p[i]) nB++
      if (peakCell < 0 || overlay[i] > overlay[peakCell]) peakCell = i
    }
  }
  const label = peakCell >= 0 ? labels[peakCell] : 0
  return {
    view,
    painted: nP,
    truth: nT,
    overlap: nB,
    dice: nP + nT === 0 ? 1 : (2 * nB) / (nP + nT),
    peakCell,
    peakRegion: label > 0 ? (regions[label] ?? null) : null,
  }
}

const UNLABELED = /^unlabel/i

/**
 * Display alias for long Harvard-Oxford names (the data keeps the official names, REVIEW.md T6).
 * A trailing "(formerly X)" becomes X, keeping any Left/Right prefix; a trailing "(includes ...)"
 * is dropped.
 *   "Left Juxtapositional Lobule Cortex (formerly Supplementary Motor Cortex)"
 *     -> "Left Supplementary Motor Cortex"
 *   "Right Heschl's Gyrus (includes H1 and H2)" -> "Right Heschl's Gyrus"
 */
export function displayRegion(name: string): string {
  const m = /^(.*?)\s*\((formerly|includes)\b\s*([^)]*)\)\s*$/i.exec(name)
  if (!m) return name
  const [, base, kind, rest] = m
  if (kind.toLowerCase() === 'includes' || !rest.trim()) return base
  const side = /^(Left|Right)\s/.exec(base)?.[0] ?? ''
  return side + rest.trim()
}

/**
 * Readable phrase for a region name. The atlas's "Unlabeled area (not in the atlas)" covers the
 * cerebellum and in-brain boundary voxels (docs/REVIEW.md T5; About page wording).
 */
export function regionPhrase(region: string | null): string {
  if (!region || UNLABELED.test(region)) {
    return 'an unlabeled area (not in the atlas, such as the cerebellum or a boundary area)'
  }
  return displayRegion(region)
}

/** Peak region for the stats panel: "near X" when the pipeline moved it off white matter. */
export function peakPhrase(peak: { region: string; near?: boolean }): string {
  return `${peak.near ? 'near ' : ''}${regionPhrase(peak.region)}`
}

export function describeView(a: ViewAnalysis, missed: MissedRegion | null): string {
  const you = a.painted === 0 ? 'you left this view unpainted' : `you painted ${cells(a.painted)}`
  let s =
    `${viewName(a.view)}: ${you}; the true map covers ${cells(a.truth)}; ` +
    `${a.overlap} overlap (Dice ${pct(a.dice)}%).`
  if (a.peakCell >= 0) s += ` Strongest true activation near ${regionPhrase(a.peakRegion)}.`
  if (missed && missed.view === a.view) {
    s += ` Your biggest miss, ${missed.region && !UNLABELED.test(missed.region) ? displayRegion(missed.region) : `a ${missed.cells}-cell patch`}, is outlined in this view.`
  }
  return s
}

/** One-line "what you missed" summary. */
export function missedSentence(missed: MissedRegion | null): string {
  if (!missed) return 'You covered every cell of the true map. Nothing missed.'
  const where = `(${VIEW_META[missed.view].sub})`
  if (missed.region && !UNLABELED.test(missed.region)) {
    return `Biggest region you missed: ${displayRegion(missed.region)} ${where}`
  }
  return `Biggest area you missed: an unlabelled ${missed.cells}-cell patch ${where}`
}

/**
 * The cells of the component largestMissedRegion picked: same 4-connectivity and tie rule
 * (first component, in row-major order of its first cell, with the maximal size in that view).
 */
export function missedCells(painted: Mask, answer: Mask, dims: Dims, missed: MissedRegion): number[] {
  const m = new Uint8Array(answer.length)
  for (let i = 0; i < answer.length; i++) m[i] = answer[i] !== 0 && painted[i] === 0 ? 1 : 0
  return components4(m, dims).find((c) => c.length === missed.cells) ?? []
}

/**
 * SVG path (cell units) tracing the outer edges of a cell set, collinear edges merged.
 * Cell (c, r) spans [c, c+1] x [r, r+1].
 */
export function outlinePath(cellList: readonly number[], { w }: Dims): string {
  const set = new Set(cellList)
  const has = (c: number, r: number) => c >= 0 && c < w && r >= 0 && set.has(r * w + c)
  // edges keyed by line: horizontal at y (top of row r) and vertical at x
  const hEdges = new Map<number, number[]>() // y -> list of x (unit segment [x, x+1])
  const vEdges = new Map<number, number[]>() // x -> list of y
  const push = (m: Map<number, number[]>, k: number, v: number) => {
    const l = m.get(k)
    if (l) l.push(v)
    else m.set(k, [v])
  }
  for (const i of set) {
    const r = Math.floor(i / w)
    const c = i - r * w
    if (!has(c, r - 1)) push(hEdges, r, c)
    if (!has(c, r + 1)) push(hEdges, r + 1, c)
    if (!has(c - 1, r)) push(vEdges, c, r)
    if (!has(c + 1, r)) push(vEdges, c + 1, r)
  }
  const out: string[] = []
  const runs = (list: number[], emit: (a: number, b: number) => void) => {
    list.sort((a, b) => a - b)
    let start = list[0]
    let prev = list[0]
    for (let k = 1; k <= list.length; k++) {
      const v = list[k]
      if (v === prev + 1) {
        prev = v
        continue
      }
      emit(start, prev + 1)
      start = v
      prev = v
    }
  }
  for (const [y, xs] of [...hEdges].sort((a, b) => a[0] - b[0])) runs(xs, (a, b) => out.push(`M${a} ${y}H${b}`))
  for (const [x, ys] of [...vEdges].sort((a, b) => a[0] - b[0])) runs(ys, (a, b) => out.push(`M${x} ${a}V${b}`))
  return out.join('')
}

/** Centroid of a cell set in cell units (cell centres). */
export function centroid(cellList: readonly number[], { w }: Dims): [number, number] {
  if (!cellList.length) return [0, 0]
  let sx = 0
  let sy = 0
  for (const i of cellList) {
    const r = Math.floor(i / w)
    sx += i - r * w + 0.5
    sy += r + 0.5
  }
  return [sx / cellList.length, sy / cellList.length]
}

// Heat colormap: perceptually ordered (luminance strictly increasing) deep red -> orange ->
// pale yellow, ending on the app's reserved --heat orange in the middle.
const HEAT_STOPS: readonly [number, [number, number, number]][] = [
  // poster paint on off-white paper: weak = light orange, strong = deep red (darker = stronger)
  [0, [250, 200, 128]],
  [0.3, [244, 152, 66]],
  [0.55, [228, 98, 44]],
  [0.8, [196, 48, 38]],
  [1, [128, 18, 30]],
]

export function heatColor(t: number): [number, number, number] {
  const x = Math.min(1, Math.max(0, t))
  for (let k = 1; k < HEAT_STOPS.length; k++) {
    const [t1, c1] = HEAT_STOPS[k]
    if (x <= t1) {
      const [t0, c0] = HEAT_STOPS[k - 1]
      const f = (x - t0) / (t1 - t0)
      return [0, 1, 2].map((j) => Math.round(c0[j] + (c1[j] - c0[j]) * f)) as [number, number, number]
    }
  }
  return [...HEAT_STOPS[HEAT_STOPS.length - 1][1]]
}

/** Relative luminance (WCAG) of an sRGB triple, 0..1. */
export function luminance([r, g, b]: readonly [number, number, number]): number {
  const lin = (v: number) => {
    const c = v / 255
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4
  }
  return 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b)
}
