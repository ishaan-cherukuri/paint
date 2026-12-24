import { useEffect, useState } from 'preact/hooks'
import { formatDepth, LAYERS, layerAt, MAX_DEPTH_MM } from '../lib/dive.ts'

interface Props {
  /** depth to show, mm */
  mm: number
  /** when given, the needle starts here and sinks to `mm` (CSS transition, off for reduced motion) */
  from?: number
  /** show the current layer's fact under the ruler */
  fact?: boolean
}

/** A vertical ruler from the scalp to the deep core, with the player's depth so far. */
export function DepthGauge({ mm, from, fact = false }: Props) {
  const [shown, setShown] = useState(from ?? mm)
  useEffect(() => {
    const raf = requestAnimationFrame(() => requestAnimationFrame(() => setShown(mm)))
    return () => cancelAnimationFrame(raf)
  }, [mm])
  const layer = layerAt(mm)
  return (
    <div class="gauge" style={{ '--d': shown / MAX_DEPTH_MM }}>
      <p class="gauge-now">
        <span class="gauge-mm num">{formatDepth(mm)}</span> <span class="gauge-layer">{layer.name}</span>
      </p>
      <div class="gauge-track" aria-hidden="true">
        {LAYERS.map((l) => (
          <span key={l.name} class="gauge-mark" data-on={l === layer ? '' : undefined} style={{ '--at': l.from / MAX_DEPTH_MM }}>
            {l.name}
          </span>
        ))}
        <span class="gauge-fill" />
        <span class="gauge-needle" />
      </div>
      {fact && (
        <p class="gauge-fact">{layer.fact}</p>
      )}
    </div>
  )
}
