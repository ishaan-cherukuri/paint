import { useCallback, useEffect, useMemo, useRef, useState } from 'preact/hooks'
import { depthMm, diveState, diveTotal, PROMPT_MS, PROMPTS_PER_DIVE, promptPoints, type PromptResult } from '../lib/dive.ts'
import { loadTerm } from '../lib/load.ts'
import { PaintDoc } from '../lib/paint.ts'
import { dimsOf, oneView, viewField, type DecodedPuzzle, type DiveEntry, type View } from '../lib/puzzle.ts'
import { decodeView, encodeView, save } from '../lib/save.ts'
import { clipToBrain, viewScore } from '../lib/scoring.ts'
import { VIEW_META } from '../lib/views.ts'
import { PromptReveal } from '../reveal/PromptReveal.tsx'
import { DepthGauge } from '../ui/DepthGauge.tsx'
import { ArrowIcon, ClearIcon, EraserIcon, RedoIcon, UndoIcon } from '../ui/icons.tsx'
import { Pips } from '../ui/Pips.tsx'
import { RingTimer } from './RingTimer.tsx'
import { ViewPanel, type Tool, type ToolState } from './ViewPanel.tsx'

/** Brush radii in cells (one cell is 2 mm), smallest first. */
export const SIZES = [2, 3, 5] as const
const SIZE_NAMES = ['Small', 'Medium', 'Large']

interface Props {
  dive: DiveEntry
  date: string
  dateLabel: string
  onFinished: () => void
}

const isEditable = (t: EventTarget | null) =>
  t instanceof HTMLElement && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName))

/** The dive: prompt k of 7, then its reveal, then the next prompt, until all 7 are done. */
export function Play({ dive, date, dateLabel, onFinished }: Props) {
  const [done, setDone] = useState<PromptResult[]>(() => save.loadDive(date)?.done ?? [])
  // the prompt just finished, shown until "Descend"
  const [revealing, setRevealing] = useState<PromptResult | null>(null)
  const k = revealing ? done.length - 1 : done.length
  const prompt = dive.prompts[k]
  const [term, setTerm] = useState<{ id: string; puzzle: DecodedPuzzle } | null>(null)
  const [error, setError] = useState('')

  useEffect(() => {
    if (!revealing && done.length >= PROMPTS_PER_DIVE) onFinished()
  }, [revealing, done.length, onFinished])

  useEffect(() => {
    if (!prompt) return
    let alive = true
    setError('')
    loadTerm(prompt.id).then(
      (puzzle) => alive && setTerm({ id: prompt.id, puzzle }),
      (e: unknown) => alive && setError(String(e)),
    )
    const next = dive.prompts[k + 1]
    if (next) void loadTerm(next.id).catch(() => {}) // prefetch
    return () => {
      alive = false
    }
  }, [prompt, dive, k])

  if (!prompt) return <p class="loading">Surfacing…</p>
  if (error) {
    return (
      <section class="empty">
        <h1>Couldn’t load this prompt</h1>
        <p>Check your connection and reload the page. Your dive is saved. ({error})</p>
      </section>
    )
  }
  if (!term || term.id !== prompt.id) return <p class="loading">Loading prompt {k + 1}…</p>

  const before = diveTotal(done.slice(0, k).map((p) => p.points))
  if (revealing) {
    return (
      <PromptReveal
        key={`r${k}`}
        puzzle={term.puzzle}
        result={revealing}
        k={k}
        points={done.map((p) => p.points)}
        fromMm={depthMm(before)}
        toMm={depthMm(before + revealing.points)}
        onNext={() => setRevealing(null)}
      />
    )
  }
  return (
    <Prompt
      key={`p${k}`}
      puzzle={term.puzzle}
      view={prompt.view}
      k={k}
      date={date}
      dateLabel={dateLabel}
      number={dive.number}
      points={done.map((p) => p.points)}
      depth={depthMm(before)}
      onSubmit={(r, all) => {
        setDone(all)
        setRevealing(r)
      }}
    />
  )
}

interface PromptProps {
  puzzle: DecodedPuzzle
  view: View
  k: number
  date: string
  dateLabel: string
  number: number
  points: number[]
  depth: number
  onSubmit: (result: PromptResult, done: PromptResult[]) => void
}

function Prompt({ puzzle, view, k, date, dateLabel, number, points, depth, onSubmit }: PromptProps) {
  const meta = puzzle.meta
  const data = puzzle.views[view]
  const n = data.w * data.h
  // Starts the 30 s on first sight; a reload resumes the stored deadline and strokes.
  const current = useMemo(() => save.startPrompt(date, number, Date.now() + PROMPT_MS), [date, number])
  const doc = useMemo(
    () => new PaintDoc(viewField(puzzle, 'brain'), dimsOf(puzzle), oneView(puzzle, view, decodeView(current.painting, n))),
    [puzzle, view, current, n],
  )
  const [tool, setTool] = useState<Tool>('brush')
  const [size, setSize] = useState<number>(SIZES[1])
  const tools = useRef<ToolState>({ tool, size })
  tools.current = { tool, size }
  const [, setRev] = useState(0)
  const [notice, setNotice] = useState('')
  const rootRef = useRef<HTMLDivElement>(null)
  const submitted = useRef(false)

  const sync = useCallback(
    (changed: boolean) => {
      if (!changed) return
      setRev((r) => r + 1)
      save.autosave(date, encodeView(doc.masks[view]))
    },
    [date, doc, view],
  )

  const submit = useCallback(() => {
    if (submitted.current) return
    submitted.current = true
    if (doc.inStroke) doc.endStroke()
    const painted = clipToBrain(doc.masks[view], data.brain)
    const { d } = viewScore(painted, data.answer, data.overlay, data.brain, data)
    const result: PromptResult = {
      id: meta.id,
      term: meta.prompt.term,
      view,
      dice: d,
      points: promptPoints(d, doc.count(view)),
      painting: encodeView(painted),
    }
    const rec = save.finishPrompt(date, k, result)
    onSubmit(result, rec?.done ?? [])
  }, [doc, view, data, meta, date, k, onSubmit])

  // The deadline passed while away: score the saved strokes now.
  useEffect(() => {
    if (diveState(k, current, Date.now()).kind === 'expired') submit()
  }, [k, current, submit])

  const announceTools = () =>
    requestAnimationFrame(() =>
      rootRef.current?.querySelectorAll('.view-box').forEach((el) => el.dispatchEvent(new Event('ptb:tools'))),
    )

  const toolKey = useCallback((key: string) => {
    const i = (s: number) => Math.max(0, SIZES.indexOf(s as (typeof SIZES)[number]))
    if (key === 'e' || key === 'E') setTool((t) => (t === 'eraser' ? 'brush' : 'eraser'))
    else if (key === 'b' || key === 'B') setTool('brush')
    else if (key === '[') setSize((s) => SIZES[Math.max(0, i(s) - 1)])
    else if (key === ']') setSize((s) => SIZES[Math.min(SIZES.length - 1, i(s) + 1)])
  }, [])

  const undo = useCallback(() => {
    if (doc.undo(view)) {
      sync(true)
      setNotice('Undid last stroke')
    }
  }, [doc, sync, view])
  const redo = useCallback(() => {
    if (doc.redo(view)) {
      sync(true)
      setNotice('Redid stroke')
    }
  }, [doc, sync, view])
  const clear = () => {
    if (doc.clear(view)) {
      sync(true)
      setNotice('Cleared the painting. Undo brings it back.')
    }
  }

  // Global shortcuts: undo/redo anywhere; tool keys when not typing in a field and not
  // already handled by a focused canvas.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (isEditable(e.target)) return
      const mod = e.metaKey || e.ctrlKey
      if (mod && (e.key === 'z' || e.key === 'Z')) {
        e.preventDefault()
        if (e.shiftKey) redo()
        else undo()
        return
      }
      if (mod && (e.key === 'y' || e.key === 'Y')) {
        e.preventDefault()
        redo()
        return
      }
      if (mod || e.altKey) return
      if (e.target instanceof HTMLCanvasElement) return // ViewPanel handles its own keys
      if (['e', 'E', 'b', 'B', '[', ']'].includes(e.key)) toolKey(e.key)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [undo, redo, toolKey])

  useEffect(() => {
    announceTools()
  }, [tool, size])

  useEffect(() => {
    rootRef.current?.querySelector<HTMLElement>('#term')?.focus({ preventScroll: true })
  }, [])

  const m = VIEW_META[view]
  const painted = doc.count(view) > 0

  return (
    <div class="play" ref={rootRef} data-prompt={k}>
      <header class="play-head">
        <p class="play-date">
          {dateLabel} · Dive No.&nbsp;{number}
        </p>
        <h1 id="term" class="term" tabIndex={-1} translate={false}>
          {meta.prompt.term}
        </h1>
        <p class="definition">{meta.prompt.definition}</p>
      </header>

      <aside class="play-gauge" aria-label="Depth">
        <DepthGauge mm={depth} />
      </aside>

      <div class="rail rail-tools" role="toolbar" aria-label="Brush and eraser">
        {SIZES.map((s, i) => (
          <button
            key={s}
            type="button"
            class="tool size-btn"
            aria-pressed={tool === 'brush' && size === s}
            aria-label={`${SIZE_NAMES[i]} brush`}
            title={`${SIZE_NAMES[i]} brush ([ and ] change size)`}
            onClick={() => {
              setTool('brush')
              setSize(s)
            }}
          >
            <span class="dot" style={{ '--d': `${6 + i * 6}px` }} aria-hidden="true" />
          </button>
        ))}
        <button
          type="button"
          class="tool"
          aria-pressed={tool === 'eraser'}
          aria-label="Eraser"
          title="Eraser (E)"
          onClick={() => setTool((t) => (t === 'eraser' ? 'brush' : 'eraser'))}
        >
          <EraserIcon />
        </button>
      </div>

      <section class="stage" aria-labelledby="step-h">
        <h2 id="step-h" class="step">
          <span class="num">
            {k + 1} of {PROMPTS_PER_DIVE}
          </span>{' '}
          · {m.short} view
          <span class="step-plane"> ({m.title.toLowerCase()})</span>
        </h2>
        <ViewPanel
          view={view}
          data={data}
          doc={doc}
          tools={tools}
          count={doc.count(view)}
          onCommit={sync}
          onToolKey={toolKey}
        />
      </section>

      <div class="rail rail-history" role="toolbar" aria-label="History">
        <button type="button" class="tool" onClick={undo} disabled={!doc.canUndo(view)} aria-label="Undo" title="Undo (Ctrl/⌘ Z)">
          <UndoIcon />
        </button>
        <button type="button" class="tool" onClick={redo} disabled={!doc.canRedo(view)} aria-label="Redo" title="Redo (Shift Ctrl/⌘ Z)">
          <RedoIcon />
        </button>
        <button type="button" class="tool" onClick={clear} disabled={!painted} aria-label="Clear the painting" title="Clear the painting (undoable)">
          <ClearIcon />
        </button>
      </div>

      <div class="play-foot">
        <Pips points={points} current={k} />
        <p class="sr-only" aria-live="polite">
          {notice}
        </p>
        <div class="foot-go">
          <RingTimer deadline={current.deadline} onExpire={submit} />
          <button type="button" class="primary next" onClick={submit}>
            Dive
            <ArrowIcon />
          </button>
        </div>
      </div>
    </div>
  )
}
