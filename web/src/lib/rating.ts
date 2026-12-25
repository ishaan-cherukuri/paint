/**
 * Rating bands for the 0-100 score. Calibration context (pipeline calibrate.check_views,
 * scoring v2): random blobs score about 1, the answer spilled one square past every edge about
 * 89 and the exact answer painted once 98.
 */

export interface Band {
  index: number
  min: number
  max: number
  name: string
  blurb: string
}

export const BANDS: readonly Band[] = [
  { index: 0, min: 0, max: 19, name: 'Static', blurb: 'Close to chance. Random painting scores about 0.' },
  { index: 1, min: 20, max: 39, name: 'Flicker', blurb: 'Some real overlap with the published map.' },
  { index: 2, min: 40, max: 59, name: 'Signal', blurb: 'A clear signal: you found genuine hotspots.' },
  { index: 3, min: 60, max: 79, name: 'Sharp', blurb: 'Strong overlap, close to a near-perfect answer.' },
  { index: 4, min: 80, max: 100, name: 'Bullseye', blurb: 'About as close as a painting gets.' },
]

/** Calibration anchors shown on the score meter. */
export const RANDOM_SCORE = 1
export const NEAR_PERFECT_SCORE = 89

export function bandIndex(score: number): number {
  const s = Number.isFinite(score) ? Math.min(100, Math.max(0, Math.floor(score))) : 0
  return Math.min(BANDS.length - 1, Math.floor(s / 20))
}

export function bandFor(score: number): Band {
  return BANDS[bandIndex(score)]
}

/** "0–19" */
export function bandRange(b: Band): string {
  return `${b.min}–${b.max}`
}
