import type { ComponentChildren, ComponentType } from 'preact'
import { useEffect, useMemo, useState } from 'preact/hooks'
import { getActiveDate, parseDate, puzzleEntryFor } from './lib/date.ts'
import { formatCountdown } from './lib/format.ts'
import { decodePuzzle, type DecodedPuzzle, type IndexJSON, type PuzzleJSON } from './lib/puzzle.ts'
import { save, scoresByDate, type History, type HistoryEntry } from './lib/save.ts'
import { computeStreaks, type Streaks } from './lib/streak.ts'
import { Play } from './play/Play.tsx'
import { ArrowIcon, StreakIcon } from './ui/icons.tsx'
import { useCountdown } from './ui/useCountdown.ts'

type Route = 'play' | 'reveal' | 'stats' | 'how' | 'about'

function routeFromHash(hash: string): Route {
  const h = hash.replace(/^#\/?/, '')
  if (h === 'reveal' || h === 'stats' || h === 'how' || h === 'about') return h
  return 'play'
}

interface RevealProps {
  puzzle: DecodedPuzzle
  entry: HistoryEntry
  dateLabel: string
  streaks: Streaks
}
interface StatsProps {
  history: History
  today: string
}
const loadReveal = () => import('./reveal/Reveal.tsx').then((m) => m.Reveal)
const loadStats = () => import('./stats/Stats.tsx').then((m) => m.Stats)

/** A route component in its own chunk, fetched the first time `wanted` is true. */
function useLazyComponent<P>(
  load: () => Promise<ComponentType<P>>,
  wanted: boolean,
): ComponentType<P> | null {
  const [C, setC] = useState<ComponentType<P> | null>(null)
  useEffect(() => {
    if (!wanted || C) return
    let alive = true
    load().then(
      (c) => alive && setC(() => c),
      () => {}, // offline: the loading line stays; a reload retries
    )
    return () => {
      alive = false
    }
  }, [wanted, C, load])
  return C
}

function useRoute(): Route {
  const [route, setRoute] = useState(() => routeFromHash(location.hash))
  useEffect(() => {
    const on = () => {
      setRoute(routeFromHash(location.hash))
      window.scrollTo(0, 0)
    }
    window.addEventListener('hashchange', on)
    return () => window.removeEventListener('hashchange', on)
  }, [])
  return route
}

type Load =
  | { state: 'loading' }
  | { state: 'missing' }
  | { state: 'error'; message: string }
  | { state: 'ready'; puzzle: DecodedPuzzle }

const BASE = import.meta.env.BASE_URL

async function loadPuzzle(date: string): Promise<Load> {
  const idxRes = await fetch(`${BASE}puzzles/index.json`)
  if (!idxRes.ok) throw new Error(`index.json: HTTP ${idxRes.status}`)
  const index = (await idxRes.json()) as IndexJSON
  if (!puzzleEntryFor(index, date)) return { state: 'missing' }
  const res = await fetch(`${BASE}puzzles/${date}.json`)
  if (!res.ok) throw new Error(`${date}.json: HTTP ${res.status}`)
  return { state: 'ready', puzzle: decodePuzzle((await res.json()) as PuzzleJSON) }
}

const longDate = new Intl.DateTimeFormat('en-US', {
  weekday: 'long',
  month: 'long',
  day: 'numeric',
  timeZone: 'UTC',
})
function formatDate(date: string): string {
  const p = parseDate(date)
  return p ? longDate.format(new Date(Date.UTC(p[0], p[1] - 1, p[2]))) : date
}

export function App() {
  const route = useRoute()
  const date = useMemo(() => getActiveDate(new Date(), location.search, import.meta.env.DEV), [])
  const [load, setLoad] = useState<Load>({ state: 'loading' })
  const [historyRev, setHistoryRev] = useState(0)
  const history = useMemo(() => save.loadHistory(), [historyRev])
  const result = history[date] ?? null
  const streaks = computeStreaks(scoresByDate(history), date)
  const [Dev, setDev] = useState<ComponentType<{ date: string }> | null>(null)
  const RevealScreen = useLazyComponent<RevealProps>(loadReveal, route === 'reveal' && !!result)
  const StatsScreen = useLazyComponent<StatsProps>(loadStats, route === 'stats')

  // The reveal exists only after submitting today's painting.
  useEffect(() => {
    if (route === 'reveal' && !result) location.replace('#/')
  }, [route, result])

  // Warm the reveal chunk while the player paints, so submitting feels instant.
  useEffect(() => {
    if (route !== 'play' || load.state !== 'ready') return
    const t = setTimeout(() => void loadReveal().catch(() => {}), 2500)
    return () => clearTimeout(t)
  }, [route, load.state])

  useEffect(() => {
    let alive = true
    loadPuzzle(date).then(
      (l) => alive && setLoad(l),
      (e: unknown) => alive && setLoad({ state: 'error', message: String(e) }),
    )
    return () => {
      alive = false
    }
  }, [date])

  useEffect(() => {
    if (import.meta.env.DEV) {
      import('./dev/DevPanel.tsx').then((m) => setDev(() => m.DevPanel))
    }
  }, [])

  const meta = load.state === 'ready' ? load.puzzle.meta : null

  return (
    <>
      <a class="skip" href="#main">
        Skip to content
      </a>
      <header class="top">
        <a class="wordmark" href="#/" aria-label="Paint the Brain, today’s puzzle" translate={false}>
          <span class="wm-mark" aria-hidden="true" />
          <span class="wm-text">
            Paint <em>the</em> Brain
          </span>
        </a>
        <nav class="nav" aria-label="Main">
          <a href="#/how" aria-label="How to Play" aria-current={route === 'how' ? 'page' : undefined}>
            <span class="long">How to Play</span>
            <span class="short">Rules</span>
          </a>
          <a href="#/about" aria-current={route === 'about' ? 'page' : undefined}>
            About
          </a>
        </nav>
        <a
          class="badge"
          href="#/stats"
          aria-current={route === 'stats' ? 'page' : undefined}
          aria-label={`Stats. Current streak ${streaks.current} ${streaks.current === 1 ? 'day' : 'days'}, best ${streaks.best}, ${Object.keys(history).length} played`}
          title={`Stats · best streak ${streaks.best} · ${Object.keys(history).length} played`}
        >
          <StreakIcon />
          <span class="badge-num">{streaks.current}</span>
          <span class="badge-lbl">streak</span>
        </a>
      </header>

      <main id="main" class={`main route-${route}`}>
        {route === 'how' && <HowToPlay />}
        {route === 'about' && <About />}
        {route === 'stats' &&
          (StatsScreen ? <StatsScreen history={history} today={date} /> : <p class="loading">Loading stats…</p>)}
        {route === 'reveal' &&
          result &&
          (load.state === 'error' || load.state === 'missing' ? (
            <Empty title="Couldn’t load the puzzle">
              Check your connection and reload the page.
              {load.state === 'error' && ` (${load.message})`}
            </Empty>
          ) : RevealScreen && load.state === 'ready' ? (
            <RevealScreen puzzle={load.puzzle} entry={result} dateLabel={formatDate(date)} streaks={streaks} />
          ) : (
            <p class="loading">Developing the map…</p>
          ))}
        {route === 'play' && (
          <>
            {load.state === 'loading' && <p class="loading">Loading today’s brain…</p>}
            {load.state === 'error' && (
              <Empty title="Couldn’t load the puzzle">
                Check your connection and reload the page. ({load.message})
              </Empty>
            )}
            {load.state === 'missing' && (
              <Empty title="No brain to paint today">
                There’s no puzzle scheduled for {formatDate(date)}. Come back tomorrow for a new term.
              </Empty>
            )}
            {meta && load.state === 'ready' && (
              <>
                <section class="prompt" aria-labelledby="term">
                  <p class="kicker">
                    <span>No.&nbsp;{meta.number}</span>
                    <span aria-hidden="true">·</span>
                    <span>{formatDate(date)}</span>
                  </p>
                  <h1 id="term" class="term" tabIndex={-1}>
                    {meta.prompt.term}
                  </h1>
                  <div class="prompt-side">
                    <p class="definition">{meta.prompt.definition}</p>
                    <p class="hint">Paint where you think published studies report activation.</p>
                  </div>
                </section>
                {result ? (
                  <AlreadyPlayed entry={result} />
                ) : (
                  <Play
                    puzzle={load.puzzle}
                    date={date}
                    onSubmitted={() => {
                      setHistoryRev((r) => r + 1)
                      location.hash = '#/reveal'
                    }}
                  />
                )}
              </>
            )}
          </>
        )}
      </main>
      {Dev && <Dev date={date} />}
    </>
  )
}

function Empty({ title, children }: { title: string; children: ComponentChildren }) {
  return (
    <section class="empty">
      <div class="empty-glyph" aria-hidden="true" />
      <h1>{title}</h1>
      <p>{children}</p>
    </section>
  )
}

function AlreadyPlayed({ entry }: { entry: HistoryEntry }) {
  const countdown = formatCountdown(useCountdown())
  return (
    <section class="played" aria-labelledby="played-h">
      <p class="kicker">Already painted</p>
      <h2 id="played-h">
        You scored <span class="num">{entry.score}</span>
      </h2>
      <p>One painting per day. Your result is saved on this device.</p>
      <a class="submit as-link" href="#/reveal">
        View Result
        <ArrowIcon />
      </a>
      <p class="next">
        Next brain in <span class="num">{countdown}</span>
      </p>
    </section>
  )
}

function HowToPlay() {
  return (
    <article class="page">
      <h1>How to Play</h1>
      <ol>
        <li>Read today’s term, a word that shows up in neuroscience papers.</li>
        <li>
          Paint where you think published brain-imaging studies report activity for it, on three
          views of the same brain: from the side, the front and the top.
        </li>
        <li>Submit once. Your score (0–100) is how well your painting overlaps the published map.</li>
      </ol>
      <p>
        Keyboard: focus a view with Tab, move the cursor with the arrow keys, hold Space to paint,
        E toggles the eraser, [ and ] change brush size, Ctrl/⌘&nbsp;Z undoes.
      </p>
      <a class="text-link" href="#/">
        Back to Today
      </a>
    </article>
  )
}

function About() {
  return (
    <article class="page">
      <h1>About</h1>
      <p>
        Paint the Brain is a free daily game built on open meta-analytic brain maps (Neurosynth and
        NeuroQuery). It runs entirely in your browser: no accounts, no tracking, and your results
        stay on this device.
      </p>
      <p>Full credits and data sources are coming soon.</p>
      <a class="text-link" href="#/">
        Back to Today
      </a>
    </article>
  )
}
