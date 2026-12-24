/**
 * Term and dive JSON types and decoders (schema_version 1, see pipeline/SCHEMA.md:
 * web/public/terms/<id>.json and web/public/dives.json).
 *
 * Cells are row-major, row 0 at the top, index i = row * w + col. Masks are decoded to a
 * Uint8Array with one byte per cell (0 or 1).
 */

export const VIEWS = ['sagittal', 'coronal', 'axial'] as const
export type View = (typeof VIEWS)[number]

export interface ViewGridJSON {
  w: number
  h: number
  /** bitset: 1 where the brain silhouette is */
  brain: string
  /** bitset: target cells (subset of brain) */
  answer: string
  /** uint8 w*h: reveal intensity 0..255 */
  overlay: string
  /** uint8 w*h: index into `regions` for answer cells, 0 elsewhere */
  labels: string
}

/** Data license of the puzzle database (additive field; older files omit it). */
export interface LicenseJSON {
  /** e.g. "ODbL-1.0" */
  data: string
  /** license URL */
  uri: string
}

/** terms/<id>.json */
export interface TermJSON {
  schema_version: 1
  id: string
  prompt: { term: string; definition: string; kind: string }
  source: {
    dataset: 'neurosynth' | 'neuroquery'
    method: string
    n_studies: number | null
    attribution: string
    citation: string
  }
  threshold: {
    projection: 'project_then_threshold' | 'threshold_then_project'
    top_fraction: number
  }
  regions: string[]
  views: Record<View, ViewGridJSON>
  /** `near`: the peak voxel itself has no grey-matter label; `region` is the nearest one */
  peak: { z: number; mni: [number, number, number]; region: string; near?: boolean }
  explainer: { text: string; caveat: string; flagged: boolean }
  cluster: { id: number; size: number; members: string[] }
  difficulty: 'broad' | 'medium' | 'rare'
  license?: LicenseJSON
  /** views whose single-view calibration passes; only these are scheduled */
  playable_views: View[]
}

export interface DivePrompt {
  id: string
  view: View
}

export interface DiveEntry {
  date: string
  number: number
  prompts: DivePrompt[]
}

/** dives.json */
export interface DivesJSON {
  schema_version: 1
  dives: DiveEntry[]
  license?: LicenseJSON
  attribution?: string
}

export function diveFor(dives: DivesJSON, date: string): DiveEntry | null {
  return dives.dives.find((d) => d.date === date) ?? null
}

/** One byte per cell, 0 or 1. */
export type Mask = Uint8Array
export type Masks = Record<View, Mask>
export interface Dims {
  w: number
  h: number
}

export interface DecodedView extends Dims {
  brain: Mask
  answer: Mask
  overlay: Uint8Array
  labels: Uint8Array
}

export interface DecodedPuzzle {
  meta: TermJSON
  views: Record<View, DecodedView>
}

/** Standard (padded) base64 -> bytes. */
export function decodeBase64(b64: string): Uint8Array {
  const bin = atob(b64)
  const out = new Uint8Array(bin.length)
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i)
  return out
}

export function encodeBase64(bytes: Uint8Array): string {
  let bin = ''
  for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i])
  return btoa(bin)
}

/** LSB-first bitset: cell i is (byte[i >> 3] >> (i & 7)) & 1. */
export function decodeBitset(b64: string, n: number): Mask {
  const bytes = decodeBase64(b64)
  if (bytes.length !== Math.ceil(n / 8)) {
    throw new Error(`bitset has ${bytes.length} bytes, expected ${Math.ceil(n / 8)}`)
  }
  const out = new Uint8Array(n)
  for (let i = 0; i < n; i++) out[i] = (bytes[i >> 3] >> (i & 7)) & 1
  return out
}

export function encodeBitset(mask: ArrayLike<number>): string {
  const bytes = new Uint8Array(Math.ceil(mask.length / 8))
  for (let i = 0; i < mask.length; i++) if (mask[i]) bytes[i >> 3] |= 1 << (i & 7)
  return encodeBase64(bytes)
}

export function decodeUint8(b64: string, n: number): Uint8Array {
  const bytes = decodeBase64(b64)
  if (bytes.length !== n) throw new Error(`uint8 grid has ${bytes.length} bytes, expected ${n}`)
  return bytes
}

export function decodeView(g: ViewGridJSON): DecodedView {
  const n = g.w * g.h
  return {
    w: g.w,
    h: g.h,
    brain: decodeBitset(g.brain, n),
    answer: decodeBitset(g.answer, n),
    overlay: decodeUint8(g.overlay, n),
    labels: decodeUint8(g.labels, n),
  }
}

export function decodePuzzle(p: TermJSON): DecodedPuzzle {
  if (p.schema_version !== 1) throw new Error(`unsupported schema_version ${p.schema_version}`)
  return {
    meta: p,
    views: {
      sagittal: decodeView(p.views.sagittal),
      coronal: decodeView(p.views.coronal),
      axial: decodeView(p.views.axial),
    },
  }
}

/** Convenience: pick one field of every decoded view. */
export function viewField<K extends 'brain' | 'answer' | 'labels'>(
  p: DecodedPuzzle,
  key: K,
): Masks {
  return { sagittal: p.views.sagittal[key], coronal: p.views.coronal[key], axial: p.views.axial[key] }
}

export function dimsOf(p: DecodedPuzzle): Record<View, Dims> {
  const d = {} as Record<View, Dims>
  for (const v of VIEWS) d[v] = { w: p.views[v].w, h: p.views[v].h }
  return d
}

/** Masks with `mask` in `view` and the other views empty (PaintDoc keeps all three). */
export function oneView(p: DecodedPuzzle, view: View, mask: Uint8Array | null): Masks {
  const m = {} as Masks
  for (const v of VIEWS) m[v] = v === view && mask ? mask : new Uint8Array(p.views[v].w * p.views[v].h)
  return m
}
