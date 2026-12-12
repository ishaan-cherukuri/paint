/** Small display formatters shared by the play, reveal and stats screens. */

const roundHalfUp = (x: number) => Math.floor(x + 0.5)

/** Dice in [0, 1] -> whole percent, rounded half up (the same rounding as the share text). */
export function pct(d: number): number {
  return roundHalfUp(100 * Math.min(1, Math.max(0, d)))
}

/** Milliseconds -> "HH:MM:SS" (negative clamps to zero). */
export function formatCountdown(ms: number): string {
  const s = Math.max(0, Math.floor(ms / 1000))
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${pad(Math.floor(s / 3600))}:${pad(Math.floor((s % 3600) / 60))}:${pad(s % 60)}`
}

/** Spoken form of a countdown, e.g. "6 hours 2 minutes". */
export function countdownWords(ms: number): string {
  const m = Math.max(0, Math.floor(ms / 60000))
  const h = Math.floor(m / 60)
  const mm = m % 60
  const unit = (n: number, w: string) => `${n} ${w}${n === 1 ? '' : 's'}`
  if (h === 0) return mm === 0 ? 'less than a minute' : unit(mm, 'minute')
  return `${unit(h, 'hour')} ${unit(mm, 'minute')}`
}

/** MNI millimetre triple with true minus signs: [30, 0, -18] -> "30, 0, −18". */
export function formatMni(mni: readonly [number, number, number]): string {
  return mni.map((n) => (n < 0 ? `−${Math.abs(n)}` : String(n))).join(', ')
}

/** "1 cell", "230 cells" */
export function cells(n: number): string {
  return `${new Intl.NumberFormat('en-US').format(n)} ${n === 1 ? 'cell' : 'cells'}`
}
