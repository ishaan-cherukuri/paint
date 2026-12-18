import { describe, expect, it } from 'vitest'
import { createSave, decodePainting, encodePainting, scoresByDate, type HistoryEntry } from './save.ts'
import { createStore, PREFIX, type KV } from './storage.ts'
import type { Dims, Masks, View } from './puzzle.ts'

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

const dims: Record<View, Dims> = {
  sagittal: { w: 5, h: 3 },
  coronal: { w: 3, h: 3 },
  axial: { w: 3, h: 5 },
}

function masks(): Masks {
  return {
    sagittal: Uint8Array.from([1, 0, 0, 0, 1, 0, 0, 1, 0, 0, 0, 0, 0, 0, 1]),
    coronal: new Uint8Array(9),
    axial: Uint8Array.from({ length: 15 }, (_, i) => i % 2),
  }
}

const entry = (score: number): HistoryEntry => ({
  number: 1,
  term: 'fear',
  score,
  views: { sagittal: 0.5, coronal: 0.6, axial: 0.7 },
  submittedAt: '2026-12-12T12:00:00.000Z',
})

describe('save', () => {
  it('round-trips progress', () => {
    const kv = memKV()
    const s = createSave(createStore(() => kv))
    expect(s.loadProgress('2026-12-12', dims)).toBeNull()
    s.saveProgress('2026-12-12', masks())
    const again = createSave(createStore(() => kv)).loadProgress('2026-12-12', dims)
    expect(again).toEqual({ masks: masks(), step: 0 })
    s.clearProgress('2026-12-12')
    expect(s.loadProgress('2026-12-12', dims)).toBeNull()
  })

  it('autosaves the current step with the painting', () => {
    const kv = memKV()
    const s = createSave(createStore(() => kv))
    s.saveProgress('2026-12-12', masks(), 2)
    expect(createSave(createStore(() => kv)).loadProgress('2026-12-12', dims)?.step).toBe(2)
    // saves from before steps existed resume at the first step
    kv.data.set(`${PREFIX}progress:2026-12-12`, JSON.stringify({ v: 1, views: encodePainting(masks()) }))
    expect(createSave(createStore(() => kv)).loadProgress('2026-12-12', dims)?.step).toBe(0)
  })

  it('remembers the day the landing screen was shown', () => {
    const kv = memKV()
    const s = createSave(createStore(() => kv))
    expect(s.landingSeen()).toBeNull()
    s.markLandingSeen('2026-12-13')
    expect(kv.data.get(`${PREFIX}landing`)).toBe('2026-12-13')
    expect(createSave(createStore(() => kv)).landingSeen()).toBe('2026-12-13')
  })

  it('ignores progress with the wrong dims or garbage', () => {
    const kv = memKV()
    const s = createSave(createStore(() => kv))
    s.saveProgress('2026-12-12', masks())
    expect(s.loadProgress('2026-12-12', { ...dims, coronal: { w: 9, h: 9 } })).toBeNull()
    kv.data.set(`${PREFIX}progress:2026-12-13`, '{"v":1,"views":{"sagittal":"!!"}}')
    expect(createSave(createStore(() => kv)).loadProgress('2026-12-13', dims)).toBeNull()
  })

  it('allows one result per date', () => {
    const s = createSave(createStore(() => memKV()))
    expect(s.saveResult('2026-12-12', entry(70))).toBe(true)
    expect(s.saveResult('2026-12-12', entry(99))).toBe(false)
    expect(s.resultFor('2026-12-12')?.score).toBe(70)
    expect(scoresByDate(s.loadHistory())).toEqual({ '2026-12-12': 70 })
  })

  it('drops corrupted history entries but keeps valid ones', () => {
    const kv = memKV()
    kv.data.set(
      `${PREFIX}history`,
      JSON.stringify({ '2026-12-11': entry(40), '2026-12-10': { score: 'x' } }),
    )
    const s = createSave(createStore(() => kv))
    expect(Object.keys(s.loadHistory())).toEqual(['2026-12-11'])
    kv.data.set(`${PREFIX}history`, '[]')
    expect(createSave(createStore(() => kv)).loadHistory()).toEqual({})
  })

  it('resetDate and resetAll forget local data', () => {
    const s = createSave(createStore(() => memKV()))
    s.saveResult('2026-12-12', entry(70))
    s.saveResult('2026-12-11', entry(60))
    s.saveProgress('2026-12-12', masks())
    s.resetDate('2026-12-12')
    expect(s.resultFor('2026-12-12')).toBeNull()
    expect(s.loadProgress('2026-12-12', dims)).toBeNull()
    expect(s.resultFor('2026-12-11')?.score).toBe(60)
    s.resetAll()
    expect(s.loadHistory()).toEqual({})
  })

  it('deleteAll (Clear my data) removes only ptb:v1 keys and forgets history and streak', () => {
    const kv = memKV()
    kv.setItem('other-app:settings', '{"theme":"light"}')
    kv.setItem('ptb:v2:future', 'keep')
    kv.setItem('ptbv1:history', 'not ours either')
    const s = createSave(createStore(() => kv))
    s.saveResult('2026-12-12', entry(70))
    s.saveResult('2026-12-11', entry(60))
    s.saveProgress('2026-12-13', masks())
    expect(s.summary()).toEqual({ games: 2, unfinished: 1 })

    expect(s.deleteAll()).toBe(2) // history + one progress key
    expect([...kv.data.keys()].filter((k) => k.startsWith(PREFIX))).toEqual([])
    expect(kv.data.get('other-app:settings')).toBe('{"theme":"light"}')
    expect(kv.data.get('ptb:v2:future')).toBe('keep')
    expect(kv.data.get('ptbv1:history')).toBe('not ours either')
    expect(s.loadHistory()).toEqual({})
    expect(scoresByDate(s.loadHistory())).toEqual({})
    expect(s.loadProgress('2026-12-13', dims)).toBeNull()
    expect(s.summary()).toEqual({ games: 0, unfinished: 0 })
    // a fresh session on the same storage sees nothing either
    expect(createSave(createStore(() => kv)).loadHistory()).toEqual({})
  })

  it('deleteAll also clears the in-memory copy when storage is blocked', () => {
    const s = createSave(createStore(() => null))
    s.saveResult('2026-12-12', entry(70))
    expect(s.deleteAll()).toBe(1)
    expect(s.loadHistory()).toEqual({})
  })

  it('round-trips the submitted painting with the result (reveal after reload)', () => {
    const kv = memKV()
    const s = createSave(createStore(() => kv))
    s.saveResult('2026-12-12', { ...entry(70), painting: encodePainting(masks()) })
    const again = createSave(createStore(() => kv)).resultFor('2026-12-12')
    expect(again?.painting).toBeDefined()
    expect(decodePainting(again!.painting!, dims)).toEqual(masks())
    // a malformed painting is rejected as a whole entry, a wrong-size one decodes to null
    kv.data.set(`${PREFIX}history`, JSON.stringify({ '2026-12-12': { ...entry(1), painting: { sagittal: 1 } } }))
    expect(createSave(createStore(() => kv)).resultFor('2026-12-12')).toBeNull()
    expect(decodePainting(encodePainting(masks()), { ...dims, axial: { w: 9, h: 9 } })).toBeNull()
  })

  it('still works when storage is blocked', () => {
    const s = createSave(
      createStore(() => {
        throw new Error('blocked')
      }),
    )
    s.saveProgress('2026-12-12', masks())
    expect(s.loadProgress('2026-12-12', dims)?.masks).toEqual(masks())
    s.markLandingSeen('2026-12-12')
    expect(s.landingSeen()).toBe('2026-12-12')
    expect(s.saveResult('2026-12-12', entry(1))).toBe(true)
    expect(s.resultFor('2026-12-12')?.score).toBe(1)
  })
})
