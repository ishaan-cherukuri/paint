import { useEffect, useMemo, useRef } from 'preact/hooks'
import { formatDepth, PROMPTS_PER_DIVE, type PromptResult } from '../lib/dive.ts'
import { PaintDoc } from '../lib/paint.ts'
import { dimsOf, oneView, viewField, type DecodedPuzzle, type Masks, type View } from '../lib/puzzle.ts'
import { bandFor } from '../lib/rating.ts'
import { analyzeView, describeView, regionPhrase } from '../lib/reveal.ts'
import { decodeView } from '../lib/save.ts'
import { VIEW_META } from '../lib/views.ts'
import { DepthGauge } from '../ui/DepthGauge.tsx'
import { Pips } from '../ui/Pips.tsx'
import { RevealView } from './RevealView.tsx'
import './reveal.css'

export const reducedMotion = () =>
  typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches

/** Everything RevealView needs to draw the true map over one view's strokes. */
export function useViewReveal(puzzle: DecodedPuzzle, view: View, painting: string | null) {
  return useMemo(() => {
    const data = puzzle.views[view]
    const painted = decodeView(painting ?? undefined, data.w * data.h)
    const brain = viewField(puzzle, 'brain')
    const dims = dimsOf(puzzle)
    const overlap = oneView(puzzle, view, painted ? data.answer.map((a, i) => (a && painted[i] ? 1 : 0)) : null)
    const empty = new PaintDoc(brain, dims, null)
    const analysis = analyzeView(view, painted, data.answer, data.brain, data.overlay, data.labels, puzzle.meta.regions)
    const masks: Masks = oneView(puzzle, view, painted)
    return {
      data,
      analysis,
      bg: empty,
      paint: painted ? new PaintDoc(brain, dims, masks) : empty,
      overlap: new PaintDoc(brain, dims, overlap),
    }
  }, [puzzle, view, painting])
}

/** Map credit (ODbL 4.3 notice for Neurosynth maps; NeuroQuery's BSD notice is in the attribution). */
export function MapCredit({ puzzle }: { puzzle: DecodedPuzzle }) {
  const meta = puzzle.meta
  return (
    <p class="credit">
      {meta.source.dataset === 'neurosynth' ? (
        <>
          Contains information from{' '}
          <a href="https://github.com/neurosynth/neurosynth-data" target="_blank" rel="noopener noreferrer">
            Neurosynth<span class="sr-only"> (opens in a new tab)</span>
          </a>
          , which is made available here under the{' '}
          <a href={meta.license?.uri ?? 'https://opendatacommons.org/licenses/odbl/1-0/'} target="_blank" rel="noopener noreferrer">
            Open Database License (ODbL)<span class="sr-only"> (opens in a new tab)</span>
          </a>
          .{' '}
        </>
      ) : (
        'Predicted by the NeuroQuery model (BSD 3-Clause). '
      )}
      <a href="#/about">Credits &amp; licenses</a>
    </p>
  )
}

interface Props {
  puzzle: DecodedPuzzle
  result: PromptResult
  k: number
  /** points of every finished prompt, this one included */
  points: number[]
  fromMm: number
  toMm: number
  onNext: () => void
}

export function PromptReveal({ puzzle, result, k, points, fromMm, toMm, onNext }: Props) {
  const meta = puzzle.meta
  const view = result.view
  const r = useViewReveal(puzzle, view, result.painting)
  const band = bandFor(result.points)
  const last = k === PROMPTS_PER_DIVE - 1
  const animate = !reducedMotion()
  const headRef = useRef<HTMLHeadingElement>(null)
  useEffect(() => {
    headRef.current?.focus({ preventScroll: true })
  }, [])
  const m = VIEW_META[view]

  return (
    <div class="play dive-reveal rv-page" data-anim={animate ? 'on' : 'off'}>
      <header class="play-head">
        <p class="play-date">
          {k + 1} of {PROMPTS_PER_DIVE} · {m.short} view
        </p>
        <p class="term" translate={false}>
          {meta.prompt.term}
        </p>
        <p class="definition">{meta.prompt.definition}</p>
      </header>

      <aside class="play-gauge" aria-label="Depth">
        <DepthGauge mm={toMm} from={fromMm} fact />
      </aside>

      <section class="stage" aria-label="Your painting and the published map">
        <RevealView
          view={view}
          data={r.data}
          analysis={r.analysis}
          bgDoc={r.bg}
          paintDoc={r.paint}
          overlapDoc={r.overlap}
          missed={null}
          delay={animate ? 150 : 0}
          shownPct={result.points}
          finalPct={result.points}
          description={describeView(r.analysis, null)}
        />
      </section>

      <section class="verdict" aria-labelledby="verdict-h">
        <h1 id="verdict-h" ref={headRef} class="verdict-points num" tabIndex={-1}>
          +{result.points}
          <span class="sr-only"> points, {band.name}</span>
        </h1>
        <p class="band-name" data-band={band.index}>
          {band.name}
        </p>
        <p class="band-blurb">{band.blurb}</p>
        <p class="verdict-line">
          {r.analysis.peakCell >= 0 ? <>Strongest in this view: {regionPhrase(r.analysis.peakRegion)}.</> : null}{' '}
          You sank to {formatDepth(toMm)}.
        </p>
        <MapCredit puzzle={puzzle} />
      </section>

      <div class="play-foot">
        <Pips points={points} />
        <button type="button" class="primary next" onClick={onNext}>
          {last ? 'See your dive' : 'Descend ▼'}
        </button>
      </div>
    </div>
  )
}
