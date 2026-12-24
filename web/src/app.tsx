import type { ComponentChildren, ComponentType } from 'preact'
import { useCallback, useEffect, useMemo, useState } from 'preact/hooks'
import { getActiveDate, parseDate } from './lib/date.ts'
import type { PromptResult } from './lib/dive.ts'
import { loadDives } from './lib/load.ts'
import { diveFor, type DiveEntry } from './lib/puzzle.ts'
import { decideRoute, type Route } from './lib/route.ts'
import { save, scoresByDate, type History, type HistoryEntry } from './lib/save.ts'
import { computeStreaks, type Streaks } from './lib/streak.ts'
import { Play } from './play/Play.tsx'
import { Splats } from './ui/Splats.tsx'

interface ResultsProps {
  dive: DiveEntry
  entry: HistoryEntry
  done: PromptResult[]
  dateLabel: string
  streaks: Streaks
  date: string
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
const loadResults = () => import('./reveal/Results.tsx').then((m) => m.Results)
const loadStats = () => import('./stats/Stats.tsx').then((m) => m.Stats)
const loadHow = () => import('./info/InfoPages.tsx').then((m) => m.HowToPlay)
const loadAbout = () => import('./info/InfoPages.tsx').then((m) => m.About)

const TITLES: Record<Route, string> = {
  landing: 'Paint the Brain: a daily neuroscience game',
  play: 'Paint the Brain: a daily neuroscience game',
  results: 'Your dive · Paint the Brain',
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

/** Decide the screen (lib/route.ts) and keep the address in step: results live at #/results. */
function decide(date: string): Route {
  const route = decideRoute(date, !!save.resultFor(date), save.landingSeen(), location.hash)
  if (route === 'results' && location.hash !== '#/results') window.history.replaceState(null, '', '#/results')
  else if (route !== 'results' && /^#\/(results|reveal)$/.test(location.hash)) window.history.replaceState(null, '', '#/')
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
  | { state: 'ready'; dive: DiveEntry }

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
  const ResultsScreen = useLazyComponent<ResultsProps>(loadResults, route === 'results' && !!result)
  const StatsScreen = useLazyComponent<StatsProps>(loadStats, route === 'stats')
  const HowScreen = useLazyComponent<object>(loadHow, route === 'how')
  const AboutScreen = useLazyComponent<{ onDataCleared: () => void }>(loadAbout, route === 'about')

  useEffect(() => {
    document.title = TITLES[route]
  }, [route])

  useEffect(() => {
    if (route === 'landing') save.markLandingSeen(date)
  }, [route, date])

  // Warm the results chunk during the dive, so the last "See your dive" feels instant.
  useEffect(() => {
    if (route !== 'play' || load.state !== 'ready') return
    const t = setTimeout(() => void loadResults().catch(() => {}), 2500)
    return () => clearTimeout(t)
  }, [route, load.state])

  useEffect(() => {
    let alive = true
    loadDives().then(
      (d) => {
        const dive = diveFor(d, date)
        if (alive) setLoad(dive ? { state: 'ready', dive } : { state: 'missing' })
      },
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

  const dive = load.state === 'ready' ? load.dive : null
  const onFinished = useCallback(() => {
    setHistoryRev((r) => r + 1)
    location.hash = '#/results'
  }, [])

  return (
    <>
      <Splats />
      <a class="skip" href="#main">
        Skip to content
      </a>
      <header class="top" data-route={route}>
        {route !== 'landing' && (
          <a class="wordmark" href="#/" aria-label="Paint the Brain, today’s dive" translate={false}>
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
            <LandingScreen number={dive?.number ?? null} dateLabel={formatDate(date)} />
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
        {route === 'results' &&
          result &&
          (load.state === 'error' || load.state === 'missing' ? (
            <Empty title="Couldn’t load the dive">
              Check your connection and reload the page.
              {load.state === 'error' && ` (${load.message})`}
            </Empty>
          ) : ResultsScreen && dive ? (
            <ResultsScreen
              dive={dive}
              entry={result}
              done={save.loadDive(date)?.done ?? []}
              dateLabel={formatDate(date)}
              streaks={streaks}
              date={date}
            />
          ) : (
            <p class="loading">Surfacing…</p>
          ))}
        {route === 'play' && (
          <>
            {load.state === 'loading' && <p class="loading">Loading today’s dive…</p>}
            {load.state === 'error' && (
              <Empty title="Couldn’t load the dive">
                Check your connection and reload the page. ({load.message})
              </Empty>
            )}
            {load.state === 'missing' && (
              <Empty title="No dive today">
                There’s no dive scheduled for {formatDate(date)}. Come back tomorrow for seven new terms.
              </Empty>
            )}
            {dive && <Play dive={dive} date={date} dateLabel={formatDate(date)} onFinished={onFinished} />}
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
