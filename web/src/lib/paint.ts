/**
 * The painting: one Uint8Array per view (1 = painted), edits restricted to in-brain cells, and
 * whole-stroke undo/redo across views. A "stroke" is everything between beginStroke() and
 * endStroke() (any number of stamps, in any views); clear() is a single stroke too.
 *
 * Coordinates are in cell units with (0, 0) the top-left corner of cell (0, 0); cell (c, r)
 * has its centre at (c + 0.5, r + 0.5). A stamp of radius r covers cells whose centre lies
 * within r of the point (radius 1 is a plus of 5 cells).
 */
import { VIEWS, type Dims, type Masks, type View } from './puzzle.ts'

interface Edit {
  view: View
  idx: Int32Array
  prev: Uint8Array
  next: Uint8Array
}
type Stroke = Edit[]

export const MAX_UNDO = 200

export type ChangeListener = (view: View, cells: readonly number[] | null) => void

export class PaintDoc {
  readonly masks: Masks
  private readonly brain: Masks
  private readonly dims: Record<View, Dims>
  private readonly counts: Record<View, number> = { sagittal: 0, coronal: 0, axial: 0 }
  private undoStack: Stroke[] = []
  private redoStack: Stroke[] = []
  /** per view: cell -> value before the current stroke touched it */
  private pending: Map<View, Map<number, number>> | null = null
  private listeners = new Set<ChangeListener>()

  constructor(brain: Masks, dims: Record<View, Dims>, initial?: Masks | null) {
    this.brain = brain
    this.dims = dims
    this.masks = {
      sagittal: new Uint8Array(brain.sagittal.length),
      coronal: new Uint8Array(brain.coronal.length),
      axial: new Uint8Array(brain.axial.length),
    }
    if (initial) {
      for (const v of VIEWS) {
        const src = initial[v]
        if (src.length !== this.masks[v].length) continue
        const m = this.masks[v]
        for (let i = 0; i < m.length; i++) m[i] = src[i] && brain[v][i] ? 1 : 0
      }
    }
    for (const v of VIEWS) this.recount(v)
  }

  /** `cells` = changed cell indices, or null for "anything may have changed". */
  subscribe(fn: ChangeListener): () => void {
    this.listeners.add(fn)
    return () => this.listeners.delete(fn)
  }

  private emit(view: View, cells: readonly number[] | null) {
    for (const fn of this.listeners) fn(view, cells)
  }

  private recount(v: View) {
    let n = 0
    const m = this.masks[v]
    for (let i = 0; i < m.length; i++) n += m[i]
    this.counts[v] = n
  }

  count(v: View): number {
    return this.counts[v]
  }

  total(): number {
    return this.counts.sagittal + this.counts.coronal + this.counts.axial
  }

  get canUndo(): boolean {
    return this.undoStack.length > 0
  }

  get canRedo(): boolean {
    return this.redoStack.length > 0
  }

  get inStroke(): boolean {
    return this.pending !== null
  }

  beginStroke(): void {
    if (!this.pending) this.pending = new Map()
  }

  /** Paint (value 1) or erase (0) a disc. Returns the cells that changed. */
  stamp(view: View, x: number, y: number, radius: number, value: 0 | 1): number[] {
    const { w, h } = this.dims[view]
    const m = this.masks[view]
    const brain = this.brain[view]
    const changed: number[] = []
    const r2 = radius * radius
    const c0 = Math.max(0, Math.floor(x - radius - 0.5))
    const c1 = Math.min(w - 1, Math.ceil(x + radius - 0.5))
    const r0 = Math.max(0, Math.floor(y - radius - 0.5))
    const r1 = Math.min(h - 1, Math.ceil(y + radius - 0.5))
    let rec = this.pending?.get(view)
    if (this.pending && !rec) {
      rec = new Map()
      this.pending.set(view, rec)
    }
    for (let r = r0; r <= r1; r++) {
      const dy = r + 0.5 - y
      for (let c = c0; c <= c1; c++) {
        const dx = c + 0.5 - x
        if (dx * dx + dy * dy > r2) continue
        const i = r * w + c
        if (!brain[i] || m[i] === value) continue
        if (rec && !rec.has(i)) rec.set(i, m[i])
        m[i] = value
        changed.push(i)
      }
    }
    if (changed.length) {
      this.counts[view] += value ? changed.length : -changed.length
      this.emit(view, changed)
    }
    return changed
  }

  /** Stamps along a segment, spaced so the swept band has no gaps. */
  line(view: View, x0: number, y0: number, x1: number, y1: number, radius: number, value: 0 | 1) {
    const dist = Math.hypot(x1 - x0, y1 - y0)
    const step = Math.max(0.35, Math.min(1, radius * 0.5))
    const n = Math.max(1, Math.ceil(dist / step))
    for (let k = 1; k <= n; k++) {
      const t = k / n
      this.stamp(view, x0 + (x1 - x0) * t, y0 + (y1 - y0) * t, radius, value)
    }
  }

  /** Ends the stroke; returns true if it changed anything (and so became undoable). */
  endStroke(): boolean {
    const pending = this.pending
    this.pending = null
    if (!pending) return false
    const stroke: Stroke = []
    for (const [view, rec] of pending) {
      const idx: number[] = []
      const prev: number[] = []
      const next: number[] = []
      const m = this.masks[view]
      for (const [i, before] of rec) {
        if (m[i] === before) continue // painted then erased within the stroke
        idx.push(i)
        prev.push(before)
        next.push(m[i])
      }
      if (idx.length) {
        stroke.push({
          view,
          idx: Int32Array.from(idx),
          prev: Uint8Array.from(prev),
          next: Uint8Array.from(next),
        })
      }
    }
    if (!stroke.length) return false
    this.push(stroke)
    return true
  }

  private push(stroke: Stroke) {
    this.undoStack.push(stroke)
    if (this.undoStack.length > MAX_UNDO) this.undoStack.shift()
    this.redoStack = []
  }

  /** Erase everything (one undoable stroke). Returns false if already empty. */
  clear(): boolean {
    if (this.pending) this.endStroke()
    const stroke: Stroke = []
    for (const v of VIEWS) {
      const m = this.masks[v]
      const idx: number[] = []
      for (let i = 0; i < m.length; i++) if (m[i]) idx.push(i)
      if (!idx.length) continue
      for (const i of idx) m[i] = 0
      stroke.push({
        view: v,
        idx: Int32Array.from(idx),
        prev: new Uint8Array(idx.length).fill(1),
        next: new Uint8Array(idx.length),
      })
      this.counts[v] = 0
      this.emit(v, null)
    }
    if (!stroke.length) return false
    this.push(stroke)
    return true
  }

  private apply(stroke: Stroke, which: 'prev' | 'next') {
    for (const e of stroke) {
      const m = this.masks[e.view]
      const vals = e[which]
      for (let k = 0; k < e.idx.length; k++) m[e.idx[k]] = vals[k]
      this.recount(e.view)
      this.emit(e.view, null)
    }
  }

  undo(): boolean {
    if (this.pending) this.endStroke()
    const s = this.undoStack.pop()
    if (!s) return false
    this.apply(s, 'prev')
    this.redoStack.push(s)
    return true
  }

  redo(): boolean {
    if (this.pending) this.endStroke()
    const s = this.redoStack.pop()
    if (!s) return false
    this.apply(s, 'next')
    this.undoStack.push(s)
    return true
  }
}
