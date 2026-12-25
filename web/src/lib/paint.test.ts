import { describe, expect, it } from 'vitest'
import { PaintDoc } from './paint.ts'
import type { Dims, Masks, View } from './puzzle.ts'

const dims: Record<View, Dims> = {
  sagittal: { w: 20, h: 10 },
  coronal: { w: 10, h: 10 },
  axial: { w: 10, h: 20 },
}
function fullBrain(): Masks {
  return {
    sagittal: new Uint8Array(200).fill(1),
    coronal: new Uint8Array(100).fill(1),
    axial: new Uint8Array(200).fill(1),
  }
}

describe('PaintDoc', () => {
  it('stamps a disc of the given radius', () => {
    const d = new PaintDoc(fullBrain(), dims)
    d.beginStroke()
    expect(d.stamp('coronal', 5.5, 5.5, 1, 1).length).toBe(5) // plus shape
    d.endStroke()
    expect(d.count('coronal')).toBe(5)
  })

  it('only paints in-brain cells', () => {
    const brain = fullBrain()
    brain.coronal.fill(0)
    brain.coronal[55] = 1
    const d = new PaintDoc(brain, dims)
    d.beginStroke()
    d.stamp('coronal', 5.5, 5.5, 3, 1)
    d.endStroke()
    expect(d.count('coronal')).toBe(1)
    expect(d.masks.coronal[55]).toBe(1)
  })

  it('interpolates lines without gaps', () => {
    const d = new PaintDoc(fullBrain(), dims)
    d.beginStroke()
    d.line('sagittal', 0.5, 5.5, 19.5, 5.5, 0.5, 1)
    d.endStroke()
    for (let c = 0; c < 20; c++) expect(d.masks.sagittal[5 * 20 + c]).toBe(1)
  })

  it('undoes and redoes whole strokes, scoped to one view', () => {
    const d = new PaintDoc(fullBrain(), dims)
    d.beginStroke()
    d.stamp('sagittal', 3, 3, 2, 1)
    d.endStroke()
    const sag = d.count('sagittal')
    d.beginStroke()
    d.stamp('sagittal', 12, 6, 2, 1)
    d.endStroke()
    d.beginStroke()
    d.stamp('coronal', 5, 5, 3, 1)
    d.endStroke()
    const cor = d.count('coronal')
    // undo in the coronal view never touches the sagittal view, and vice versa
    expect(d.undo('coronal')).toBe(true)
    expect(d.count('coronal')).toBe(0)
    expect(d.count('sagittal')).toBeGreaterThan(sag)
    expect(d.undo('coronal')).toBe(false)
    expect(d.canUndo('coronal')).toBe(false)
    expect(d.canUndo('sagittal')).toBe(true)
    expect(d.undo('sagittal')).toBe(true)
    expect(d.count('sagittal')).toBe(sag)
    expect(d.redo('coronal')).toBe(true)
    expect(d.count('coronal')).toBe(cor)
    expect(d.canRedo('sagittal')).toBe(true)
    expect(d.canRedo('coronal')).toBe(false)
  })

  it('erasing is undoable and a no-op stroke is not recorded', () => {
    const d = new PaintDoc(fullBrain(), dims)
    d.beginStroke()
    d.stamp('coronal', 5, 5, 3, 1)
    d.endStroke()
    const n = d.total()
    d.beginStroke()
    d.stamp('coronal', 5, 5, 1, 0)
    d.endStroke()
    expect(d.total()).toBe(n - 4)
    d.undo('coronal')
    expect(d.total()).toBe(n)
    for (let k = 0; k < 2; k++) {
      d.beginStroke()
      d.stamp('coronal', 5, 5, 1, 1)
      d.endStroke()
    }
    d.beginStroke()
    d.stamp('coronal', 5, 5, 1, 1) // already at level 3
    expect(d.endStroke()).toBe(false)
  })

  it('raises levels once per stroke, capped at 3', () => {
    const d = new PaintDoc(fullBrain(), dims)
    const at = (i: number) => d.masks.coronal[i]
    d.beginStroke()
    d.stamp('coronal', 5.5, 5.5, 1, 1)
    d.line('coronal', 5.5, 5.5, 6.5, 5.5, 1, 1) // back and forth in one stroke
    d.line('coronal', 6.5, 5.5, 5.5, 5.5, 1, 1)
    d.endStroke()
    expect(at(55)).toBe(1)
    expect(at(56)).toBe(1)
    for (let k = 0; k < 4; k++) {
      d.beginStroke()
      d.stamp('coronal', 5.5, 5.5, 0.5, 1)
      d.endStroke()
    }
    expect(at(55)).toBe(3)
    expect(at(56)).toBe(1)
    expect(d.count('coronal')).toBe(8) // painted cells (two 5-cell plus shapes), not levels
  })

  it('eraser, undo, redo and clear keep levels', () => {
    const d = new PaintDoc(fullBrain(), dims)
    const paint = () => {
      d.beginStroke()
      d.stamp('coronal', 5.5, 5.5, 0.5, 1)
      d.endStroke()
    }
    paint()
    paint()
    expect(d.masks.coronal[55]).toBe(2)
    d.undo('coronal')
    expect(d.masks.coronal[55]).toBe(1)
    d.redo('coronal')
    expect(d.masks.coronal[55]).toBe(2)
    d.beginStroke()
    d.stamp('coronal', 5.5, 5.5, 0.5, 0)
    d.endStroke()
    expect(d.masks.coronal[55]).toBe(0)
    expect(d.count('coronal')).toBe(0)
    d.undo('coronal')
    expect(d.masks.coronal[55]).toBe(2)
    expect(d.count('coronal')).toBe(1)
    d.clear('coronal')
    expect(d.masks.coronal[55]).toBe(0)
    d.undo('coronal')
    expect(d.masks.coronal[55]).toBe(2)
  })

  it('clear wipes one view as a single undoable stroke; redo resets on new strokes', () => {
    const d = new PaintDoc(fullBrain(), dims)
    d.beginStroke()
    d.stamp('sagittal', 4, 4, 2, 1)
    d.endStroke()
    d.beginStroke()
    d.stamp('axial', 4, 4, 2, 1)
    d.endStroke()
    const ax = d.count('axial')
    const sag = d.count('sagittal')
    expect(d.clear('axial')).toBe(true)
    expect(d.count('axial')).toBe(0)
    expect(d.count('sagittal')).toBe(sag) // other views untouched
    expect(d.clear('axial')).toBe(false)
    d.undo('axial')
    expect(d.count('axial')).toBe(ax)
    d.undo('axial')
    expect(d.canRedo('axial')).toBe(true)
    d.beginStroke()
    d.stamp('axial', 2, 2, 1, 1)
    d.endStroke()
    expect(d.canRedo('axial')).toBe(false)
  })

  it('restores an initial painting clipped to the brain', () => {
    const brain = fullBrain()
    brain.coronal[0] = 0
    const init: Masks = {
      sagittal: new Uint8Array(200),
      coronal: new Uint8Array(100).fill(1),
      axial: new Uint8Array(5), // wrong size: ignored
    }
    const d = new PaintDoc(brain, dims, init)
    expect(d.count('coronal')).toBe(99)
    expect(d.count('axial')).toBe(0)
    const lv = new PaintDoc(fullBrain(), dims, { ...init, coronal: new Uint8Array(100).fill(7) })
    expect(lv.masks.coronal[3]).toBe(3) // levels restored, capped at 3
  })

  it('notifies listeners with changed cells', () => {
    const d = new PaintDoc(fullBrain(), dims)
    const seen: [View, number | null][] = []
    d.subscribe((v, cells) => seen.push([v, cells ? cells.length : null]))
    d.beginStroke()
    d.stamp('coronal', 5.5, 5.5, 1, 1)
    d.endStroke()
    d.undo('coronal')
    expect(seen).toEqual([
      ['coronal', 5],
      ['coronal', null],
    ])
  })
})
