import { useEffect, useRef, useState } from 'preact/hooks'
import type { GlassView } from '../generated/glass.ts'
import type { PaintDoc } from '../lib/paint.ts'
import type { DecodedView, View } from '../lib/puzzle.ts'
import { cancelDraw, scheduleDraw, ViewRenderer } from './renderer.ts'

export type Tool = 'brush' | 'eraser'

export interface ToolState {
  tool: Tool
  size: number
}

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

interface Props {
  view: View
  data: DecodedView
  doc: PaintDoc
  tools: { current: ToolState }
  count: number
  /** a stroke ended (or nothing changed: `changed` false) */
  onCommit: (changed: boolean) => void
  onToolKey: (key: string) => void
}

const fmt = new Intl.NumberFormat('en-US')

export function ViewPanel({ view, data, doc, tools, count, onCommit, onToolKey }: Props) {
  const boxRef = useRef<HTMLDivElement>(null)
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const ringRef = useRef<HTMLDivElement>(null)
  const commitRef = useRef(onCommit)
  commitRef.current = onCommit
  const toolKeyRef = useRef(onToolKey)
  toolKeyRef.current = onToolKey
  const { w, h } = data
  const meta = META[view]
  // Outline path data is a separate chunk, fetched in parallel with the puzzle.
  const [glass, setGlass] = useState<GlassView | null>(null)
  useEffect(() => {
    let alive = true
    import('../generated/glass.ts').then((m) => alive && setGlass(m.GLASS[view]))
    return () => {
      alive = false
    }
  }, [view])

  useEffect(() => {
    const box = boxRef.current!
    const canvas = canvasRef.current!
    const ring = ringRef.current!
    const renderer = new ViewRenderer(canvas, view, w, h, data.brain, doc)
    const unsub = doc.subscribe((v, cells) => {
      if (v !== view) return
      renderer.invalidate(cells)
      scheduleDraw(renderer)
    })

    const ro = new ResizeObserver((entries) => {
      const e = entries[0]
      const size = e.contentBoxSize?.[0]
      const cw = size ? size.inlineSize : e.contentRect.width
      const ch = size ? size.blockSize : e.contentRect.height
      renderer.resize(cw, ch, Math.min(window.devicePixelRatio || 1, 3))
      scheduleDraw(renderer)
    })
    ro.observe(canvas)

    // ---- brush ring (pointer hover or keyboard cursor) ----
    let ringMode: 'off' | 'pointer' | 'keyboard' = 'off'
    let ringX = w / 2
    let ringY = h / 2
    const placeRing = () => {
      if (ringMode === 'off') {
        ring.style.opacity = '0'
        return
      }
      const rect = canvas.getBoundingClientRect()
      const s = rect.width / w
      const d = Math.max(6, 2 * tools.current.size * s)
      ring.style.width = `${d}px`
      ring.style.height = `${d}px`
      ring.style.transform = `translate(${ringX * s - d / 2}px, ${ringY * s - d / 2}px)`
      ring.style.opacity = '1'
      ring.dataset.mode = ringMode
      ring.dataset.tool = tools.current.tool
    }

    // ---- pointer painting ----
    let active: number | null = null
    let rect: DOMRect | null = null
    let lastX = 0
    let lastY = 0
    const toCell = (e: PointerEvent): [number, number] => {
      const r = rect ?? canvas.getBoundingClientRect()
      return [((e.clientX - r.left) / r.width) * w, ((e.clientY - r.top) / r.height) * h]
    }
    const value = (): 0 | 1 => (tools.current.tool === 'eraser' ? 0 : 1)

    const onDown = (e: PointerEvent) => {
      if (active !== null || (e.pointerType === 'mouse' && e.button !== 0)) return
      e.preventDefault()
      active = e.pointerId
      canvas.setPointerCapture(e.pointerId)
      rect = canvas.getBoundingClientRect()
      ;[lastX, lastY] = toCell(e)
      doc.beginStroke()
      doc.stamp(view, lastX, lastY, tools.current.size, value())
      box.dataset.painting = 'true'
      if (e.pointerType === 'mouse') {
        ringMode = 'pointer'
        ringX = lastX
        ringY = lastY
        placeRing()
      }
    }
    const onMove = (e: PointerEvent) => {
      if (active === null) {
        if (e.pointerType === 'mouse') {
          ;[ringX, ringY] = toCell(e)
          ringMode = 'pointer'
          placeRing()
        }
        return
      }
      if (e.pointerId !== active) return
      const samples = typeof e.getCoalescedEvents === 'function' ? e.getCoalescedEvents() : []
      const list = samples.length ? samples : [e]
      const r = tools.current.size
      const v = value()
      for (const s of list) {
        const [x, y] = toCell(s)
        doc.line(view, lastX, lastY, x, y, r, v)
        lastX = x
        lastY = y
      }
      if (e.pointerType === 'mouse') {
        ringX = lastX
        ringY = lastY
        placeRing()
      }
    }
    const onUp = (e: PointerEvent) => {
      if (e.pointerId !== active) return
      active = null
      rect = null
      delete box.dataset.painting
      commitRef.current(doc.endStroke())
    }
    const onLeave = (e: PointerEvent) => {
      if (e.pointerType === 'mouse' && active === null && ringMode === 'pointer') {
        ringMode = 'off'
        placeRing()
      }
    }

    // ---- keyboard painting ----
    // Start the cursor at the silhouette's centroid.
    let sx = 0
    let sy = 0
    let n = 0
    for (let i = 0; i < data.brain.length; i++) {
      if (!data.brain[i]) continue
      sx += i % w
      sy += Math.floor(i / w)
      n++
    }
    let curX = n ? Math.floor(sx / n) + 0.5 : w / 2
    let curY = n ? Math.floor(sy / n) + 0.5 : h / 2
    let keyPainting = false
    const showCursor = () => {
      if (document.activeElement !== canvas) return
      ringMode = 'keyboard'
      ringX = curX
      ringY = curY
      placeRing()
    }
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return
      const step = e.shiftKey ? 4 : 1
      let dx = 0
      let dy = 0
      switch (e.key) {
        case 'ArrowLeft':
          dx = -step
          break
        case 'ArrowRight':
          dx = step
          break
        case 'ArrowUp':
          dy = -step
          break
        case 'ArrowDown':
          dy = step
          break
        case ' ':
        case 'Enter':
          e.preventDefault()
          if (!e.repeat && !keyPainting) {
            keyPainting = true
            doc.beginStroke()
            doc.stamp(view, curX, curY, tools.current.size, value())
          }
          showCursor()
          return
        case 'Escape':
          canvas.blur()
          return
        default:
          if (['e', 'E', 'b', 'B', '[', ']'].includes(e.key)) {
            e.preventDefault()
            toolKeyRef.current(e.key)
            requestAnimationFrame(showCursor)
          }
          return
      }
      e.preventDefault()
      const nx = Math.min(w - 0.5, Math.max(0.5, curX + dx))
      const ny = Math.min(h - 0.5, Math.max(0.5, curY + dy))
      if (keyPainting) doc.line(view, curX, curY, nx, ny, tools.current.size, value())
      curX = nx
      curY = ny
      showCursor()
    }
    const onKeyUp = (e: KeyboardEvent) => {
      if ((e.key === ' ' || e.key === 'Enter') && keyPainting) {
        keyPainting = false
        commitRef.current(doc.endStroke())
      }
    }
    const onFocus = () => {
      if (canvas.matches(':focus-visible')) showCursor()
    }
    const onBlur = () => {
      if (keyPainting) {
        keyPainting = false
        commitRef.current(doc.endStroke())
      }
      if (ringMode === 'keyboard') {
        ringMode = 'off'
        placeRing()
      }
    }
    const onToolChange = () => placeRing()

    canvas.addEventListener('pointerdown', onDown)
    canvas.addEventListener('pointermove', onMove)
    canvas.addEventListener('pointerup', onUp)
    canvas.addEventListener('pointercancel', onUp)
    canvas.addEventListener('pointerleave', onLeave)
    canvas.addEventListener('keydown', onKeyDown)
    canvas.addEventListener('keyup', onKeyUp)
    canvas.addEventListener('focus', onFocus)
    canvas.addEventListener('blur', onBlur)
    box.addEventListener('ptb:tools', onToolChange)
    return () => {
      unsub()
      ro.disconnect()
      cancelDraw(renderer)
      canvas.removeEventListener('pointerdown', onDown)
      canvas.removeEventListener('pointermove', onMove)
      canvas.removeEventListener('pointerup', onUp)
      canvas.removeEventListener('pointercancel', onUp)
      canvas.removeEventListener('pointerleave', onLeave)
      canvas.removeEventListener('keydown', onKeyDown)
      canvas.removeEventListener('keyup', onKeyUp)
      canvas.removeEventListener('focus', onFocus)
      canvas.removeEventListener('blur', onBlur)
      box.removeEventListener('ptb:tools', onToolChange)
    }
  }, [view, data, doc, w, h, tools])

  const [top, right, bottom, left] = meta.edges
  const label = `${meta.title} view (${meta.sub}). Paint canvas: arrow keys move the cursor, hold Space to paint, E toggles the eraser, [ and ] change brush size.`

  return (
    <figure class="view" data-view={view} style={{ '--w': w, '--h': h }}>
      <figcaption class="view-cap">
        <span class="view-idx" aria-hidden="true">
          {meta.index}
        </span>
        <span class="view-title">{meta.title}</span>
        <span class="view-sub">{meta.sub}</span>
        <span class="view-count" data-cells={count}>
          {count === 0 ? 'unpainted' : `${fmt.format(count)} cells`}
        </span>
      </figcaption>
      <div class="view-frame">
        <div class="view-box" ref={boxRef}>
          <span class="edge edge-t" title={EDGE_NAMES[top]}>{top}</span>
          <span class="edge edge-r" title={EDGE_NAMES[right]}>{right}</span>
          <span class="edge edge-b" title={EDGE_NAMES[bottom]}>{bottom}</span>
          <span class="edge edge-l" title={EDGE_NAMES[left]}>{left}</span>
          <canvas
            ref={canvasRef}
            class="view-canvas"
            tabIndex={0}
            role="application"
            aria-roledescription="paint canvas"
            aria-label={label}
          />
          {glass && (
            <svg class="glass" viewBox={`0 0 ${w} ${h}`} preserveAspectRatio="none" aria-hidden="true">
              <path class="glass-glow" d={glass.outline} vector-effect="non-scaling-stroke" />
              <path class="glass-detail" d={glass.detail} vector-effect="non-scaling-stroke" />
              <path class="glass-outline" d={glass.outline} vector-effect="non-scaling-stroke" />
            </svg>
          )}
          <div class="ring" ref={ringRef} aria-hidden="true" />
        </div>
      </div>
    </figure>
  )
}
