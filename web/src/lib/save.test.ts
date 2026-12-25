import { describe, expect, it } from 'vitest'
import type { PromptResult } from './dive.ts'
import { encodeBitset } from './puzzle.ts'
import { createSave, decodeView, encodeView, scoresByDate } from './save.ts'
import { createStore, PREFIX, type KV } from './storage.ts'

function memKV(): KV & { data: Map<string, string> } {
  const data = new Map<string, string>()
  return {
    data,
    get length() {
      return data.size
    },
    key: (i) => [...data.keys()][i] ?? null,
    getItem: (k) => data.get(k) ?? null,
    setItem: (k, v) => void data.set(k, v),
    removeItem: (k) => void data.delete(k),
  }
}

const D = '2026-12-23'
const mask = Uint8Array.from([1, 0, 0, 0, 1, 0, 0, 1, 0, 0, 0, 0, 0, 0, 1])
const result = (points: number): PromptResult => ({
  id: 'fear',
  term: 'fear',
  view: 'sagittal',
  dice: points / 100,
  points,
  painting: encodeView(mask),
})

/** Plays all 7 prompts of `date` with the given points. */
function playAll(s: ReturnType<typeof createSave>, date: string, points: number[]) {
  points.forEach((p, k) => {
    s.startPrompt(date, 1, 1000)
    s.finishPrompt(date, k, result(p))
  })
}

describe('save (Daily Dive)', () => {
  it('round-trips a painting with paint levels, and reads old bitset saves as level 1', () => {
    expect(decodeView(encodeView(mask), mask.length)).toEqual(mask)
    const levels = Uint8Array.from([0, 1, 2, 3, 3, 0, 2, 1, 0, 0, 0, 0, 0, 0, 3])
    expect(decodeView(encodeView(levels), levels.length)).toEqual(levels)
    expect(decodeView(encodeBitset(mask), mask.length)).toEqual(mask)
    expect(decodeView(encodeView(mask), 99)).toBeNull()
    expect(decodeView('!!', 15)).toBeNull()
    expect(decodeView(undefined, 15)).toBeNull()
  })

  it('keeps the first deadline across reloads and autosaves strokes', () => {
    const kv = memKV()
    const s = createSave(createStore(() => kv))
    expect(s.loadDive(D)).toBeNull()
    expect(s.startPrompt(D, 1, 30_000).deadline).toBe(30_000)
    s.autosave(D, 'AAAA')
    // a reload must not grant a new 30 s
    const again = createSave(createStore(() => kv))
    expect(again.startPrompt(D, 1, 99_000)).toEqual({ deadline: 30_000, painting: 'AAAA' })
    expect(again.loadDive(D)?.current).toEqual({ deadline: 30_000, painting: 'AAAA' })
  })

  it('records each prompt once, in order, and writes history after the 7th', () => {
    const kv = memKV()
    const s = createSave(createStore(() => kv))
    s.startPrompt(D, 4, 1)
    s.finishPrompt(D, 0, result(50))
    expect(s.finishPrompt(D, 0, result(99))?.done.map((p) => p.points)).toEqual([50]) // double submit
    expect(s.loadDive(D)?.current).toBeNull()
    expect(s.resultFor(D)).toBeNull()
    for (let k = 1; k < 7; k++) {
      s.startPrompt(D, 4, 1)
      s.finishPrompt(D, k, result(10 * k))
    }
    const h = createSave(createStore(() => kv)).resultFor(D)
    expect(h?.number).toBe(4)
    expect(h?.points).toEqual([50, 10, 20, 30, 40, 50, 60])
    expect(h?.total).toBe(260)
    expect(scoresByDate(s.loadHistory())).toEqual({ [D]: 260 })
    expect(s.loadDive(D)?.done[0].painting).toBe(encodeView(mask))
  })

  it('drops other days’ dive records when a new dive starts, keeping history', () => {
    const kv = memKV()
    const s = createSave(createStore(() => kv))
    playAll(s, '2026-12-22', [1, 1, 1, 1, 1, 1, 1])
    s.startPrompt(D, 2, 1)
    expect(s.loadDive('2026-12-22')).toBeNull()
    expect(s.resultFor('2026-12-22')?.total).toBe(7)
  })

  it('remembers the day the landing screen was shown', () => {
    const kv = memKV()
    const s = createSave(createStore(() => kv))
    expect(s.landingSeen()).toBeNull()
    s.markLandingSeen(D)
    expect(kv.data.get(`${PREFIX}landing`)).toBe(D)
    expect(PREFIX).toBe('ptb:v2:')
  })

  it('ignores corrupted dive records and history entries', () => {
    const kv = memKV()
    kv.data.set(`${PREFIX}dive:${D}`, '{"v":2,"number":1,"done":[{"id":1}],"current":null}')
    kv.data.set(`${PREFIX}history`, JSON.stringify({ '2026-12-11': { number: 1, total: 5, points: [5], finishedAt: '' }, x: { total: 'x' } }))
    const s = createSave(createStore(() => kv))
    expect(s.loadDive(D)).toBeNull()
    expect(Object.keys(s.loadHistory())).toEqual(['2026-12-11'])
    kv.data.set(`${PREFIX}history`, '[]')
    expect(createSave(createStore(() => kv)).loadHistory()).toEqual({})
  })

  it('resetDate forgets one day; deleteAll removes only ptb:v2 keys', () => {
    const kv = memKV()
    kv.setItem('other-app:settings', '{}')
    kv.setItem('ptb:v1:history', 'old format, not touched')
    const s = createSave(createStore(() => kv))
    playAll(s, '2026-12-22', [1, 2, 3, 4, 5, 6, 7])
    s.startPrompt(D, 2, 1)
    expect(s.summary()).toEqual({ games: 1, unfinished: 1 })
    s.resetDate(D)
    expect(s.loadDive(D)).toBeNull()
    expect(s.resultFor('2026-12-22')?.total).toBe(28)
    expect(s.deleteAll()).toBe(1) // history
    expect([...kv.data.keys()].filter((k) => k.startsWith(PREFIX))).toEqual([])
    expect(kv.data.get('other-app:settings')).toBe('{}')
    expect(kv.data.get('ptb:v1:history')).toBe('old format, not touched')
    expect(s.summary()).toEqual({ games: 0, unfinished: 0 })
  })

  it('still works when storage is blocked', () => {
    const s = createSave(
      createStore(() => {
        throw new Error('blocked')
      }),
    )
    playAll(s, D, [10, 10, 10, 10, 10, 10, 10])
    expect(s.resultFor(D)?.total).toBe(70)
    s.markLandingSeen(D)
    expect(s.landingSeen()).toBe(D)
  })
})
