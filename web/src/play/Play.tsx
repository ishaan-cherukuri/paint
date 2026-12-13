import { useCallback, useEffect, useMemo, useRef, useState } from 'preact/hooks'
import { PaintDoc } from '../lib/paint.ts'
import { VIEWS, viewField, type DecodedPuzzle, type Dims, type View } from '../lib/puzzle.ts'
import { encodePainting, save } from '../lib/save.ts'
import { score } from '../lib/scoring.ts'
import { ArrowIcon, BrushIcon, ClearIcon, EraserIcon, RedoIcon, UndoIcon } from '../ui/icons.tsx'
import { useMedia } from '../ui/useMedia.ts'
import { ViewPanel, type Tool, type ToolState } from './ViewPanel.tsx'
import { tabId, ViewSwitcher } from './ViewSwitcher.tsx'

/** Phone layout: one large view at a time with a switcher (styles.css uses the same width). */
export const PHONE_QUERY = '(max-width: 640px)'

const MIN_SIZE = 1
const MAX_SIZE = 8

interface Props {
  puzzle: DecodedPuzzle
  date: string
  onSubmitted: () => void
}

function dimsOf(p: DecodedPuzzle): Record<View, Dims> {
  const d = {} as Record<View, Dims>
  for (const v of VIEWS) d[v] = { w: p.views[v].w, h: p.views[v].h }
  return d
}

const isEditable = (t: EventTarget | null) =>
  t instanceof HTMLElement && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName))

export function Play({ puzzle, date, onSubmitted }: Props) {
  const dims = useMemo(() => dimsOf(puzzle), [puzzle])
  const doc = useMemo(
    () => new PaintDoc(viewField(puzzle, 'brain'), dims, save.loadProgress(date, dims)),
    [puzzle, dims, date],
  )
  const [tool, setTool] = useState<Tool>('brush')
  const [size, setSize] = useState(3)
  const tools = useRef<ToolState>({ tool, size })
  tools.current = { tool, size }
  const [rev, setRev] = useState(0)
  const phone = useMedia(PHONE_QUERY)
  const [active, setActive] = useState<View>('sagittal')
  const [notice, setNotice] = useState('')
  const rootRef = useRef<HTMLDivElement>(null)

  const sync = useCallback(
    (changed: boolean) => {
      if (!changed) return
      setRev((r) => r + 1)
      save.saveProgress(date, doc.masks)
    },
    [date, doc],
  )

  const announceTools = () =>
    requestAnimationFrame(() =>
      rootRef.current
        ?.querySelectorAll('.view-box')
        .forEach((el) => el.dispatchEvent(new Event('ptb:tools'))),
    )

  const toolKey = useCallback((key: string) => {
    if (key === 'e' || key === 'E') setTool((t) => (t === 'eraser' ? 'brush' : 'eraser'))
    else if (key === 'b' || key === 'B') setTool('brush')
    else if (key === '[') setSize((s) => Math.max(MIN_SIZE, s - 1))
    else if (key === ']') setSize((s) => Math.min(MAX_SIZE, s + 1))
  }, [])

  const undo = useCallback(() => {
    if (doc.undo()) {
      sync(true)
      setNotice('Undid last stroke')
    }
  }, [doc, sync])
  const redo = useCallback(() => {
    if (doc.redo()) {
      sync(true)
      setNotice('Redid stroke')
    }
  }, [doc, sync])
  const clear = useCallback(() => {
    if (doc.clear()) {
      sync(true)
      setNotice('Cleared all views. Undo brings it back.')
    }
  }, [doc, sync])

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

  const total = doc.total()
  const paintedViews = VIEWS.filter((v) => doc.count(v) > 0).length

  const submit = () => {
    if (total === 0) return
    if (doc.inStroke) doc.endStroke()
    const result = score(doc.masks, viewField(puzzle, 'answer'), viewField(puzzle, 'brain'))
    save.saveResult(date, {
      number: puzzle.meta.number,
      term: puzzle.meta.prompt.term,
      score: result.total,
      views: result.views,
      painting: encodePainting(doc.masks),
      submittedAt: new Date().toISOString(),
    })
    save.clearProgress(date)
    onSubmitted()
  }

  const status =
    total === 0
      ? 'Paint at least one view to submit.'
      : paintedViews === 3
        ? 'All three views painted. Submit when ready.'
        : `${paintedViews} of 3 views painted. An unpainted view scores 0.`

  return (
    <div class="play" ref={rootRef} data-layout={phone ? 'phone' : 'wide'}>
      {phone && <ViewSwitcher active={active} onSelect={setActive} views={puzzle.views} doc={doc} rev={rev} />}
      <section class="views" aria-label="Brain views">
        {VIEWS.map((v) => (
          <ViewPanel
            key={v}
            view={v}
            data={puzzle.views[v]}
            doc={doc}
            tools={tools}
            count={doc.count(v)}
            onCommit={sync}
            onToolKey={toolKey}
            hidden={phone && v !== active}
            tabId={phone ? tabId(v) : undefined}
          />
        ))}
      </section>

      <div class="dock">
        <div class="toolbar" role="toolbar" aria-label="Painting tools">
          <div class="seg" role="group" aria-label="Tool">
            <button
              type="button"
              class="tool"
              aria-pressed={tool === 'brush'}
              onClick={() => setTool('brush')}
              title="Brush (B)"
            >
              <BrushIcon />
              <span>Brush</span>
            </button>
            <button
              type="button"
              class="tool"
              aria-pressed={tool === 'eraser'}
              onClick={() => setTool('eraser')}
              title="Eraser (E)"
            >
              <EraserIcon />
              <span>Eraser</span>
            </button>
          </div>

          <label class="size">
            <span class="size-label">Size</span>
            <input
              type="range"
              name="brush-size"
              min={MIN_SIZE}
              max={MAX_SIZE}
              step={1}
              value={size}
              onInput={(e) => setSize(Number(e.currentTarget.value))}
              aria-valuetext={`${size * 4} millimetre brush`}
              title="Brush size ([ and ])"
            />
            <span class="size-dot" aria-hidden="true">
              <span style={{ '--d': `${4 + size * 2.2}px` }} />
            </span>
            <output class="size-val">{size * 4}&nbsp;mm</output>
          </label>

          <div class="seg seg-plain" role="group" aria-label="History">
            <button type="button" class="icon-btn" onClick={undo} disabled={!doc.canUndo} aria-label="Undo" title="Undo (Ctrl/⌘ Z)">
              <UndoIcon />
            </button>
            <button type="button" class="icon-btn" onClick={redo} disabled={!doc.canRedo} aria-label="Redo" title="Redo (Shift Ctrl/⌘ Z)">
              <RedoIcon />
            </button>
            <button type="button" class="icon-btn" onClick={clear} disabled={total === 0} aria-label="Clear all views" title="Clear all views (undoable)">
              <ClearIcon />
            </button>
          </div>
        </div>

        <div class="submit-wrap">
          <p class="status" aria-live="polite">
            <span class="sr-only">{notice}</span>
            {status}
          </p>
          <button type="button" class="submit" disabled={total === 0} onClick={submit}>
            Submit Painting
            <ArrowIcon />
          </button>
        </div>
      </div>
    </div>
  )
}
