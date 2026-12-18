import type { ComponentChildren, ComponentType } from 'preact'
import { useEffect, useMemo, useState } from 'preact/hooks'
import { getActiveDate, parseDate, puzzleEntryFor } from './lib/date.ts'
import { decodePuzzle, type DecodedPuzzle, type IndexJSON, type PuzzleJSON } from './lib/puzzle.ts'
import { decideRoute, type Route } from './lib/route.ts'
import { save, scoresByDate, type History, type HistoryEntry } from './lib/save.ts'
import { computeStreaks, type Streaks } from './lib/streak.ts'
import { Play } from './play/Play.tsx'
import { Splats } from './ui/Splats.tsx'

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
interface LandingProps {
  number: number | null
  dateLabel: string
}
const loadLanding = () => import('./landing/Landing.tsx').then((m) => m.Landing)
const loadReveal = () => import('./reveal/Reveal.tsx').then((m) => m.Reveal)
const loadStats = () => import('./stats/Stats.tsx').then((m) => m.Stats)
const loadHow = () => import('./info/InfoPages.tsx').then((m) => m.HowToPlay)
const loadAbout = () => import('./info/InfoPages.tsx').then((m) => m.About)

const TITLES: Record<Route, string> = {
  landing: 'Paint the Brain: a daily neuroscience game',
  play: 'Paint the Brain: a daily neuroscience game',
  reveal: 'Your result · Paint the Brain',
  stats: 'Your stats · Paint the Brain',
  how: 'How to play · Paint the Brain',
  about: 'About, data and privacy · Paint the Brain',
}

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

/** The screen to show, decided at load and on every hash change (lib/route.ts). */
/** Decide the screen and keep the address in step: results live at #/reveal. */
function decide(date: string): Route {
  const route = decideRoute(date, save.loadHistory(), save.landingSeen(), location.hash)
  if (route === 'reveal' && location.hash !== '#/reveal') window.history.replaceState(null, '', '#/reveal')
  else if (route !== 'reveal' && location.hash === '#/reveal') window.history.replaceState(null, '', '#/')
  return route
}
function useRoute(date: string): Route {
  const [route, setRoute] = useState(() => decide(date))
  useEffect(() => {
    const on = () => {
      setRoute(decide(date))
      window.scrollTo(0, 0)
    }
    window.addEventListener('hashchange', on)
    return () => window.removeEventListener('hashchange', on)
  }, [date])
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
  const date = useMemo(() => getActiveDate(new Date(), location.search, import.meta.env.DEV), [])
  const route = useRoute(date)
  const [load, setLoad] = useState<Load>({ state: 'loading' })
  const [historyRev, setHistoryRev] = useState(0)
  const history = useMemo(() => save.loadHistory(), [historyRev])
  const result = history[date] ?? null
  const streaks = computeStreaks(scoresByDate(history), date)
  const [Dev, setDev] = useState<ComponentType<{ date: string }> | null>(null)
  const LandingScreen = useLazyComponent<LandingProps>(loadLanding, route === 'landing')
  const RevealScreen = useLazyComponent<RevealProps>(loadReveal, route === 'reveal' && !!result)
  const StatsScreen = useLazyComponent<StatsProps>(loadStats, route === 'stats')
  const HowScreen = useLazyComponent<object>(loadHow, route === 'how')
  const AboutScreen = useLazyComponent<{ onDataCleared: () => void }>(loadAbout, route === 'about')

  useEffect(() => {
    document.title = TITLES[route]
  }, [route])

  useEffect(() => {
    if (route === 'landing') save.markLandingSeen(date)
  }, [route, date])

  // Warm the reveal chunk while the player paints, so submitting feels instant.
  useEffect(() => {
    if ((route !== 'play' && route !== 'landing') || load.state !== 'ready') return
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
      <Splats />
      <a class="skip" href="#main">
        Skip to content
      </a>
      <header class="top" data-route={route}>
        {route !== 'landing' && (
          <a class="wordmark" href="#/" aria-label="Paint the Brain, today’s puzzle" translate={false}>
            Paint the Brain
          </a>
        )}
        <nav class="nav" aria-label="Main">
          <a href="#/how" aria-current={route === 'how' ? 'page' : undefined}>
            How to play
          </a>
          <a
            href="#/stats"
            aria-current={route === 'stats' ? 'page' : undefined}
            aria-label={`Stats. Current streak ${streaks.current} ${streaks.current === 1 ? 'day' : 'days'}`}
          >
            Stats
          </a>
          <a href="#/about" aria-current={route === 'about' ? 'page' : undefined}>
            About
          </a>
        </nav>
      </header>

      <main id="main" class={`main route-${route}`}>
        {route === 'landing' &&
          (LandingScreen ? (
            <LandingScreen number={meta?.number ?? null} dateLabel={formatDate(date)} />
          ) : (
            <p class="loading">Loading…</p>
          ))}
        {route === 'how' && (HowScreen ? <HowScreen /> : <p class="loading">Loading…</p>)}
        {route === 'about' &&
          (AboutScreen ? (
            <AboutScreen onDataCleared={() => setHistoryRev((r) => r + 1)} />
          ) : (
            <p class="loading">Loading…</p>
          ))}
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
            {load.state === 'ready' && (
              <Play
                puzzle={load.puzzle}
                date={date}
                dateLabel={formatDate(date)}
                onSubmitted={() => {
                  setHistoryRev((r) => r + 1)
                  location.hash = '#/reveal'
                }}
              />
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
      <h1>{title}</h1>
      <p>{children}</p>
    </section>
  )
}
