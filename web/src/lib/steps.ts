/**
 * The play sequence: side, then back, then top. The player paints one view at a time; "Next"
 * locks the current view and moves on, and the last step submits. Pure helpers so the rules
 * are testable without the UI.
 */
import { VIEWS, type View } from './puzzle.ts'

export type Step = 0 | 1 | 2
export const LAST_STEP: Step = 2

export const viewAt = (step: Step): View => VIEWS[step]

/** Next (or Submit, on the last step) is allowed once the current view has paint. */
export function canAdvance(step: Step, counts: Record<View, number>): boolean {
  return counts[viewAt(step)] > 0
}

/** Only the current step's view can be edited; earlier views are locked, later ones not open. */
export function isEditable(step: Step, view: View): boolean {
  return viewAt(step) === view
}

/** The step after `step`, or null when the current one is the last (time to submit). */
export function nextStep(step: Step): Step | null {
  return step < LAST_STEP ? ((step + 1) as Step) : null
}

/**
 * The step to resume at from saved progress: the saved step, but never past a view that has no
 * paint (a locked view is always painted), so a damaged save cannot skip an empty view.
 */
export function resumeStep(saved: number | undefined, counts: Record<View, number>): Step {
  const want = saved === 1 || saved === 2 ? saved : 0
  for (let s = 0; s < want; s++) if (counts[VIEWS[s]] === 0) return s as Step
  return want as Step
}
