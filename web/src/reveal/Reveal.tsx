import { useEffect, useMemo, useRef, useState } from 'preact/hooks'
import { DevReplay } from '../dev/DevReplay.tsx'
import { countdownWords, formatCountdown, formatMni, pct } from '../lib/format.ts'
import { PaintDoc } from '../lib/paint.ts'
import { VIEWS, viewField, type DecodedPuzzle, type Dims, type Masks, type View } from '../lib/puzzle.ts'
import { BANDS, bandFor, NEAR_PERFECT_SCORE, RANDOM_SCORE } from '../lib/rating.ts'
import { analyzeView, describeView, missedCells, missedSentence, peakPhrase } from '../lib/reveal.ts'
import { decodePainting, type HistoryEntry } from '../lib/save.ts'
import { largestMissedRegion } from '../lib/scoring.ts'
import { buildShareText } from '../lib/share.ts'
import type { Streaks } from '../lib/streak.ts'
import { VIEW_META } from '../lib/views.ts'
import { ArrowIcon, StreakIcon } from '../ui/icons.tsx'
import { useCountdown } from '../ui/useCountdown.ts'
import { RevealView } from './RevealView.tsx'
import './reveal.css'

interface Props {
  puzzle: DecodedPuzzle
  entry: HistoryEntry
  dateLabel: string
  streaks: Streaks
}

type Layer = 'both' | 'paint' | 'truth'
const LAYERS: { id: Layer; label: string }[] = [
  { id: 'both', label: 'Both' },
  { id: 'paint', label: 'Your paint' },
  { id: 'truth', label: 'True map' },
]

// timeline (ms)
const T0 = 350 // first view starts blooming
const STAGGER = 240
const WIPE = 1200
const viewDelay = (i: number) => T0 + i * STAGGER
const TOTAL_AT = viewDelay(2) + WIPE * 0.55
const TOTAL_DUR = 900

const easeOut = (t: number) => 1 - (1 - t) ** 3

function prefersReducedMotion(): boolean {
  return typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches
}

/** Counts from 0 to `target` after `delay` ms; returns `target` at once when not animating. */
function useCountUp(target: number, delay: number, dur: number, animate: boolean): number {
  const [v, setV] = useState(animate ? 0 : target)
  useEffect(() => {
    if (!animate) {
      setV(target)
      return
    }
    let raf = 0
    const t0 = performance.now() + delay
    const tick = (now: number) => {
      const p = Math.min(1, Math.max(0, (now - t0) / dur))
      setV(Math.round(target * easeOut(p)))
      if (p < 1) raf = requestAnimationFrame(tick)
    }
    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
  }, [target, delay, dur, animate])
  return v
}

function dimsOf(p: DecodedPuzzle): Record<View, Dims> {
  const d = {} as Record<View, Dims>
  for (const v of VIEWS) d[v] = { w: p.views[v].w, h: p.views[v].h }
  return d
}

export function Reveal({ puzzle, entry, dateLabel, streaks }: Props) {
  const meta = puzzle.meta
  const dims = useMemo(() => dimsOf(puzzle), [puzzle])
  const brain = useMemo(() => viewField(puzzle, 'brain'), [puzzle])
  const answer = useMemo(() => viewField(puzzle, 'answer'), [puzzle])
  const painted = useMemo<Masks | null>(
    () => (entry.painting ? decodePainting(entry.painting, dims) : null),
    [entry, dims],
  )

  const analyses = useMemo(
    () =>
      VIEWS.map((v) =>
        analyzeView(v, painted?.[v] ?? null, answer[v], brain[v], puzzle.views[v].overlay, puzzle.views[v].labels, meta.regions),
      ),
    [painted, answer, brain, puzzle, meta.regions],
  )
  const missed = useMemo(
    () =>
      painted ? largestMissedRegion(painted, answer, viewField(puzzle, 'labels'), meta.regions, dims) : null,
    [painted, answer, puzzle, meta.regions, dims],
  )
  const missedByView = useMemo(() => {
    const out: Partial<Record<View, number[]>> = {}
    if (painted && missed) out[missed.view] = missedCells(painted[missed.view], answer[missed.view], dims[missed.view], missed)
    return out
  }, [painted, missed, answer, dims])

  const docs = useMemo(() => {
    const empty = new PaintDoc(brain, dims, null)
    const overlap = {} as Masks
    for (const v of VIEWS) {
      const p = painted?.[v]
      overlap[v] = answer[v].map((a, i) => (a && p?.[i] ? 1 : 0))
    }
    return { bg: empty, paint: painted ? new PaintDoc(brain, dims, painted) : empty, overlap: new PaintDoc(brain, dims, overlap) }
  }, [brain, dims, painted, answer])

  // ---- motion: off for reduced motion; any key / pointer press skips to the end ----
  const [reduced] = useState(prefersReducedMotion)
  const [skipped, setSkipped] = useState(false)
  const animate = !reduced && !skipped
  useEffect(() => {
    if (!animate) return
    const skip = () => setSkipped(true)
    const done = setTimeout(skip, TOTAL_AT + TOTAL_DUR + 400)
    window.addEventListener('pointerdown', skip)
    window.addEventListener('keydown', skip)
    return () => {
      clearTimeout(done)
      window.removeEventListener('pointerdown', skip)
      window.removeEventListener('keydown', skip)
    }
  }, [animate])

  const finalPcts = VIEWS.map((v) => pct(entry.views[v]))
  const shown0 = useCountUp(finalPcts[0], viewDelay(0) + 450, 800, animate)
  const shown1 = useCountUp(finalPcts[1], viewDelay(1) + 450, 800, animate)
  const shown2 = useCountUp(finalPcts[2], viewDelay(2) + 450, 800, animate)
  const shown = [shown0, shown1, shown2]
  const total = useCountUp(entry.score, TOTAL_AT, TOTAL_DUR, animate)

  const band = bandFor(entry.score)
  const [layer, setLayer] = useState<Layer>('both')

  // focus the score heading on arrival (route change or reload)
  const headingRef = useRef<HTMLHeadingElement>(null)
  useEffect(() => {
    headingRef.current?.focus({ preventScroll: true })
  }, [])

  const descriptions = analyses.map((a) => describeView(a, missed))
  const peak = meta.peak
  const nStudies = meta.source.n_studies
  const datasetName = meta.source.dataset === 'neurosynth' ? 'Neurosynth' : 'NeuroQuery'

  return (
    <article
      class="rv-page"
      data-layer={layer}
      data-anim={animate ? 'on' : 'off'}
      aria-labelledby="reveal-h"
      style={{ '--total-at': `${TOTAL_AT}ms`, '--band': band.index }}
    >
      <header class="rv-hero">
        <div class="rv-id">
          <p class="kicker">
            <span>No.&nbsp;{meta.number}</span>
            <span aria-hidden="true">·</span>
            <span>{dateLabel}</span>
            <span aria-hidden="true">·</span>
            <span class="rv-kick-warm">The reveal</span>
          </p>
          <p class="term rv-term" translate={false}>
            {meta.prompt.term}
          </p>
          <p class="rv-def">{meta.prompt.definition}</p>
        </div>

        <div class="rv-score">
          <h1 id="reveal-h" ref={headingRef} class="score-big" tabIndex={-1} data-score={entry.score}>
            <span class="sr-only">
              “{meta.prompt.term}”: you scored {entry.score} out of 100. Rating: {band.name}.
            </span>
            <span class="score-num num" aria-hidden="true">
              {total}
            </span>
            <span class="score-of" aria-hidden="true">
              /100
            </span>
          </h1>
          <div class="rv-band">
            <p class="band-name" data-band={band.index}>
              {band.name}
            </p>
            <p class="band-blurb">{band.blurb}</p>
          </div>
          <div class="meter" aria-hidden="true" style={{ '--v': total }}>
            <div class="meter-track">
              {BANDS.map((b) => (
                <span key={b.index} class="meter-seg" data-on={b.index === band.index ? '' : undefined}>
                  <em>{b.name}</em>
                </span>
              ))}
              <i class="meter-anchor" style={{ '--a': RANDOM_SCORE }} />
              <i class="meter-anchor" style={{ '--a': NEAR_PERFECT_SCORE }} />
              <span class="meter-needle" />
            </div>
            <div class="meter-nums num">
              {[0, 20, 40, 60, 80, 100].map((n) => (
                <span key={n} style={{ '--n': n }}>
                  {n}
                </span>
              ))}
            </div>
          </div>
          <p class="meter-note">
            <i class="meter-dot" aria-hidden="true" /> Random painting scores about {RANDOM_SCORE}; a
            near-perfect answer about {NEAR_PERFECT_SCORE}+.
          </p>
        </div>
      </header>

      <section class="rv-views-sec" aria-labelledby="views-h">
        <h2 id="views-h" class="sr-only">
          Your painting compared with the published map
        </h2>
        <div class="views rv-views">
          {VIEWS.map((v, i) => (
            <RevealView
              key={v}
              view={v}
              data={puzzle.views[v]}
              analysis={analyses[i]}
              bgDoc={docs.bg}
              paintDoc={docs.paint}
              overlapDoc={docs.overlap}
              missed={missedByView[v] ?? null}
              delay={viewDelay(i)}
              shownPct={shown[i]}
              finalPct={finalPcts[i]}
              description={descriptions[i]}
            />
          ))}
        </div>

        <div class="dock rv-dock">
          <div class="rv-show">
            <span class="size-label" id="show-lbl">
              Show
            </span>
            <div class="seg" role="group" aria-labelledby="show-lbl">
              {LAYERS.map((l) => (
                <button
                  key={l.id}
                  type="button"
                  class="tool"
                  aria-pressed={layer === l.id}
                  onClick={() => setLayer(l.id)}
                >
                  {l.label}
                </button>
              ))}
            </div>
          </div>
          <ul class="legend" aria-label="Legend">
            <li data-for="paint">
              <i class="sw sw-you" aria-hidden="true" />
              Your paint
            </li>
            <li data-for="truth">
              <i class="sw sw-heat" aria-hidden="true" />
              True map <span class="legend-sub">(weak → strong)</span>
            </li>
            <li data-for="truth">
              <i class="sw sw-line" aria-hidden="true" />
              Scored area
            </li>
            <li data-for="both">
              <i class="sw sw-hit" aria-hidden="true" />
              Overlap (hit)
            </li>
            {missed && (
              <li data-for="miss">
                <i class="sw sw-miss" aria-hidden="true" />
                Biggest miss
              </li>
            )}
          </ul>
        </div>
        {!painted && (
          <p class="rv-warn">Your painting for this day wasn’t saved on this device, so only the published map is shown.</p>
        )}
      </section>

      <section class="findings" aria-label="Findings">
        <div class="find find-miss">
          <h2 class="find-h">What you missed</h2>
          <p class="find-miss-text" data-missed={missed ? missed.view : 'none'}>
            {painted ? missedSentence(missed) : 'No saved painting to compare.'}
          </p>
          {missed && (
            <p class="find-sub">
              Outlined on the {VIEW_META[missed.view].sub} ({missed.view}): true-map cells you didn’t paint.
            </p>
          )}
        </div>
        <div class="find">
          <h2 class="find-h">Peak activation</h2>
          <dl class="peak">
            <div>
              <dt>Peak z</dt>
              <dd class="num">{peak.z.toFixed(2)}</dd>
            </div>
            <div>
              <dt>MNI (x, y, z)</dt>
              <dd class="num">
                {formatMni(peak.mni)}
                <small> mm</small>
              </dd>
            </div>
            <div class="peak-region">
              <dt>Region</dt>
              <dd>{peakPhrase(peak)}</dd>
            </div>
          </dl>
        </div>
      </section>

      <div class="rv-lower">
        <section class="note" aria-labelledby="note-h">
          <h2 id="note-h" class="find-h">About this map</h2>
          <p class="note-lede">{meta.explainer.text}</p>
          <aside class="caveat" aria-label="How to read this map">
            <span class="caveat-mark" aria-hidden="true">
              !
            </span>
            <p>
              <strong>Association, not function.</strong> {meta.explainer.caveat}
            </p>
          </aside>
          <dl class="source">
            <div>
              <dt>Data</dt>
              <dd>
                {datasetName}
                {nStudies !== null ? (
                  <>
                    {' · '}
                    <span class="num">{new Intl.NumberFormat('en-US').format(nStudies)}</span> studies
                  </>
                ) : (
                  ' · predicted map'
                )}
              </dd>
            </div>
            <div>
              <dt>Method</dt>
              <dd>{meta.source.method}</dd>
            </div>
            <div>
              <dt>Credit</dt>
              <dd>
                {meta.source.dataset === 'neurosynth' && (
                  <span class="odbl">
                    Contains information from{' '}
                    <a href="https://github.com/neurosynth/neurosynth-data" target="_blank" rel="noopener noreferrer">
                      Neurosynth<span class="sr-only"> (opens in a new tab)</span>
                    </a>
                    , which is made available here under the{' '}
                    <a href={meta.license?.uri ?? 'https://opendatacommons.org/licenses/odbl/1.0/'} target="_blank" rel="noopener noreferrer">
                      Open Database License (ODbL)<span class="sr-only"> (opens in a new tab)</span>
                    </a>
                    .{' '}
                  </span>
                )}
                {meta.source.attribution} <a href="#/about">Credits &amp; licenses</a>
              </dd>
            </div>
            <div>
              <dt>Cite</dt>
              <dd>{meta.source.citation}</dd>
            </div>
          </dl>
        </section>

        <aside class="side">
          <Share entry={entry} streak={streaks.current} />
          <Next streaks={streaks} date={puzzle.meta.date} />
        </aside>
      </div>
    </article>
  )
}

function Share({ entry, streak }: { entry: HistoryEntry; streak: number }) {
  const text = buildShareText({ number: entry.number, term: entry.term, total: entry.score, streak, views: entry.views })
  const taRef = useRef<HTMLTextAreaElement>(null)
  const [status, setStatus] = useState('')
  const timer = useRef(0)
  const canShare = typeof navigator !== 'undefined' && typeof navigator.share === 'function'
  useEffect(() => () => clearTimeout(timer.current), [])

  const flash = (msg: string) => {
    setStatus(msg)
    clearTimeout(timer.current)
    timer.current = window.setTimeout(() => setStatus(''), 4000)
  }

  const copy = async () => {
    let ok = false
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(text)
        ok = true
      }
    } catch {
      ok = false
    }
    if (!ok) {
      const ta = taRef.current
      if (ta) {
        ta.focus()
        ta.select()
        try {
          ok = document.execCommand('copy')
        } catch {
          ok = false
        }
      }
    }
    flash(ok ? 'Copied to clipboard' : 'Text selected: press Ctrl+C (⌘C on a Mac) to copy')
  }

  const share = async () => {
    try {
      await navigator.share({ text })
    } catch {
      // dismissed or unsupported payload: nothing to do
    }
  }

  return (
    <section class="card share" aria-labelledby="share-h">
      <h2 id="share-h" class="find-h">
        Share
      </h2>
      <label class="sr-only" for="share-text">
        Share text preview
      </label>
      <textarea
        id="share-text"
        ref={taRef}
        class="share-text num"
        readOnly
        rows={text.trimEnd().split('\n').length}
        value={text.trimEnd()}
        spellcheck={false}
      />
      <p class="share-note">Scores only. It never reveals where the map is.</p>
      <div class="share-actions">
        <button type="button" class="submit share-copy" onClick={copy}>
          Copy Result
        </button>
        {canShare && (
          <button type="button" class="ghost" onClick={share}>
            Share…
          </button>
        )}
        <p class="share-status" role="status" aria-live="polite">
          {status}
        </p>
      </div>
    </section>
  )
}

function Next({ streaks, date }: { streaks: Streaks; date: string }) {
  const ms = useCountdown()
  return (
    <section class="card next-card" aria-labelledby="next-h">
      <h2 id="next-h" class="sr-only">
        Streak and next puzzle
      </h2>
      <div class="next-streak">
        <span class="next-ico" aria-hidden="true">
          <StreakIcon />
        </span>
        <p>
          <span class="next-big num">{streaks.current}</span>
          <span class="next-lbl">day streak</span>
        </p>
        <p class="next-best">
          Best <span class="num">{streaks.best}</span>
        </p>
      </div>
      <div class="next-time">
        <span class="next-lbl">Next brain in</span>
        <span class="next-clock num" aria-hidden="true">
          {formatCountdown(ms)}
        </span>
        <span class="sr-only">{countdownWords(ms)}</span>
      </div>
      <a class="text-link next-link" href="#/stats">
        View Stats <ArrowIcon />
      </a>
      {import.meta.env.DEV && <DevReplay date={date} />}
    </section>
  )
}
