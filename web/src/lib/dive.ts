/**
 * The Daily Dive rules (docs/DIVE.md), pure so they are testable without the UI:
 * 7 prompts a day, 30 s each, each prompt scores 0-100 on one view, the day scores 0-700 and
 * every point sinks the player 0.1 mm into the head (700 points = 70 mm, the deep core).
 */
import type { View } from './puzzle.ts'
import { pointsFromD } from './scoring.ts'

export const PROMPTS_PER_DIVE = 7
export const PROMPT_MS = 30_000
export const MAX_TOTAL = 100 * PROMPTS_PER_DIVE
export const MAX_DEPTH_MM = MAX_TOTAL / 10

/** One finished prompt, as saved. */
export interface PromptResult {
  id: string
  term: string
  view: View
  /** weighted Dice D of scoring v2 (scoring.ts) */
  dice: number
  points: number
  /** the painted view's paint levels 0..3 (save.ts encodeView) */
  painting: string
}

/** The v2 points curve of weighted Dice D (scoring.ts); an empty view scores 0. */
export function promptPoints(d: number, paintedCells: number): number {
  if (paintedCells === 0 || !Number.isFinite(d)) return 0
  return pointsFromD(d)
}

export function diveTotal(points: readonly number[]): number {
  return points.reduce((a, b) => a + b, 0)
}

/** Points -> millimetres below the scalp surface, 0.1 mm per point. */
export function depthMm(points: number): number {
  return Math.min(MAX_TOTAL, Math.max(0, points)) / 10
}

/** "41.2 mm" */
export function formatDepth(mm: number): string {
  return `${mm.toFixed(1)} mm`
}

export interface Layer {
  name: string
  /** top of the layer on the gauge, in mm: a game scale spaced for legibility, not anatomy */
  from: number
  /** one short true fact, sourced in docs/SOURCES.md ("Depth gauge facts") */
  fact: string
}

export const LAYERS: readonly Layer[] = [
  { name: 'Scalp', from: 0, fact: 'Skin and tissue, about 7 mm thick on average in a standard MRI head.' },
  { name: 'Skull', from: 7, fact: 'Bone, about 6 mm thick on average in the same head.' },
  { name: 'Meninges and fluid', from: 14, fact: 'About 125 to 150 mL of cerebrospinal fluid, renewed roughly every 7.5 hours.' },
  { name: 'Cortex', from: 21, fact: 'A folded sheet 1 to 4.5 mm thick, about 2.5 mm on average.' },
  { name: 'White matter', from: 28, fact: 'About 149,000 to 176,000 km of myelinated fibre at age 20.' },
  { name: 'Deep nuclei and thalamus', from: 50, fact: 'Thalamic nuclei relay sensory and motor signals and help regulate alertness.' },
]

export function layerAt(mm: number): Layer {
  let out = LAYERS[0]
  for (const l of LAYERS) if (mm >= l.from) out = l
  return out
}

/** Time left on a prompt, clamped to [0, PROMPT_MS] so a clock change never adds time. */
export function remainingMs(deadline: number, now: number): number {
  return Math.min(PROMPT_MS, Math.max(0, deadline - now))
}

/**
 * Where a (re)loaded dive stands. `current` is the prompt in progress, if its timer started.
 * - done: all 7 prompts finished
 * - expired: the timer ran out while away; score the saved strokes now
 * - running: resume with the time that is left (no extra time from reloading)
 * - fresh: prompt `k` has not started; its timer starts once its term is on screen
 */
export type DiveState =
  | { kind: 'done' }
  | { kind: 'expired'; k: number }
  | { kind: 'running'; k: number; remaining: number }
  | { kind: 'fresh'; k: number }

export function diveState(doneCount: number, current: { deadline: number } | null, now: number): DiveState {
  if (doneCount >= PROMPTS_PER_DIVE) return { kind: 'done' }
  if (!current) return { kind: 'fresh', k: doneCount }
  const remaining = remainingMs(current.deadline, now)
  return remaining === 0 ? { kind: 'expired', k: doneCount } : { kind: 'running', k: doneCount, remaining }
}
