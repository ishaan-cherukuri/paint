/**
 * Display names and orientation letters of the three views, shared by the play, reveal and
 * info screens. Views are drawn in neurological convention (pipeline/SCHEMA.md): the coronal
 * view is seen from behind and the axial view from above, so the subject's left is on the
 * viewer's left in both. The sagittal view has the nose on the right.
 */
import type { View } from './puzzle.ts'

export interface ViewMeta {
  /** "01".."03" */
  index: string
  /** anatomical plane name */
  title: string
  /** plain-language name, e.g. "back view" */
  sub: string
  /** one-word label for compact switchers */
  short: string
  /** orientation letters: top, right, bottom, left */
  edges: [string, string, string, string]
  /** how the picture is oriented, in words (screen readers, How to Play) */
  orient: string
}

export const VIEW_META: Record<View, ViewMeta> = {
  sagittal: { index: '01', title: 'Sagittal', sub: 'side view', short: 'Side', edges: ['S', 'A', 'I', 'P'], orient: 'Seen from the side, nose pointing right.' },
  coronal: { index: '02', title: 'Coronal', sub: 'back view', short: 'Back', edges: ['S', 'R', 'I', 'L'], orient: 'Seen from behind: the brain’s left is on your left.' },
  axial: { index: '03', title: 'Axial', sub: 'top view', short: 'Top', edges: ['A', 'R', 'P', 'L'], orient: 'Seen from above, nose at the top: the brain’s left is on your left.' },
}

export const EDGE_NAMES: Record<string, string> = {
  S: 'superior (top of the head)',
  I: 'inferior (toward the neck)',
  A: 'anterior (front, nose)',
  P: 'posterior (back of the head)',
  L: 'subject’s left',
  R: 'subject’s right',
}
