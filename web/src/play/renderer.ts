/**
 * Draws one view: a faint paper silhouette, then the painting as flat poster paint, one shade
 * per paint level (1 light -> 3 dark).
 *
 * The scored state is the exact cell levels (PaintDoc.masks); this is display only. The painted
 * cells are tent-blurred into a field, bilinearly upsampled K times and passed through a
 * smoothstep, so cell staircases render as smooth contours; the local mean paint level is
 * upsampled the same way and picks the shade. Updates are dirty-rect: a
 * stamp recomputes only the affected cells' pixels. Each view redraws only when it changed
 * (see scheduleDraw). With `hatch`, the paint is drawn as diagonal ink stripes instead (the
 * reveal's overlap layer, so overlap reads by pattern and not by colour alone).
 */
import type { PaintDoc } from '../lib/paint.ts'
import type { View } from '../lib/puzzle.ts'

const K = 4 // hi-res paint pixels per cell

type RGB = readonly [number, number, number]

/** Core colour of paint levels 1, 2, 3; contour edges are drawn a little darker. */
export interface Palette {
  shades: readonly [RGB, RGB, RGB]
}

// cobalt poster paint: level 2 is --paint in styles.css, 1 a light wash, 3 a dark coat
export const PAINT_PALETTE: Palette = { shades: [[118, 148, 228], [40, 84, 200], [20, 40, 128]] }

export interface RendererOptions {
  /** draw the glassy silhouette under the blob (default true) */
  background?: boolean
  palette?: Palette
  /** draw as diagonal stripes (overlap on the reveal) */
  hatch?: boolean
}

const smooth = (e0: number, e1: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - e0) / (e1 - e0)))
  return t * t * (3 - 2 * t)
}

function makeCanvas(w: number, h: number): HTMLCanvasElement {
  const c = document.createElement('canvas')
  c.width = w
  c.height = h
  return c
}

function ctx2d(c: HTMLCanvasElement): CanvasRenderingContext2D {
  const ctx = c.getContext('2d')
  if (!ctx) throw new Error('2D canvas unavailable')
  return ctx
}

export class ViewRenderer {
  readonly view: View
  private readonly w: number
  private readonly h: number
  private readonly brain: Uint8Array
  private readonly doc: PaintDoc
  private readonly canvas: HTMLCanvasElement
  private readonly ctx: CanvasRenderingContext2D

  private readonly field: Float32Array
  /** mean paint level (1..3) of the painted cells around each cell */
  private readonly level: Float32Array
  private readonly hi: HTMLCanvasElement
  private readonly hiCtx: CanvasRenderingContext2D
  private readonly hiImg: ImageData
  private readonly hi32: Uint32Array
  private bg: HTMLCanvasElement | null = null
  private dirty: { c0: number; r0: number; c1: number; r1: number } | null = null
  private readonly background: boolean
  private readonly palette: Palette
  private readonly hatch: boolean

  constructor(
    canvas: HTMLCanvasElement,
    view: View,
    w: number,
    h: number,
    brain: Uint8Array,
    doc: PaintDoc,
    opts: RendererOptions = {},
  ) {
    this.background = opts.background ?? true
    this.palette = opts.palette ?? PAINT_PALETTE
    this.hatch = opts.hatch ?? false
    this.canvas = canvas
    this.ctx = ctx2d(canvas)
    this.view = view
    this.w = w
    this.h = h
    this.brain = brain
    this.doc = doc
    this.field = new Float32Array(w * h)
    this.level = new Float32Array(w * h).fill(1)
    this.hi = makeCanvas(w * K, h * K)
    this.hiCtx = ctx2d(this.hi)
    this.hiImg = this.hiCtx.createImageData(w * K, h * K)
    this.hi32 = new Uint32Array(this.hiImg.data.buffer)
    this.invalidate(null)
  }

  /** Mark cells as changed (null = everything). Call scheduleDraw afterwards. */
  invalidate(cells: readonly number[] | null) {
    const { w, h } = this
    let c0: number, r0: number, c1: number, r1: number
    if (cells === null) {
      ;[c0, r0, c1, r1] = [0, 0, w - 1, h - 1]
    } else {
      if (!cells.length) return
      c0 = w
      r0 = h
      c1 = -1
      r1 = -1
      for (const i of cells) {
        const r = (i / w) | 0
        const c = i - r * w
        if (c < c0) c0 = c
        if (c > c1) c1 = c
        if (r < r0) r0 = r
        if (r > r1) r1 = r
      }
    }
    const d = this.dirty
    this.dirty = d
      ? { c0: Math.min(d.c0, c0), r0: Math.min(d.r0, r0), c1: Math.max(d.c1, c1), r1: Math.max(d.r1, r1) }
      : { c0, r0, c1, r1 }
  }

  /** Recompute field + pixels in the dirty rect. */
  private flush() {
    const d = this.dirty
    if (!d) return
    this.dirty = null
    const { w, h, field, level } = this
    const m = this.doc.masks[this.view]
    const [S1, S2, S3] = this.palette.shades
    // field: 3x3 tent blur of painted cells ([1 2 1] x [1 2 1] / 16), over dirty rect grown by
    // 1; level: the same blur of the levels divided by the blur of painted cells
    const fc0 = Math.max(0, d.c0 - 1)
    const fc1 = Math.min(w - 1, d.c1 + 1)
    const fr0 = Math.max(0, d.r0 - 1)
    const fr1 = Math.min(h - 1, d.r1 + 1)
    const TENT = [1, 2, 1]
    for (let r = fr0; r <= fr1; r++) {
      for (let c = fc0; c <= fc1; c++) {
        let s = 0
        let sl = 0
        for (let dr = -1; dr <= 1; dr++) {
          const rr = r + dr
          if (rr < 0 || rr >= h) continue
          for (let dc = -1; dc <= 1; dc++) {
            const cc = c + dc
            if (cc < 0 || cc >= w) continue
            const lv = m[rr * w + cc]
            if (!lv) continue
            const k = TENT[dr + 1] * TENT[dc + 1]
            s += k
            sl += k * lv
          }
        }
        // keep painted cells solidly inside the contour
        const v = s / 16
        const i = r * w + c
        field[i] = m[i] ? Math.max(v, 0.62) : v
        level[i] = s ? sl / s : 1
      }
    }

    // hi-res contour pixels: bilinear upsample of the field + smoothstep, over field rect + 1
    const W = w * K
    const pc0 = Math.max(0, fc0 - 1) * K
    const pc1 = Math.min(w, fc1 + 2) * K - 1
    const pr0 = Math.max(0, fr0 - 1) * K
    const pr1 = Math.min(h, fr1 + 2) * K - 1
    const out = this.hi32
    for (let py = pr0; py <= pr1; py++) {
      const v = (py + 0.5) / K - 0.5
      let ra = Math.floor(v)
      const fy = v - ra
      let rb = ra + 1
      if (ra < 0) ra = 0
      if (rb > h - 1) rb = h - 1
      for (let px = pc0; px <= pc1; px++) {
        const u = (px + 0.5) / K - 0.5
        let ca = Math.floor(u)
        const fx = u - ca
        let cb = ca + 1
        if (ca < 0) ca = 0
        if (cb > w - 1) cb = w - 1
        const f =
          (field[ra * w + ca] * (1 - fx) + field[ra * w + cb] * fx) * (1 - fy) +
          (field[rb * w + ca] * (1 - fx) + field[rb * w + cb] * fx) * fy
        const a = smooth(0.4, 0.52, f)
        if (a <= 0) {
          out[py * W + px] = 0
          continue
        }
        const lv =
          (level[ra * w + ca] * (1 - fx) + level[ra * w + cb] * fx) * (1 - fy) +
          (level[rb * w + ca] * (1 - fx) + level[rb * w + cb] * fx) * fy
        // shade by level: smoothstep within each step so levels read as distinct coats
        const lo = lv < 2 ? S1 : S2
        const hi = lv < 2 ? S2 : S3
        const mix = smooth(0.3, 0.7, lv < 2 ? lv - 1 : lv - 2)
        const e = 0.86 + 0.14 * smooth(0.5, 1, f) // contour edge a little darker
        const R = (lo[0] + (hi[0] - lo[0]) * mix) * e
        const G = (lo[1] + (hi[1] - lo[1]) * mix) * e
        const B = (lo[2] + (hi[2] - lo[2]) * mix) * e
        const A = 255 * a * 0.97 // matte: nearly opaque
        out[py * W + px] = ((A & 255) << 24) | ((B & 255) << 16) | ((G & 255) << 8) | (R & 255)
      }
    }
    this.hiCtx.putImageData(this.hiImg, 0, 0, pc0, pr0, pc1 - pc0 + 1, pr1 - pr0 + 1)
  }

  /** Rebuild the static background for the current canvas size. */
  private buildBackground() {
    const { canvas, w, h, brain } = this
    const bg = makeCanvas(canvas.width, canvas.height)
    const ctx = ctx2d(bg)
    const sx = canvas.width / w
    const sy = canvas.height / h
    // silhouette alpha mask, upscaled smoothly
    const sil = makeCanvas(w, h)
    const sctx = ctx2d(sil)
    const img = sctx.createImageData(w, h)
    const d32 = new Uint32Array(img.data.buffer)
    for (let i = 0; i < brain.length; i++) d32[i] = brain[i] ? 0xffffffff : 0
    sctx.putImageData(img, 0, 0)
    ctx.imageSmoothingEnabled = true
    ctx.imageSmoothingQuality = 'high'
    ctx.drawImage(sil, 0, 0, bg.width, bg.height)
    // the silhouette as a faint warm-grey wash on the paper
    ctx.globalCompositeOperation = 'source-in'
    ctx.fillStyle = 'rgba(94, 85, 74, 0.08)'
    ctx.fillRect(0, 0, bg.width, bg.height)
    // 10 mm graticule dots inside the brain (every 5 cells)
    ctx.globalCompositeOperation = 'source-over'
    ctx.fillStyle = 'rgba(31, 27, 22, 0.16)'
    const dot = Math.max(0.8, Math.min(sx, sy) * 0.12)
    for (let r = 2; r < h; r += 5) {
      for (let c = 2; c < w; c += 5) {
        if (!brain[r * w + c]) continue
        ctx.beginPath()
        ctx.arc((c + 0.5) * sx, (r + 0.5) * sy, dot, 0, Math.PI * 2)
        ctx.fill()
      }
    }
    this.bg = bg
  }

  /** Match the backing store to the element's CSS size * devicePixelRatio. */
  resize(cssW: number, cssH: number, dpr: number) {
    const W = Math.max(1, Math.round(cssW * dpr))
    const H = Math.max(1, Math.round(cssH * dpr))
    if (W === this.canvas.width && H === this.canvas.height && (this.bg || !this.background)) return
    this.canvas.width = W
    this.canvas.height = H
    if (this.background) this.buildBackground()
  }

  draw() {
    this.flush()
    const { ctx, canvas } = this
    const W = canvas.width
    const H = canvas.height
    ctx.globalCompositeOperation = 'source-over'
    ctx.globalAlpha = 1
    ctx.clearRect(0, 0, W, H)
    if (this.bg) ctx.drawImage(this.bg, 0, 0)
    if (this.doc.count(this.view) === 0) return
    ctx.imageSmoothingEnabled = true
    ctx.imageSmoothingQuality = 'high'
    // body
    ctx.globalCompositeOperation = 'source-over'
    ctx.globalAlpha = 1
    ctx.drawImage(this.hi, 0, 0, W, H)
    if (this.hatch) {
      // keep the shape only where the stripes are: 45° ink lines every ~6 css px
      const step = Math.max(4, Math.round(6 * (W / this.canvas.clientWidth || 1)))
      ctx.globalCompositeOperation = 'destination-in'
      ctx.lineWidth = step * 0.42
      ctx.strokeStyle = '#000'
      ctx.beginPath()
      for (let x = -H; x < W; x += step) {
        ctx.moveTo(x, H)
        ctx.lineTo(x + H, 0)
      }
      ctx.stroke()
      ctx.globalCompositeOperation = 'source-over'
    }
  }
}

// One rAF for all views; only views that asked are redrawn.
const queued = new Set<ViewRenderer>()
let raf = 0
export function scheduleDraw(r: ViewRenderer) {
  queued.add(r)
  if (raf) return
  raf = requestAnimationFrame(() => {
    raf = 0
    const list = [...queued]
    queued.clear()
    for (const q of list) q.draw()
  })
}
export function cancelDraw(r: ViewRenderer) {
  queued.delete(r)
}
