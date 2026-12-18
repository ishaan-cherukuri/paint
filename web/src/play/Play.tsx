import { useCallback, useEffect, useMemo, useRef, useState } from 'preact/hooks'
import { PaintDoc } from '../lib/paint.ts'
import { VIEWS, viewField, type DecodedPuzzle, type Dims, type View } from '../lib/puzzle.ts'
import { encodePainting, save } from '../lib/save.ts'
import { score } from '../lib/scoring.ts'
import { canAdvance, LAST_STEP, nextStep, resumeStep, viewAt, type Step } from '../lib/steps.ts'
import { VIEW_META } from '../lib/views.ts'
import { ArrowIcon, ClearIcon, EraserIcon, RedoIcon, UndoIcon } from '../ui/icons.tsx'
import { ViewPanel, type Tool, type ToolState } from './ViewPanel.tsx'

/** Brush radii in cells (one cell is 2 mm), smallest first. */
export const SIZES = [2, 3, 5] as const
const SIZE_NAMES = ['Small', 'Medium', 'Large']

interface Props {
  puzzle: DecodedPuzzle
  date: string
  dateLabel: string
  onSubmitted: () => void
}

function dimsOf(p: DecodedPuzzle): Record<View, Dims> {
  const d = {} as Record<View, Dims>
  for (const v of VIEWS) d[v] = { w: p.views[v].w, h: p.views[v].h }
  return d
}

const countsOf = (doc: PaintDoc) => ({ sagittal: doc.count('sagittal'), coronal: doc.count('coronal'), axial: doc.count('axial') })

const isEditable = (t: EventTarget | null) =>
  t instanceof HTMLElement && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName))

export function Play({ puzzle, date, dateLabel, onSubmitted }: Props) {
  const meta = puzzle.meta
  const dims = useMemo(() => dimsOf(puzzle), [puzzle])
  const saved = useMemo(() => save.loadProgress(date, dims), [date, dims])
  const doc = useMemo(
    () => new PaintDoc(viewField(puzzle, 'brain'), dims, saved?.masks ?? null),
    [puzzle, dims, saved],
  )
  const [step, setStep] = useState<Step>(() => resumeStep(saved?.step, countsOf(doc)))
  const view = viewAt(step)
  const [tool, setTool] = useState<Tool>('brush')
  const [size, setSize] = useState<number>(SIZES[1])
  const tools = useRef<ToolState>({ tool, size })
  tools.current = { tool, size }
  const [, setRev] = useState(0)
  const [notice, setNotice] = useState('')
  const rootRef = useRef<HTMLDivElement>(null)
  const stepRef = useRef(step)
  stepRef.current = step

  const sync = useCallback(
    (changed: boolean) => {
      if (!changed) return
      setRev((r) => r + 1)
      save.saveProgress(date, doc.masks, stepRef.current)
    },
    [date, doc],
  )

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
    if (doc.undo(viewAt(stepRef.current))) {
      sync(true)
      setNotice('Undid last stroke')
    }
  }, [doc, sync])
  const redo = useCallback(() => {
    if (doc.redo(viewAt(stepRef.current))) {
      sync(true)
      setNotice('Redid stroke')
    }
  }, [doc, sync])
  const clear = () => {
    if (doc.clear(view)) {
      sync(true)
      setNotice(`Cleared the ${VIEW_META[view].sub}. Undo brings it back.`)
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

  const ready = canAdvance(step, countsOf(doc))
  const last = step === LAST_STEP

  const advance = () => {
    if (!ready) return
    if (doc.inStroke) doc.endStroke()
    const next = nextStep(step)
    if (next === null) return submit()
    setStep(next)
    save.saveProgress(date, doc.masks, next)
    setNotice(`Step ${next + 1} of 3: ${VIEW_META[viewAt(next)].sub}. The ${VIEW_META[view].sub} is locked.`)
    requestAnimationFrame(() => rootRef.current?.querySelector<HTMLCanvasElement>('.view-canvas')?.focus({ preventScroll: true }))
  }

  const submit = () => {
    const result = score(doc.masks, viewField(puzzle, 'answer'), viewField(puzzle, 'brain'))
    save.saveResult(date, {
      number: meta.number,
      term: meta.prompt.term,
      score: result.total,
      views: result.views,
      painting: encodePainting(doc.masks),
      submittedAt: new Date().toISOString(),
    })
    save.clearProgress(date)
    onSubmitted()
  }

  const m = VIEW_META[view]

  return (
    <div class="play" ref={rootRef} data-step={step}>
      <header class="play-head">
        <p class="play-date">
          {dateLabel} · No.&nbsp;{meta.number}
        </p>
        <h1 id="term" class="term" tabIndex={-1} translate={false}>
          {meta.prompt.term}
        </h1>
        <p class="definition">{meta.prompt.definition}</p>
      </header>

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
          <span class="num">{step + 1} of 3</span> · {m.short} view
          <span class="step-plane"> ({m.title.toLowerCase()})</span>
        </h2>
        <ViewPanel
          key={view}
          view={view}
          data={puzzle.views[view]}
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
        <button type="button" class="tool" onClick={clear} disabled={doc.count(view) === 0} aria-label="Clear this view" title="Clear this view (undoable)">
          <ClearIcon />
        </button>
      </div>

      <div class="play-foot">
        <p class="status" aria-live="polite">
          <span class="sr-only">{notice}</span>
          <span class="status-text">{ready ? (last ? 'All three views painted' : 'Ready for the next view') : `Paint the ${m.sub} to continue`}</span>
        </p>
        <button type="button" class="primary next" disabled={!ready} onClick={advance}>
          {last ? 'Submit' : 'Next'}
          <ArrowIcon />
        </button>
      </div>
    </div>
  )
}
