import { describe, expect, it } from 'vitest'
import { createStore, PREFIX, type KV } from './storage.ts'

class FakeStorage implements KV {
  data = new Map<string, string>()
  failSet = false
  failGet = false
  failRemove = false
  quota = Infinity
  get length() {
    return this.data.size
  }
  key(i: number) {
    return [...this.data.keys()][i] ?? null
  }
  getItem(k: string) {
    if (this.failGet) throw new Error('SecurityError')
    return this.data.get(k) ?? null
  }
  setItem(k: string, v: string) {
    if (this.failSet) throw new Error('SecurityError')
    if (v.length > this.quota) throw new DOMException('full', 'QuotaExceededError')
    this.data.set(k, String(v))
  }
  removeItem(k: string) {
    if (this.failRemove) throw new Error('SecurityError')
    this.data.delete(k)
  }
}

const isNumArray = (x: unknown): x is number[] =>
  Array.isArray(x) && x.every((n) => typeof n === 'number')

describe('createStore', () => {
  it('round-trips through the backend with the namespace prefix', () => {
    const fake = new FakeStorage()
    const s = createStore(() => fake)
    expect(s.set('a', '1')).toBe(true)
    expect(fake.data.get(`${PREFIX}a`)).toBe('1')
    expect(s.get('a')).toBe('1')
    expect(s.persistent()).toBe(true)
    // a fresh store over the same backend sees the value
    expect(createStore(() => fake).get('a')).toBe('1')
  })

  it('reads values written before this session', () => {
    const fake = new FakeStorage()
    fake.data.set(`${PREFIX}x`, '"hello"')
    const s = createStore(() => fake)
    expect(s.getJSON('x', (v): v is string => typeof v === 'string')).toBe('hello')
  })

  it('falls back to memory when the backend getter throws', () => {
    const s = createStore(() => {
      throw new Error('SecurityError: access denied')
    })
    expect(s.set('a', '1')).toBe(false)
    expect(s.get('a')).toBe('1')
    expect(s.persistent()).toBe(false)
    expect(s.keys()).toEqual(['a'])
  })

  it('works with no backend at all', () => {
    const s = createStore(() => null)
    expect(s.get('missing')).toBeNull()
    s.setJSON('k', [1, 2])
    expect(s.getJSON('k', isNumArray)).toEqual([1, 2])
    s.remove('k')
    expect(s.get('k')).toBeNull()
  })

  it('keeps writes in memory when setItem throws (blocked or quota)', () => {
    const fake = new FakeStorage()
    fake.quota = 3
    const s = createStore(() => fake)
    expect(s.set('small', 'ok')).toBe(true)
    expect(s.set('big', 'too long')).toBe(false)
    expect(s.get('big')).toBe('too long')
    expect(s.persistent()).toBe(false)
    fake.failSet = true
    expect(() => s.set('a', 'b')).not.toThrow()
    expect(s.get('a')).toBe('b')
  })

  it('never throws when getItem / removeItem throw', () => {
    const fake = new FakeStorage()
    fake.failGet = true
    fake.failRemove = true
    const s = createStore(() => fake)
    expect(s.get('a')).toBeNull()
    expect(() => s.remove('a')).not.toThrow()
    s.set('a', '1')
    expect(s.get('a')).toBe('1')
  })

  it('returns null for corrupted JSON or values failing the guard', () => {
    const fake = new FakeStorage()
    fake.data.set(`${PREFIX}bad`, '{not json')
    fake.data.set(`${PREFIX}wrong`, '{"a":1}')
    const s = createStore(() => fake)
    expect(s.getJSON('bad', isNumArray)).toBeNull()
    expect(s.getJSON('wrong', isNumArray)).toBeNull()
  })

  it('setJSON reports unserialisable values instead of throwing', () => {
    const s = createStore(() => new FakeStorage())
    const cyclic: Record<string, unknown> = {}
    cyclic.self = cyclic
    expect(s.setJSON('c', cyclic)).toBe(false)
    expect(s.setJSON('n', 10n)).toBe(false)
  })

  it('remove hides a backend value even if the backend remove fails', () => {
    const fake = new FakeStorage()
    fake.data.set(`${PREFIX}a`, '1')
    fake.failRemove = true
    const s = createStore(() => fake)
    s.remove('a')
    expect(s.get('a')).toBeNull()
    expect(s.keys()).toEqual([])
  })

  it('keys and clearAll only touch namespaced keys', () => {
    const fake = new FakeStorage()
    fake.data.set('other-app', 'keep')
    fake.data.set(`${PREFIX}b`, '2')
    const s = createStore(() => fake)
    s.set('a', '1')
    expect(s.keys()).toEqual(['a', 'b'])
    s.clearAll()
    expect(s.keys()).toEqual([])
    expect(fake.data.get('other-app')).toBe('keep')
    expect(fake.data.size).toBe(1)
  })
})
