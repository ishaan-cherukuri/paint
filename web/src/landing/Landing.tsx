// The first screen of the day: title, the turning paint-dab brain, one Play button.
import { useEffect, useRef } from 'preact/hooks'
import { parsePoints, startBrainCloud } from './brainCloud.ts'

interface Props {
  number: number | null
  dateLabel: string
}

const reducedMotion = () => typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches

export function Landing({ number, dateLabel }: Props) {
  const canvasRef = useRef<HTMLCanvasElement>(null)

  useEffect(() => {
    let stop = () => {}
    let alive = true
    fetch(`${import.meta.env.BASE_URL}brain-points.bin`)
      .then((r) => (r.ok ? r.arrayBuffer() : Promise.reject(new Error(`HTTP ${r.status}`))))
      .then((buf) => {
        if (alive && canvasRef.current) stop = startBrainCloud(canvasRef.current, parsePoints(buf), reducedMotion())
      })
      .catch(() => {}) // decorative: the page works without it
    return () => {
      alive = false
      stop()
    }
  }, [])

  return (
    <section class="landing" aria-labelledby="landing-h">
      <h1 id="landing-h" class="title" translate={false}>
        Paint the Brain
      </h1>
      <canvas
        ref={canvasRef}
        class="brain-cloud"
        role="img"
        aria-label="A brain built from small dabs of black, blue and red paint, slowly turning"
      />
      <button type="button" class="primary play-btn" onClick={() => (location.hash = '#/play')}>
        Play
      </button>
      <p class="landing-date">
        {number !== null && <>No.&nbsp;{number} · </>}
        {dateLabel}
      </p>
      <p class="landing-rules">3 views · paint where studies report activity · one try a day</p>
    </section>
  )
}
