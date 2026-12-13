// Development-only "play again" button. Callers render it behind import.meta.env.DEV,
// which Vite replaces with `false` in production builds, so it is dropped from the bundle.
import { save } from '../lib/save.ts'

export function DevReplay({ date }: { date: string }) {
  return (
    <button
      type="button"
      class="dev-replay"
      onClick={() => {
        save.resetDate(date)
        location.hash = '#/'
        location.reload()
      }}
    >
      ↺ Play again (dev only)
    </button>
  )
}
