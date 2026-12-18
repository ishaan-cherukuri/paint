// Development-only tools (loaded with a dynamic import behind import.meta.env.DEV, so it is
// not part of the production bundle).
import { save } from '../lib/save.ts'

function goToDate(date: string) {
  const url = new URL(location.href)
  if (date) url.searchParams.set('date', date)
  else url.searchParams.delete('date')
  url.hash = '#/'
  location.assign(url.toString())
}

export function DevPanel({ date }: { date: string }) {
  return (
    <details class="dev">
      <summary>Dev</summary>
      <form
        class="dev-body"
        onSubmit={(e) => {
          e.preventDefault()
          const input = e.currentTarget.elements.namedItem('date') as HTMLInputElement
          goToDate(input.value)
        }}
      >
        <label>
          Puzzle date
          <input type="date" name="date" defaultValue={date} autocomplete="off" />
        </label>
        <div class="dev-row">
          <button type="submit">Load date</button>
          <button type="button" onClick={() => goToDate('')}>
            Today
          </button>
        </div>
        <div class="dev-row">
          <button
            type="button"
            onClick={() => {
              save.resetDate(date)
              location.hash = '#/'
              location.reload()
            }}
          >
            Reset this date
          </button>
          <button
            type="button"
            onClick={() => {
              save.resetAll()
              location.hash = '#/'
              location.reload()
            }}
          >
            Reset all local data
          </button>
        </div>
      </form>
    </details>
  )
}
