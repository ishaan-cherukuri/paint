import { useEffect, useRef, useState } from 'preact/hooks'
import { DevReplay } from '../dev/DevReplay.tsx'
import { depthMm, formatDepth, layerAt, MAX_TOTAL, type PromptResult } from '../lib/dive.ts'
import { countdownWords, formatCountdown } from '../lib/format.ts'
import { loadTerm } from '../lib/load.ts'
import type { DecodedPuzzle, DiveEntry, View } from '../lib/puzzle.ts'
import { bandFor } from '../lib/rating.ts'
import { describeView } from '../lib/reveal.ts'
import type { HistoryEntry } from '../lib/save.ts'
import { buildShareText } from '../lib/share.ts'
import type { Streaks } from '../lib/streak.ts'
import { VIEW_META } from '../lib/views.ts'
import { DepthGauge } from '../ui/DepthGauge.tsx'
import { ArrowIcon, StreakIcon } from '../ui/icons.tsx'
import { Pips } from '../ui/Pips.tsx'
import { useCountdown } from '../ui/useCountdown.ts'
import { MapCredit, useViewReveal } from './PromptReveal.tsx'
import { RevealView } from './RevealView.tsx'
import './reveal.css'

interface Props {
  dive: DiveEntry
  entry: HistoryEntry
  /** saved prompts with paintings; empty when this device no longer has them */
  done: PromptResult[]
  dateLabel: string
  streaks: Streaks
  date: string
}

export function Results({ dive, entry, done, dateLabel, streaks, date }: Props) {
  const [terms, setTerms] = useState<DecodedPuzzle[] | null>(null)
  const [error, setError] = useState('')
  useEffect(() => {
    let alive = true
    Promise.all(dive.prompts.map((p) => loadTerm(p.id))).then(
      (t) => alive && setTerms(t),
      (e: unknown) => alive && setError(String(e)),
    )
    return () => {
      alive = false
    }
  }, [dive])
  const headingRef = useRef<HTMLHeadingElement>(null)
  useEffect(() => {
    headingRef.current?.focus({ preventScroll: true })
  }, [])

  const mm = depthMm(entry.total)
  const layer = layerAt(mm)

  return (
    <article class="res rv-page" data-anim="off" aria-labelledby="res-h">
      <header class="res-hero">
        <div class="res-score">
          <p class="kicker">
            Dive No.&nbsp;{entry.number} · {dateLabel}
          </p>
          <h1 id="res-h" ref={headingRef} class="score-big" tabIndex={-1}>
            <span class="sr-only">
              Your dive: {entry.total} out of {MAX_TOTAL}, {formatDepth(mm)} deep, in the {layer.name.toLowerCase()}.
            </span>
            <span class="score-num num" aria-hidden="true">
              {entry.total}
            </span>
            <span class="score-of" aria-hidden="true">
              /{MAX_TOTAL}
            </span>
          </h1>
          <p class="res-depth">
            <span class="num">{formatDepth(mm)}</span> down, in the <strong>{layer.name.toLowerCase()}</strong>
          </p>
          <Pips points={entry.points} />
        </div>
        <DepthGauge mm={mm} fact />
      </header>

      <section aria-labelledby="thumbs-h">
        <h2 id="thumbs-h" class="find-h">
          Your seven views
        </h2>
        {error && <p class="rv-warn">Couldn’t load the maps. Check your connection and reload. ({error})</p>}
        {!error && !terms && <p class="loading">Developing the maps…</p>}
        {terms && (
          <ol class="res-thumbs">
            {dive.prompts.map((p, i) => (
              <Thumb key={i} puzzle={terms[i]} view={p.view} points={entry.points[i] ?? 0} painting={done[i]?.painting ?? null} />
            ))}
          </ol>
        )}
        {terms && !done.length && <p class="rv-warn">Your paintings for this dive aren’t saved on this device, so only the published maps are shown.</p>}
      </section>

      <div class="rv-lower">
        <section aria-labelledby="terms-h">
          <h2 id="terms-h" class="find-h">
            The seven terms
          </h2>
          {terms && (
            <div class="res-terms">
              {dive.prompts.map((p, i) => (
                <TermNote key={i} puzzle={terms[i]} view={p.view} points={entry.points[i] ?? 0} />
              ))}
            </div>
          )}
        </section>

        <aside class="side">
          <Share entry={entry} streak={streaks.current} />
          <Next streaks={streaks} date={date} />
        </aside>
      </div>
    </article>
  )
}

function Thumb({ puzzle, view, points, painting }: { puzzle: DecodedPuzzle; view: View; points: number; painting: string | null }) {
  const r = useViewReveal(puzzle, view, painting)
  return (
    <li class="thumb">
      <RevealView
        view={view}
        data={r.data}
        analysis={r.analysis}
        bgDoc={r.bg}
        paintDoc={r.paint}
        overlapDoc={r.overlap}
        missed={null}
        delay={0}
        shownPct={points}
        finalPct={points}
        description={describeView(r.analysis, null)}
      />
      <p class="thumb-cap">
        <span translate={false}>{puzzle.meta.prompt.term}</span>
        <span class="num" data-band={bandFor(points).index}>
          {points}
        </span>
      </p>
    </li>
  )
}

function TermNote({ puzzle, view, points }: { puzzle: DecodedPuzzle; view: View; points: number }) {
  const meta = puzzle.meta
  const nStudies = meta.source.n_studies
  return (
    <details class="term-note">
      <summary>
        <span class="term-note-name" translate={false}>
          {meta.prompt.term}
        </span>
        <span class="term-note-meta">
          {VIEW_META[view].short} view · <span class="num">{points}</span> {bandFor(points).name}
        </span>
      </summary>
      <div class="term-note-body">
        <p>{meta.prompt.definition}</p>
        <p>{meta.explainer.text}</p>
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
              {meta.source.dataset === 'neurosynth' ? 'Neurosynth' : 'NeuroQuery'}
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
              <MapCredit puzzle={puzzle} />
              {meta.source.attribution}
            </dd>
          </div>
          <div>
            <dt>Cite</dt>
            <dd>{meta.source.citation}</dd>
          </div>
        </dl>
      </div>
    </details>
  )
}

function Share({ entry, streak }: { entry: HistoryEntry; streak: number }) {
  const text = buildShareText({ number: entry.number, points: entry.points, streak })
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
      <p class="share-note">Scores only. No terms, no map locations.</p>
      <div class="share-actions">
        <button type="button" class="primary share-copy" onClick={copy}>
          Copy result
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
        Streak and next dive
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
        <span class="next-lbl">Next dive in</span>
        <span class="next-clock num" aria-hidden="true">
          {formatCountdown(ms)}
        </span>
        <span class="sr-only">{countdownWords(ms)}</span>
      </div>
      <nav class="res-links" aria-label="More">
        <a class="text-link" href="#/stats">
          Stats <ArrowIcon />
        </a>
        <a class="text-link" href="#/how">
          How to play
        </a>
        <a class="text-link" href="#/about">
          About
        </a>
      </nav>
      {import.meta.env.DEV && <DevReplay date={date} />}
    </section>
  )
}
