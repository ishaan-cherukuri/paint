import { useEffect, useRef, useState } from 'preact/hooks'
import { PROMPT_MS, remainingMs } from '../lib/dive.ts'

const R = 20
const C = 2 * Math.PI * R

/** 30 s ring counting down to a stored deadline; calls onExpire once when it reaches zero. */
export function RingTimer({ deadline, onExpire }: { deadline: number; onExpire: () => void }) {
  const [left, setLeft] = useState(() => remainingMs(deadline, Date.now()))
  const expire = useRef(onExpire)
  expire.current = onExpire
  useEffect(() => {
    let fired = false
    const tick = () => {
      const ms = remainingMs(deadline, Date.now())
      setLeft(ms)
      if (ms === 0 && !fired) {
        fired = true
        expire.current()
      }
    }
    tick()
    const t = setInterval(tick, 200)
    return () => clearInterval(t)
  }, [deadline])
  const secs = Math.ceil(left / 1000)
  return (
    <div class="timer" data-low={secs <= 5 ? '' : undefined} role="timer" aria-label={`${secs} seconds left`}>
      <svg viewBox="0 0 48 48" aria-hidden="true">
        <circle class="timer-track" cx="24" cy="24" r={R} />
        <circle class="timer-ring" cx="24" cy="24" r={R} style={{ strokeDasharray: C, strokeDashoffset: C * (1 - left / PROMPT_MS) }} />
      </svg>
      <span class="timer-num num" aria-hidden="true">
        {secs}
      </span>
    </div>
  )
}
