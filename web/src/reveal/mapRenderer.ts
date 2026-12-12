/**
 * Canvas layers for the published map on the reveal screen. Both are computed once at K times
 * the cell resolution and only rescaled on resize:
 *
 * - HeatLayer: the uint8 overlay (MIP of the positive z map / peak z) through the heat colormap,
 *   bilinearly interpolated *before* colour mapping so gradients stay in-palette, plus a soft
 *   additive bloom.
 * - ContourLayer: the thresholded answer (the cells that were scored) as a smooth iso-line of
 *   its tent-blurred mask: a warm white line with a dark halo so it reads on any background.
 */
import { heatColor } from '../lib/reveal.ts'

const K = 4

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

/** Fill a (w*K) x (h*K) RGBA image from a bilinearly-sampled scalar field. */
function upsample(
  field: Float32Array,
  w: number,
  h: number,
  shade: (f: number) => number, // returns packed ABGR (little-endian RGBA)
): HTMLCanvasElement {
  const W = w * K
  const H = h * K
  const c = makeCanvas(W, H)
  const ctx = ctx2d(c)
  const img = ctx.createImageData(W, H)
  const out = new Uint32Array(img.data.buffer)
  for (let py = 0; py < H; py++) {
    const v = (py + 0.5) / K - 0.5
    let ra = Math.floor(v)
    const fy = v - ra
    let rb = ra + 1
    if (ra < 0) ra = 0
    if (rb > h - 1) rb = h - 1
    for (let px = 0; px < W; px++) {
      const u = (px + 0.5) / K - 0.5
      let ca = Math.floor(u)
      const fx = u - ca
      let cb = ca + 1
      if (ca < 0) ca = 0
      if (cb > w - 1) cb = w - 1
      const f =
        (field[ra * w + ca] * (1 - fx) + field[ra * w + cb] * fx) * (1 - fy) +
        (field[rb * w + ca] * (1 - fx) + field[rb * w + cb] * fx) * fy
      out[py * W + px] = shade(f)
    }
  }
  ctx.putImageData(img, 0, 0)
  return c
}

const pack = (r: number, g: number, b: number, a: number) =>
  ((Math.round(a) & 255) << 24) | ((b & 255) << 16) | ((g & 255) << 8) | (r & 255)

abstract class Layer {
  protected readonly canvas: HTMLCanvasElement
  protected readonly ctx: CanvasRenderingContext2D
  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas
    this.ctx = ctx2d(canvas)
  }
  resize(cssW: number, cssH: number, dpr: number) {
    const W = Math.max(1, Math.round(cssW * dpr))
    const H = Math.max(1, Math.round(cssH * dpr))
    if (W === this.canvas.width && H === this.canvas.height) return
    this.canvas.width = W
    this.canvas.height = H
    this.draw()
  }
  abstract draw(): void
}

export class HeatLayer extends Layer {
  private readonly hi: HTMLCanvasElement
  private readonly glowHalf: HTMLCanvasElement
  private readonly glowQuarter: HTMLCanvasElement

  constructor(canvas: HTMLCanvasElement, w: number, h: number, overlay: Uint8Array) {
    super(canvas)
    const field = new Float32Array(w * h)
    for (let i = 0; i < field.length; i++) field[i] = overlay[i] / 255
    // colour LUT over 256 steps
    const lut = new Uint32Array(256)
    for (let k = 0; k < 256; k++) {
      const t = k / 255
      const [r, g, b] = heatColor(t)
      lut[k] = pack(r, g, b, 255 * 0.93 * smooth(0.08, 0.5, t))
    }
    this.hi = upsample(field, w, h, (f) => lut[Math.min(255, Math.max(0, Math.round(f * 255)))])
    // bloom source at cell resolution: brightest parts only
    const glow = makeCanvas(w, h)
    const gctx = ctx2d(glow)
    const gimg = gctx.createImageData(w, h)
    const g32 = new Uint32Array(gimg.data.buffer)
    for (let i = 0; i < field.length; i++) {
      const [r, g, b] = heatColor(field[i])
      g32[i] = pack(r, g, b, 255 * smooth(0.35, 1, field[i]))
    }
    gctx.putImageData(gimg, 0, 0)
    this.glowHalf = makeCanvas(Math.ceil(w / 2), Math.ceil(h / 2))
    ctx2d(this.glowHalf).drawImage(glow, 0, 0, this.glowHalf.width, this.glowHalf.height)
    this.glowQuarter = makeCanvas(Math.ceil(w / 4), Math.ceil(h / 4))
    ctx2d(this.glowQuarter).drawImage(this.glowHalf, 0, 0, this.glowQuarter.width, this.glowQuarter.height)
  }

  draw() {
    const { ctx, canvas } = this
    const W = canvas.width
    const H = canvas.height
    ctx.clearRect(0, 0, W, H)
    ctx.imageSmoothingEnabled = true
    ctx.imageSmoothingQuality = 'high'
    ctx.globalCompositeOperation = 'lighter'
    ctx.globalAlpha = 0.34
    ctx.drawImage(this.glowQuarter, 0, 0, W, H)
    ctx.globalAlpha = 0.22
    ctx.drawImage(this.glowHalf, 0, 0, W, H)
    ctx.globalCompositeOperation = 'source-over'
    ctx.globalAlpha = 1
    ctx.drawImage(this.hi, 0, 0, W, H)
  }
}

export class ContourLayer extends Layer {
  private readonly hi: HTMLCanvasElement

  constructor(canvas: HTMLCanvasElement, w: number, h: number, answer: Uint8Array) {
    super(canvas)
    const field = new Float32Array(w * h)
    const at = (r: number, c: number) => (r < 0 || r >= h || c < 0 || c >= w ? 0 : answer[r * w + c])
    for (let r = 0; r < h; r++) {
      for (let c = 0; c < w; c++) {
        field[r * w + c] =
          (at(r - 1, c - 1) + 2 * at(r - 1, c) + at(r - 1, c + 1) +
            2 * at(r, c - 1) + 4 * at(r, c) + 2 * at(r, c + 1) +
            at(r + 1, c - 1) + 2 * at(r + 1, c) + at(r + 1, c + 1)) / 16
      }
    }
    const LINE = [255, 240, 222]
    this.hi = upsample(field, w, h, (f) => {
      const d = Math.abs(f - 0.47)
      const line = 1 - smooth(0.028, 0.06, d)
      const halo = (1 - smooth(0.06, 0.13, d)) * 0.6
      const a = line + halo * (1 - line)
      if (a <= 0.004) return 0
      const k = line / a // share of the light line in the mix (halo is black)
      return pack(LINE[0] * k, LINE[1] * k, LINE[2] * k, 255 * a)
    })
  }

  draw() {
    const { ctx, canvas } = this
    ctx.clearRect(0, 0, canvas.width, canvas.height)
    ctx.imageSmoothingEnabled = true
    ctx.imageSmoothingQuality = 'high'
    ctx.drawImage(this.hi, 0, 0, canvas.width, canvas.height)
  }
}
