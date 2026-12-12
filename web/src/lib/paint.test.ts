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

  it('undoes and redoes whole strokes across views', () => {
    const d = new PaintDoc(fullBrain(), dims)
    d.beginStroke()
    d.stamp('sagittal', 3, 3, 2, 1)
    d.stamp('axial', 3, 3, 2, 1)
    expect(d.endStroke()).toBe(true)
    const after1 = d.total()
    d.beginStroke()
    d.stamp('coronal', 5, 5, 3, 1)
    d.endStroke()
    const after2 = d.total()
    expect(d.undo()).toBe(true)
    expect(d.total()).toBe(after1)
    expect(d.undo()).toBe(true)
    expect(d.total()).toBe(0)
    expect(d.undo()).toBe(false)
    expect(d.redo()).toBe(true)
    expect(d.total()).toBe(after1)
    expect(d.redo()).toBe(true)
    expect(d.total()).toBe(after2)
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
    d.undo()
    expect(d.total()).toBe(n)
    d.beginStroke()
    d.stamp('coronal', 5, 5, 1, 1) // already painted
    expect(d.endStroke()).toBe(false)
  })

  it('clear is a single undoable stroke and redo stack resets on new strokes', () => {
    const d = new PaintDoc(fullBrain(), dims)
    d.beginStroke()
    d.stamp('sagittal', 4, 4, 2, 1)
    d.stamp('axial', 4, 4, 2, 1)
    d.endStroke()
    const n = d.total()
    expect(d.clear()).toBe(true)
    expect(d.total()).toBe(0)
    expect(d.clear()).toBe(false)
    d.undo()
    expect(d.total()).toBe(n)
    d.undo()
    expect(d.canRedo).toBe(true)
    d.beginStroke()
    d.stamp('coronal', 2, 2, 1, 1)
    d.endStroke()
    expect(d.canRedo).toBe(false)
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
  })

  it('notifies listeners with changed cells', () => {
    const d = new PaintDoc(fullBrain(), dims)
    const seen: [View, number | null][] = []
    d.subscribe((v, cells) => seen.push([v, cells ? cells.length : null]))
    d.beginStroke()
    d.stamp('coronal', 5.5, 5.5, 1, 1)
    d.endStroke()
    d.undo()
    expect(seen).toEqual([
      ['coronal', 5],
      ['coronal', null],
    ])
  })
})
