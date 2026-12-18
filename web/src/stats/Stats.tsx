import { useEffect, useRef } from 'preact/hooks'
import { parseDate } from '../lib/date.ts'
import { BANDS, bandRange } from '../lib/rating.ts'
import type { History } from '../lib/save.ts'
import { computeStats } from '../lib/stats.ts'
import { ArrowIcon } from '../ui/icons.tsx'
import './stats.css'

interface Props {
  history: History
  today: string
}

const shortDate = new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' })
function fmtDate(d: string): string {
  const p = parseDate(d)
  return p ? shortDate.format(new Date(Date.UTC(p[0], p[1] - 1, p[2]))) : d
}

export function Stats({ history, today }: Props) {
  const s = computeStats(history, today)
  const headingRef = useRef<HTMLHeadingElement>(null)
  useEffect(() => {
    headingRef.current?.focus({ preventScroll: true })
  }, [])
  const maxBand = Math.max(1, ...s.distribution)
  const playedToday = Boolean(history[today])
  const todayBand = playedToday ? s.recent.find((r) => r.date === today)?.band : undefined

  const tiles: [string, string | number, string?][] = [
    ['Current streak', s.current, s.current === 1 ? 'day' : 'days'],
    ['Best streak', s.best, s.best === 1 ? 'day' : 'days'],
    ['Played', s.played],
    ['Average score', s.average ?? '–'],
  ]

  return (
    <article class="st" aria-labelledby="stats-h">
      <header class="st-head">
        <p class="kicker">Saved on this device</p>
        <h1 id="stats-h" ref={headingRef} class="st-title" tabIndex={-1}>
          Your stats
        </h1>
      </header>

      <dl class="st-tiles">
        {tiles.map(([label, value, unit]) => (
          <div key={label} class="st-tile" data-stat={label.toLowerCase().replace(/\s+/g, '-')}>
            <dt>{label}</dt>
            <dd>
              <span class="num">{value}</span>
              {unit && <small> {unit}</small>}
            </dd>
          </div>
        ))}
      </dl>

      {s.played === 0 ? (
        <section class="st-empty">
          <h2>No games yet</h2>
          <p>Paint today’s brain to start your streak. Your history appears here after you submit.</p>
          <a class="primary as-link" href="#/">
            Play today
            <ArrowIcon />
          </a>
        </section>
      ) : (
        <div class="st-grid">
          <section class="st-card" aria-labelledby="dist-h">
            <h2 id="dist-h" class="st-h">
              Score distribution
            </h2>
            <ol class="dist">
              {[...BANDS].reverse().map((b) => {
                const n = s.distribution[b.index]
                return (
                  <li key={b.index} data-band={b.index} data-today={todayBand === b.index ? '' : undefined}>
                    <span class="dist-range num">{bandRange(b)}</span>
                    <span class="dist-name">
                      {b.name}
                      {todayBand === b.index && <span class="dist-today">Today</span>}
                    </span>
                    <span class="dist-bar" aria-hidden="true">
                      <span style={{ '--v': n / maxBand }} />
                    </span>
                    <span class="dist-n num">
                      {n}
                      <span class="sr-only">{n === 1 ? ' game' : ' games'}</span>
                    </span>
                  </li>
                )
              })}
            </ol>
          </section>

          <section class="st-card" aria-labelledby="recent-h">
            <h2 id="recent-h" class="st-h">
              Recent games
            </h2>
            <ol class="recent">
              {s.recent.map((r) => (
                <li key={r.date}>
                  <span class="recent-date num">{fmtDate(r.date)}</span>
                  <span class="recent-term">
                    <span class="recent-no num">#{r.number}</span> {r.term}
                  </span>
                  <span class="recent-band">{BANDS[r.band].name}</span>
                  <span class="recent-score num">{r.score}</span>
                </li>
              ))}
            </ol>
          </section>
        </div>
      )}

      <a class="text-link" href={playedToday ? '#/reveal' : '#/'}>
        {playedToday ? 'Back to today’s result' : 'Back to today'}
      </a>
    </article>
  )
}
