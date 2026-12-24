import { PROMPTS_PER_DIVE } from '../lib/dive.ts'
import { bandFor } from '../lib/rating.ts'

/** Seven progress pips: finished prompts coloured by band, the current one outlined. */
export function Pips({ points, current }: { points: readonly number[]; current?: number }) {
  const label = `${points.length} of ${PROMPTS_PER_DIVE} prompts done${points.length ? `: ${points.join(', ')} points` : ''}`
  return (
    <ol class="pips" aria-label={label}>
      {Array.from({ length: PROMPTS_PER_DIVE }, (_, i) => (
        <li
          key={i}
          class="pip"
          data-band={i < points.length ? bandFor(points[i]).index : undefined}
          data-current={i === current ? '' : undefined}
          title={i < points.length ? `${i + 1}: ${points[i]} · ${bandFor(points[i]).name}` : undefined}
          aria-hidden="true"
        />
      ))}
    </ol>
  )
}
