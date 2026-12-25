/**
 * The painting: one Uint8Array per view holding paint levels 0..3 (each brush stroke raises the
 * cells it touches by 1, at most once per stroke; the eraser sets 0), edits restricted to
 * in-brain cells, and
 * whole-stroke undo/redo kept separately per view (the game edits one view at a time, and undo
 * must never reach a view that is already locked). A "stroke" is everything between
 * beginStroke() and endStroke(); clear(view) is a single stroke too.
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

export const MAX_UNDO = 200

export type ChangeListener = (view: View, cells: readonly number[] | null) => void

export class PaintDoc {
  readonly masks: Masks
  private readonly brain: Masks
  private readonly dims: Record<View, Dims>
  private readonly counts: Record<View, number> = { sagittal: 0, coronal: 0, axial: 0 }
  private undoStacks: Record<View, Edit[]> = { sagittal: [], coronal: [], axial: [] }
  private redoStacks: Record<View, Edit[]> = { sagittal: [], coronal: [], axial: [] }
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
        for (let i = 0; i < m.length; i++) m[i] = brain[v][i] ? Math.min(3, src[i]) : 0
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
    for (let i = 0; i < m.length; i++) if (m[i]) n++
    this.counts[v] = n
  }

  /** Painted cells (level > 0) in view `v`. */
  count(v: View): number {
    return this.counts[v]
  }

  total(): number {
    return this.counts.sagittal + this.counts.coronal + this.counts.axial
  }

  canUndo(v: View): boolean {
    return this.undoStacks[v].length > 0
  }

  canRedo(v: View): boolean {
    return this.redoStacks[v].length > 0
  }

  get inStroke(): boolean {
    return this.pending !== null
  }

  beginStroke(): void {
    if (!this.pending) this.pending = new Map()
  }

  /**
   * Paint (value 1: raise by one level, capped at 3, once per cell per stroke) or erase (0) a
   * disc. Returns the cells that changed.
   */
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
        if (!brain[i]) continue
        const before = m[i]
        let next = 0
        if (value) {
          if (before >= 3 || rec?.has(i)) continue // already raised by this stroke
          next = before + 1
        } else if (!before) continue
        if (rec && !rec.has(i)) rec.set(i, before)
        m[i] = next
        if (!before) this.counts[view]++
        else if (!next) this.counts[view]--
        changed.push(i)
      }
    }
    if (changed.length) this.emit(view, changed)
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
    let changed = false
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
        this.push({ view, idx: Int32Array.from(idx), prev: Uint8Array.from(prev), next: Uint8Array.from(next) })
        changed = true
      }
    }
    return changed
  }

  private push(e: Edit) {
    const stack = this.undoStacks[e.view]
    stack.push(e)
    if (stack.length > MAX_UNDO) stack.shift()
    this.redoStacks[e.view] = []
  }

  /** Erase one view (one undoable stroke in that view). Returns false if already empty. */
  clear(v: View): boolean {
    if (this.pending) this.endStroke()
    const m = this.masks[v]
    const idx: number[] = []
    for (let i = 0; i < m.length; i++) if (m[i]) idx.push(i)
    if (!idx.length) return false
    const prev = Uint8Array.from(idx, (i) => m[i])
    for (const i of idx) m[i] = 0
    this.push({ view: v, idx: Int32Array.from(idx), prev, next: new Uint8Array(idx.length) })
    this.counts[v] = 0
    this.emit(v, null)
    return true
  }

  private apply(e: Edit, which: 'prev' | 'next') {
    const m = this.masks[e.view]
    const vals = e[which]
    for (let k = 0; k < e.idx.length; k++) m[e.idx[k]] = vals[k]
    this.recount(e.view)
    this.emit(e.view, null)
  }

  /** Undo the last stroke in view `v` only. */
  undo(v: View): boolean {
    if (this.pending) this.endStroke()
    const e = this.undoStacks[v].pop()
    if (!e) return false
    this.apply(e, 'prev')
    this.redoStacks[v].push(e)
    return true
  }

  redo(v: View): boolean {
    if (this.pending) this.endStroke()
    const e = this.redoStacks[v].pop()
    if (!e) return false
    this.apply(e, 'next')
    this.undoStacks[v].push(e)
    return true
  }
}
