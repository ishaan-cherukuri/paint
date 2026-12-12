import { useEffect, useMemo, useRef, useState } from 'preact/hooks'
import type { GlassView } from '../generated/glass.ts'
import { cells as fmtCells } from '../lib/format.ts'
import type { PaintDoc } from '../lib/paint.ts'
import type { DecodedView, View } from '../lib/puzzle.ts'
import { centroid, outlinePath, type ViewAnalysis } from '../lib/reveal.ts'
import { cancelDraw, scheduleDraw, ViewRenderer, type Palette } from '../play/renderer.ts'
import { ContourLayer, HeatLayer } from './mapRenderer.ts'

const META: Record<View, { index: string; title: string; sub: string; edges: [string, string, string, string] }> = {
  // edges: top, right, bottom, left
  sagittal: { index: '01', title: 'Sagittal', sub: 'side view', edges: ['S', 'A', 'I', 'P'] },
  coronal: { index: '02', title: 'Coronal', sub: 'front view', edges: ['S', 'R', 'I', 'L'] },
  axial: { index: '03', title: 'Axial', sub: 'top view', edges: ['A', 'R', 'P', 'L'] },
}
const EDGE_NAMES: Record<string, string> = {
  S: 'superior',
  I: 'inferior',
  A: 'anterior',
  P: 'posterior',
  L: 'left',
  R: 'right',
}

/** Overlap (hit) cells: white-hot. */
const WHITE_HOT: Palette = { edge: [255, 214, 150], core: [255, 253, 240], glow: [255, 226, 170] }

interface Props {
  view: View
  data: DecodedView
  analysis: ViewAnalysis
  bgDoc: PaintDoc
  paintDoc: PaintDoc
  overlapDoc: PaintDoc
  /** cells of the largest missed component when it lies in this view */
  missed: number[] | null
  /** ms before this view's map starts blooming */
  delay: number
  /** dice percent as currently counted up, and its final value */
  shownPct: number
  finalPct: number
  description: string
}

export function RevealView({ view, data, analysis, bgDoc, paintDoc, overlapDoc, missed, delay, shownPct, finalPct, description }: Props) {
  const boxRef = useRef<HTMLDivElement>(null)
  const bgRef = useRef<HTMLCanvasElement>(null)
  const paintRef = useRef<HTMLCanvasElement>(null)
  const heatRef = useRef<HTMLCanvasElement>(null)
  const overlapRef = useRef<HTMLCanvasElement>(null)
  const contourRef = useRef<HTMLCanvasElement>(null)
  const { w, h } = data
  const meta = META[view]

  const [glass, setGlass] = useState<GlassView | null>(null)
  useEffect(() => {
    let alive = true
    import('../generated/glass.ts').then((m) => alive && setGlass(m.GLASS[view]))
    return () => {
      alive = false
    }
  }, [view])

  useEffect(() => {
    const bg = new ViewRenderer(bgRef.current!, view, w, h, data.brain, bgDoc)
    const paint = new ViewRenderer(paintRef.current!, view, w, h, data.brain, paintDoc, { background: false })
    const overlap = new ViewRenderer(overlapRef.current!, view, w, h, data.brain, overlapDoc, {
      background: false,
      palette: WHITE_HOT,
    })
    const heat = new HeatLayer(heatRef.current!, w, h, data.overlay)
    const contour = new ContourLayer(contourRef.current!, w, h, data.answer)
    const ro = new ResizeObserver((entries) => {
      const e = entries[0]
      const size = e.contentBoxSize?.[0]
      const cw = size ? size.inlineSize : e.contentRect.width
      const ch = size ? size.blockSize : e.contentRect.height
      const dpr = Math.min(window.devicePixelRatio || 1, 3)
      for (const r of [bg, paint, overlap]) {
        r.resize(cw, ch, dpr)
        scheduleDraw(r)
      }
      heat.resize(cw, ch, dpr)
      contour.resize(cw, ch, dpr)
    })
    ro.observe(boxRef.current!)
    return () => {
      ro.disconnect()
      for (const r of [bg, paint, overlap]) cancelDraw(r)
    }
  }, [view, data, w, h, bgDoc, paintDoc, overlapDoc])

  // where the map blooms from: the strongest answer cell; radius reaches the farthest corner
  const bloom = useMemo(() => {
    const i = analysis.peakCell
    const r = i >= 0 ? Math.floor(i / w) : (h - 1) / 2
    const c = i >= 0 ? i - Math.floor(i / w) * w : (w - 1) / 2
    const x = c + 0.5
    const y = r + 0.5
    const R = Math.max(Math.hypot(x, y), Math.hypot(w - x, y), Math.hypot(x, h - y), Math.hypot(w - x, h - y))
    return { '--px': `${(100 * x) / w}%`, '--py': `${(100 * y) / h}%`, '--R': R.toFixed(2) }
  }, [analysis.peakCell, w, h])

  const missedShape = useMemo(() => {
    if (!missed || !missed.length) return null
    const [cx, cy] = centroid(missed, data)
    let top = h
    for (const i of missed) top = Math.min(top, Math.floor(i / w))
    return { d: outlinePath(missed, data), cx, top, flip: top < 10, cy }
  }, [missed, data, w, h])

  const [top, right, bottom, left] = meta.edges

  return (
    <figure
      class="view rv"
      data-view={view}
      style={{ '--w': w, '--h': h, '--delay': `${delay}ms`, ...bloom }}
    >
      <figcaption class="view-cap">
        <span class="view-idx" aria-hidden="true">
          {meta.index}
        </span>
        <span class="view-title">{meta.title}</span>
        <span class="view-sub">{meta.sub}</span>
        <span class="rv-dice num" aria-hidden="true" data-pct={finalPct}>
          {shownPct}
          <small>%</small>
        </span>
        <span class="sr-only">{description}</span>
      </figcaption>
      <div class="view-frame">
        <div class="view-box" ref={boxRef}>
          <span class="edge edge-t" title={EDGE_NAMES[top]} aria-hidden="true">{top}</span>
          <span class="edge edge-r" title={EDGE_NAMES[right]} aria-hidden="true">{right}</span>
          <span class="edge edge-b" title={EDGE_NAMES[bottom]} aria-hidden="true">{bottom}</span>
          <span class="edge edge-l" title={EDGE_NAMES[left]} aria-hidden="true">{left}</span>
          <div class="layers" aria-hidden="true">
            <canvas ref={bgRef} class="layer l-bg" />
            <div class="heat-wrap">
              <canvas ref={heatRef} class="layer l-heat" />
            </div>
            <canvas ref={paintRef} class="layer l-paint" />
            <div class="heat-wrap">
              <canvas ref={overlapRef} class="layer l-overlap" />
              <canvas ref={contourRef} class="layer l-contour" />
            </div>
            <div class="bloom-ring" />
          </div>
          {glass && (
            <svg class="glass" viewBox={`0 0 ${w} ${h}`} preserveAspectRatio="none" aria-hidden="true">
              <path class="glass-glow" d={glass.outline} vector-effect="non-scaling-stroke" />
              <path class="glass-detail" d={glass.detail} vector-effect="non-scaling-stroke" />
              <path class="glass-outline" d={glass.outline} vector-effect="non-scaling-stroke" />
            </svg>
          )}
          {missedShape && (
            <>
              <svg class="missed" viewBox={`0 0 ${w} ${h}`} preserveAspectRatio="none" aria-hidden="true">
                <path class="missed-halo" d={missedShape.d} vector-effect="non-scaling-stroke" />
                <path class="missed-line" d={missedShape.d} vector-effect="non-scaling-stroke" />
              </svg>
              <span
                class={`missed-tag${missedShape.flip ? ' below' : ''}`}
                style={{
                  left: `${(100 * missedShape.cx) / w}%`,
                  top: `${(100 * (missedShape.flip ? missedShape.cy : missedShape.top)) / h}%`,
                }}
                aria-hidden="true"
              >
                Missed
              </span>
            </>
          )}
        </div>
      </div>
      <div class="rv-foot">
        <div class="rv-bar" aria-hidden="true">
          <span style={{ '--v': finalPct / 100 }} />
        </div>
        <p class="rv-counts num" aria-hidden="true">
          <span>
            <i class="key key-you" />
            {analysis.painted === 0 ? 'unpainted' : `${fmtCells(analysis.painted)}`}
          </span>
          <span>
            <i class="key key-true" />
            {fmtCells(analysis.truth)}
          </span>
          <span>
            <i class="key key-hit" />
            {analysis.overlap} overlap
          </span>
        </p>
      </div>
    </figure>
  )
}
