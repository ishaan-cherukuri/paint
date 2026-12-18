/**
 * The landing brain: ~4k surface points of the MNI152 brain mask (web/public/brain-points.bin,
 * written by `uv run ptb-brainpoints`) drawn as matte paint dabs with plain Canvas 2D, turning
 * slowly about the vertical axis. Perspective + depth shading: far dabs are smaller and fainter.
 * Static under reduced motion; paused while the tab is hidden.
 */
const TONES = ['#1f1b16', '#1f1b16', '#2348b5', '#2348b5', '#d33a2c'] // ink, cobalt, red
const PERIOD_MS = 48_000 // one turn
const STATIC_ANGLE = 0.75 // radians, a three-quarter view
const CAMERA = 340 // mm from the centre

/** Parse the N x 3 int8 file (x right, y anterior, z superior, in mm). */
export function parsePoints(buf: ArrayBuffer): Int8Array {
  const a = new Int8Array(buf)
  return a.subarray(0, a.length - (a.length % 3))
}

export function startBrainCloud(canvas: HTMLCanvasElement, pts: Int8Array, reduced: boolean): () => void {
  const ctx = canvas.getContext('2d')
  if (!ctx) return () => {}
  const n = pts.length / 3
  // per-dab look, fixed: tone, size, ellipse aspect and angle (cheap index hash)
  const tone = new Uint8Array(n)
  const shape = new Float32Array(n * 3)
  for (let i = 0; i < n; i++) {
    const h = Math.imul(i + 1, 2654435761) >>> 0
    tone[i] = h % TONES.length
    shape[i * 3] = 0.8 + ((h >>> 8) % 100) / 200 // size 0.8..1.3
    shape[i * 3 + 1] = 0.55 + ((h >>> 16) % 100) / 300 // aspect
    shape[i * 3 + 2] = (((h >>> 4) % 628) / 100) // angle
  }
  const order = Array.from({ length: n }, (_, i) => i)
  const depth = new Float32Array(n)
  const sx = new Float32Array(n)
  const sy = new Float32Array(n)

  let W = 0
  let H = 0
  let dpr = 1
  const draw = (angle: number) => {
    if (!W || !H) return
    const c = Math.cos(angle)
    const s = Math.sin(angle)
    const scale = (Math.min(W, H / 0.8) * 0.42) / 100
    for (let i = 0; i < n; i++) {
      const x = pts[i * 3]
      const y = pts[i * 3 + 1]
      const z = pts[i * 3 + 2]
      const d = x * s - y * c // toward the viewer is positive
      const f = CAMERA / (CAMERA - d)
      depth[i] = d
      sx[i] = W / 2 + (x * c + y * s) * f * scale
      sy[i] = H / 2 - z * f * scale
    }
    order.sort((a, b) => depth[a] - depth[b])
    ctx.clearRect(0, 0, W, H)
    const base = 2.9 * dpr * Math.max(0.8, Math.min(1.4, W / (520 * dpr)))
    for (const i of order) {
      const t = (depth[i] + 100) / 200 // 0 far .. 1 near
      ctx.globalAlpha = 0.28 + 0.72 * Math.min(1, Math.max(0, t))
      ctx.fillStyle = TONES[tone[i]]
      const r = base * shape[i * 3] * (0.7 + 0.5 * t)
      ctx.beginPath()
      ctx.ellipse(sx[i], sy[i], r, r * shape[i * 3 + 1], shape[i * 3 + 2], 0, Math.PI * 2)
      ctx.fill()
    }
    ctx.globalAlpha = 1
  }

  let raf = 0
  let angle = STATIC_ANGLE
  let last = 0
  const tick = (now: number) => {
    if (last) angle += ((now - last) / PERIOD_MS) * Math.PI * 2
    last = now
    draw(angle)
    raf = requestAnimationFrame(tick)
  }
  const start = () => {
    if (reduced || raf || document.hidden) return
    last = 0
    raf = requestAnimationFrame(tick)
  }
  const stop = () => {
    cancelAnimationFrame(raf)
    raf = 0
  }
  const onVis = () => (document.hidden ? stop() : start())

  const ro = new ResizeObserver(() => {
    dpr = Math.min(window.devicePixelRatio || 1, 2)
    W = canvas.width = Math.max(1, Math.round(canvas.clientWidth * dpr))
    H = canvas.height = Math.max(1, Math.round(canvas.clientHeight * dpr))
    draw(angle)
  })
  ro.observe(canvas)
  document.addEventListener('visibilitychange', onVis)
  start()
  return () => {
    stop()
    ro.disconnect()
    document.removeEventListener('visibilitychange', onVis)
  }
}
