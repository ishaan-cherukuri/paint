import { describe, expect, it } from 'vitest'
import { VIEWS } from './puzzle.ts'
import { viewName } from './reveal.ts'
import { EDGE_NAMES, VIEW_META } from './views.ts'

describe('view labels (neurological convention, pipeline/SCHEMA.md)', () => {
  it('calls the coronal view the back view, never the front', () => {
    expect(VIEW_META.coronal.sub).toBe('back view')
    expect(VIEW_META.coronal.short).toBe('Back')
    expect(viewName('coronal')).toBe('Coronal (back) view')
    for (const v of VIEWS) expect(`${VIEW_META[v].sub} ${VIEW_META[v].short}`).not.toMatch(/front/i)
  })
  it('puts the subject’s left on the viewer’s left in the back and top views', () => {
    // edges are [top, right, bottom, left]
    expect(VIEW_META.coronal.edges).toEqual(['S', 'R', 'I', 'L'])
    expect(VIEW_META.axial.edges).toEqual(['A', 'R', 'P', 'L'])
    // side view: nose (anterior) on the right
    expect(VIEW_META.sagittal.edges).toEqual(['S', 'A', 'I', 'P'])
  })
  it('names every edge letter', () => {
    for (const v of VIEWS) for (const e of VIEW_META[v].edges) expect(EDGE_NAMES[e]).toBeTruthy()
  })
})
