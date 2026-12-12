import { useEffect, useState } from 'preact/hooks'
import { msUntilNextPuzzle } from '../lib/date.ts'

/** Milliseconds until the next puzzle, re-read every second; the timer stops on unmount. */
export function useCountdown(): number {
  const [ms, setMs] = useState(() => msUntilNextPuzzle(new Date()))
  useEffect(() => {
    const t = setInterval(() => setMs(msUntilNextPuzzle(new Date())), 1000)
    return () => clearInterval(t)
  }, [])
  return ms
}
