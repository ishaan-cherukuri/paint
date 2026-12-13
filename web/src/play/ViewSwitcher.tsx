// Phone layout only: one view on screen at a time, picked with this tab strip. Each tab shows a
// live thumbnail of what is painted in that view and its painted-cell count (tap to switch; no
// swipe). Keyboard: Left/Right/Home/End move between tabs (automatic activation), Tab moves on
// to the active view's canvas.
import { useEffect, useRef, useState } from 'preact/hooks'
import type { GlassView } from '../generated/glass.ts'
import type { PaintDoc } from '../lib/paint.ts'
import { VIEWS, type DecodedView, type View } from '../lib/puzzle.ts'
import { VIEW_META } from '../lib/views.ts'
import { CheckIcon } from '../ui/icons.tsx'

interface Props {
  active: View
  onSelect: (v: View) => void
  views: Record<View, DecodedView>
  doc: PaintDoc
  /** bumps after every committed change, so thumbnails redraw */
  rev: number
}

const fmt = new Intl.NumberFormat('en-US')
export const tabId = (v: View) => `tab-${v}`

export function ViewSwitcher({ active, onSelect, views, doc, rev }: Props) {
  const refs = useRef<Partial<Record<View, HTMLButtonElement | null>>>({})
  const [glass, setGlass] = useState<Record<View, GlassView> | null>(null)
  useEffect(() => {
    let alive = true
    import('../generated/glass.ts').then((m) => alive && setGlass(m.GLASS))
    return () => {
      alive = false
    }
  }, [])

  const onKeyDown = (e: KeyboardEvent) => {
    const i = VIEWS.indexOf(active)
    let next = -1
    if (e.key === 'ArrowRight') next = (i + 1) % VIEWS.length
    else if (e.key === 'ArrowLeft') next = (i + VIEWS.length - 1) % VIEWS.length
    else if (e.key === 'Home') next = 0
    else if (e.key === 'End') next = VIEWS.length - 1
    if (next < 0) return
    e.preventDefault()
    onSelect(VIEWS[next])
    refs.current[VIEWS[next]]?.focus()
  }

  return (
    <div class="switcher" role="tablist" aria-label="Brain view" onKeyDown={onKeyDown}>
      {VIEWS.map((v) => {
        const m = VIEW_META[v]
        const n = doc.count(v)
        const on = v === active
        return (
          <button
            key={v}
            ref={(el) => {
              refs.current[v] = el
            }}
            type="button"
            role="tab"
            id={tabId(v)}
            class="sw-tab"
            aria-selected={on}
            aria-controls={`panel-${v}`}
            tabIndex={on ? 0 : -1}
            data-painted={n > 0 ? '' : undefined}
            onClick={() => onSelect(v)}
          >
            <Thumb data={views[v]} view={v} doc={doc} rev={rev} glass={glass?.[v] ?? null} />
            <span class="sw-text">
              <span class="sw-name">
                {m.short}
                <span class="sr-only"> view ({m.title.toLowerCase()})</span>
              </span>
              <span class="sw-state">
                {n > 0 ? (
                  <>
                    <CheckIcon />
                    <span class="num">{fmt.format(n)}</span>
                    <span class="sr-only"> cells painted</span>
                  </>
                ) : (
                  <>
                    Empty<span class="sr-only">, not painted yet</span>
                  </>
                )}
              </span>
            </span>
          </button>
        )
      })}
    </div>
  )
}

/** One pixel per cell: faint silhouette, painted cells in paint colour, glass outline on top. */
function Thumb({ data, view, doc, rev, glass }: { data: DecodedView; view: View; doc: PaintDoc; rev: number; glass: GlassView | null }) {
  const ref = useRef<HTMLCanvasElement>(null)
  const { w, h } = data
  useEffect(() => {
    const c = ref.current
    const ctx = c?.getContext('2d')
    if (!c || !ctx) return
    const img = ctx.createImageData(w, h)
    const px = new Uint32Array(img.data.buffer)
    const mask = doc.masks[view]
    // little-endian ABGR
    const BRAIN = (40 << 24) | (245 << 16) | (205 << 8) | 160
    const PAINT = (255 << 24) | (255 << 16) | (226 << 8) | 79
    for (let i = 0; i < px.length; i++) px[i] = mask[i] ? PAINT : data.brain[i] ? BRAIN : 0
    ctx.putImageData(img, 0, 0)
  }, [data, view, doc, rev, w, h])
  return (
    <span class="sw-thumb" aria-hidden="true" style={{ '--w': w, '--h': h }}>
      <canvas ref={ref} width={w} height={h} />
      {glass && (
        <svg viewBox={`0 0 ${w} ${h}`} preserveAspectRatio="none">
          <path d={glass.outline} vector-effect="non-scaling-stroke" />
        </svg>
      )}
    </span>
  )
}
