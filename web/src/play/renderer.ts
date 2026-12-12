/**
 * Draws one view: a glassy silhouette background, then the painting as a soft luminous blob.
 *
 * The scored state is the exact cell set (PaintDoc.masks); this is display only. The cell mask
 * is tent-blurred into a field, bilinearly upsampled K times and passed through a smoothstep, so
 * cell staircases render as smooth contours with a brighter core. Updates are dirty-rect: a
 * stamp recomputes only the affected cells' pixels. A bloom is two cheap downsampled copies of
 * the field drawn additively. Each view redraws only when it changed (see scheduleDraw).
 */
import type { PaintDoc } from '../lib/paint.ts'
import type { View } from '../lib/puzzle.ts'

const K = 4 // hi-res paint pixels per cell

/** Colours of a painted blob: contour edge -> bright core, and the bloom tint. */
export interface Palette {
  edge: readonly [number, number, number]
  core: readonly [number, number, number]
  glow: readonly [number, number, number]
}

// paint palette (cool cyan)
export const PAINT_PALETTE: Palette = { edge: [24, 140, 255], core: [140, 244, 255], glow: [60, 220, 255] }

export interface RendererOptions {
  /** draw the glassy silhouette under the blob (default true) */
  background?: boolean
  palette?: Palette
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
  private readonly hi: HTMLCanvasElement
  private readonly hiCtx: CanvasRenderingContext2D
  private readonly hiImg: ImageData
  private readonly hi32: Uint32Array
  private readonly glow: HTMLCanvasElement
  private readonly glowCtx: CanvasRenderingContext2D
  private readonly glowImg: ImageData
  private readonly glow32: Uint32Array
  private readonly glowHalf: HTMLCanvasElement
  private readonly glowQuarter: HTMLCanvasElement
  private bg: HTMLCanvasElement | null = null
  private dirty: { c0: number; r0: number; c1: number; r1: number } | null = null
  private readonly background: boolean
  private readonly palette: Palette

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
    this.canvas = canvas
    this.ctx = ctx2d(canvas)
    this.view = view
    this.w = w
    this.h = h
    this.brain = brain
    this.doc = doc
    this.field = new Float32Array(w * h)
    this.hi = makeCanvas(w * K, h * K)
    this.hiCtx = ctx2d(this.hi)
    this.hiImg = this.hiCtx.createImageData(w * K, h * K)
    this.hi32 = new Uint32Array(this.hiImg.data.buffer)
    this.glow = makeCanvas(w, h)
    this.glowCtx = ctx2d(this.glow)
    this.glowImg = this.glowCtx.createImageData(w, h)
    this.glow32 = new Uint32Array(this.glowImg.data.buffer)
    this.glowHalf = makeCanvas(Math.ceil(w / 2), Math.ceil(h / 2))
    this.glowQuarter = makeCanvas(Math.ceil(w / 4), Math.ceil(h / 4))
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
    const { w, h, field } = this
    const m = this.doc.masks[this.view]
    const { edge: EDGE, core: CORE, glow: GLOW } = this.palette
    const glowRGB = (GLOW[2] << 16) | (GLOW[1] << 8) | GLOW[0]
    // field: 3x3 tent blur of the mask ([1 2 1] x [1 2 1] / 16), over dirty rect grown by 1
    const fc0 = Math.max(0, d.c0 - 1)
    const fc1 = Math.min(w - 1, d.c1 + 1)
    const fr0 = Math.max(0, d.r0 - 1)
    const fr1 = Math.min(h - 1, d.r1 + 1)
    const at = (r: number, c: number) => (r < 0 || r >= h || c < 0 || c >= w ? 0 : m[r * w + c])
    for (let r = fr0; r <= fr1; r++) {
      for (let c = fc0; c <= fc1; c++) {
        const s =
          at(r - 1, c - 1) + 2 * at(r - 1, c) + at(r - 1, c + 1) +
          2 * at(r, c - 1) + 4 * at(r, c) + 2 * at(r, c + 1) +
          at(r + 1, c - 1) + 2 * at(r + 1, c) + at(r + 1, c + 1)
        // keep painted cells solidly inside the contour
        const v = s / 16
        field[r * w + c] = m[r * w + c] ? Math.max(v, 0.62) : v
      }
    }
    // glow: field as alpha at cell resolution
    for (let r = fr0; r <= fr1; r++) {
      for (let c = fc0; c <= fc1; c++) {
        const a = Math.round(255 * field[r * w + c])
        this.glow32[r * w + c] = (a << 24) | glowRGB
      }
    }
    this.glowCtx.putImageData(this.glowImg, 0, 0, fc0, fr0, fc1 - fc0 + 1, fr1 - fr0 + 1)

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
        const t = smooth(0.5, 1, f) // core brightness
        const R = EDGE[0] + (CORE[0] - EDGE[0]) * t
        const G = EDGE[1] + (CORE[1] - EDGE[1]) * t
        const B = EDGE[2] + (CORE[2] - EDGE[2]) * t
        const A = 255 * a * (0.72 + 0.26 * t)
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
    // tint the silhouette as frosted glass: cool top light falling off downwards
    ctx.globalCompositeOperation = 'source-in'
    const g = ctx.createRadialGradient(bg.width * 0.45, bg.height * 0.2, 0, bg.width * 0.5, bg.height * 0.5, Math.max(bg.width, bg.height) * 0.75)
    g.addColorStop(0, 'rgba(140, 180, 235, 0.13)')
    g.addColorStop(1, 'rgba(90, 120, 170, 0.05)')
    ctx.fillStyle = g
    ctx.fillRect(0, 0, bg.width, bg.height)
    // 10 mm graticule dots inside the brain (every 5 cells)
    ctx.globalCompositeOperation = 'source-over'
    ctx.fillStyle = 'rgba(170, 200, 240, 0.22)'
    const dot = Math.max(0.8, Math.min(sx, sy) * 0.16)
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
    // bloom: progressively downsampled copies of the field, added on top of each other
    const half = ctx2d(this.glowHalf)
    half.clearRect(0, 0, this.glowHalf.width, this.glowHalf.height)
    half.drawImage(this.glow, 0, 0, this.glowHalf.width, this.glowHalf.height)
    const quarter = ctx2d(this.glowQuarter)
    quarter.clearRect(0, 0, this.glowQuarter.width, this.glowQuarter.height)
    quarter.drawImage(this.glowHalf, 0, 0, this.glowQuarter.width, this.glowQuarter.height)
    ctx.globalCompositeOperation = 'lighter'
    ctx.globalAlpha = 0.32
    ctx.drawImage(this.glowQuarter, 0, 0, W, H)
    ctx.globalAlpha = 0.28
    ctx.drawImage(this.glowHalf, 0, 0, W, H)
    // body
    ctx.globalCompositeOperation = 'source-over'
    ctx.globalAlpha = 1
    ctx.drawImage(this.hi, 0, 0, W, H)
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
