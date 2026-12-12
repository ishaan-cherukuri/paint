/**
 * Share text. Encodes only per-view score buckets (no spatial information, so it cannot reveal
 * where the answer is): one row per view with its letter, 5 squares filled in proportion to that
 * view's Dice, and the percent so the meaning is not carried by color alone.
 *
 *   Paint the Brain #12 · fear
 *   Score 71 · 12-day streak
 *   S 🟩🟩🟩🟩⬜ 78%
 *   C 🟩🟩🟩⬜⬜ 64%
 *   A 🟩🟩🟩🟩⬜ 72%
 */
import { VIEWS, type View } from './puzzle.ts'

export const SHARE_SQUARES = 5
const FILLED = '🟩'
const EMPTY = '⬜'
const LETTER: Record<View, string> = { sagittal: 'S', coronal: 'C', axial: 'A' }

export interface ShareInput {
  number: number
  term: string
  total: number
  /** current streak including today; omitted from the text when < 1 */
  streak: number
  /** per-view Dice in [0, 1] */
  views: Record<View, number>
  /** optional link appended as the last line */
  url?: string
}

const roundHalfUp = (x: number) => Math.floor(x + 0.5)

export function viewRow(view: View, d: number): string {
  const clamped = Math.min(1, Math.max(0, d))
  const filled = roundHalfUp(clamped * SHARE_SQUARES)
  const pct = roundHalfUp(100 * clamped)
  return `${LETTER[view]} ${FILLED.repeat(filled)}${EMPTY.repeat(SHARE_SQUARES - filled)} ${pct}%`
}

export function buildShareText(s: ShareInput): string {
  const head = `Paint the Brain #${s.number} · ${s.term}`
  const scoreLine =
    s.streak >= 1 ? `Score ${s.total} · ${s.streak}-day streak` : `Score ${s.total}`
  const rows = VIEWS.map((v) => viewRow(v, s.views[v]))
  return [head, scoreLine, ...rows, ...(s.url ? [s.url] : [])].join('\n') + '\n'
}
