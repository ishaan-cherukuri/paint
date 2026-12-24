/**
 * Share text for a finished dive. Encodes only per-prompt score bands (no terms, no spatial
 * information, so it spoils nothing): one square per prompt, coloured by its rating band.
 *
 *   Paint the Brain · Dive #12
 *   412/700 · 41.2 mm, white matter
 *   🟧🟦⬜🟨🟥🟧🟨
 *   12-day streak
 */
import { depthMm, formatDepth, layerAt, MAX_TOTAL } from './dive.ts'
import { bandIndex } from './rating.ts'

/** Static, Flicker, Signal, Sharp, Bullseye (rating.ts BANDS order) */
export const BAND_SQUARES = ['⬜', '🟨', '🟧', '🟦', '🟥'] as const

export interface ShareInput {
  number: number
  /** points of the 7 prompts, in order */
  points: readonly number[]
  /** current streak including today; omitted from the text when < 1 */
  streak: number
  /** optional link appended as the last line */
  url?: string
}

export function bandSquares(points: readonly number[]): string {
  return points.map((p) => BAND_SQUARES[bandIndex(p)]).join('')
}

export function buildShareText(s: ShareInput): string {
  const total = s.points.reduce((a, b) => a + b, 0)
  const mm = depthMm(total)
  return (
    [
      `Paint the Brain · Dive #${s.number}`,
      `${total}/${MAX_TOTAL} · ${formatDepth(mm)}, ${layerAt(mm).name.toLowerCase()}`,
      bandSquares(s.points),
      ...(s.streak >= 1 ? [`${s.streak}-day streak`] : []),
      ...(s.url ? [s.url] : []),
    ].join('\n') + '\n'
  )
}
