import { describe, expect, it } from 'vitest'
import { decideRoute } from './route.ts'
import type { History } from './save.ts'

const T = '2026-12-13'
const played: History = {
  [T]: { number: 2, term: 'memory', score: 40, views: { sagittal: 0.4, coronal: 0.4, axial: 0.4 }, submittedAt: '' },
}
const yesterday: History = { '2026-12-12': played[T] }

describe('decideRoute', () => {
  it('shows the landing on the first visit of the day', () => {
    expect(decideRoute(T, {}, null, '')).toBe('landing')
    expect(decideRoute(T, {}, '2026-12-12', '#/')).toBe('landing')
    expect(decideRoute(T, yesterday, '2026-12-12', '')).toBe('landing')
  })

  it('goes straight to play once the landing was seen today', () => {
    expect(decideRoute(T, {}, T, '')).toBe('play')
    expect(decideRoute(T, {}, T, '#/')).toBe('play')
  })

  it('opens play when asked for it (the landing Play button)', () => {
    expect(decideRoute(T, {}, null, '#/play')).toBe('play')
  })

  it('opens the results on any game load after submitting today', () => {
    for (const hash of ['', '#/', '#/play', '#/reveal']) {
      expect(decideRoute(T, played, T, hash)).toBe('reveal')
      expect(decideRoute(T, played, null, hash)).toBe('reveal')
    }
  })

  it('sends #/reveal without a submission back to the game', () => {
    expect(decideRoute(T, {}, T, '#/reveal')).toBe('play')
    expect(decideRoute(T, {}, null, '#/reveal')).toBe('landing')
  })

  it('always opens info pages as asked', () => {
    for (const r of ['stats', 'how', 'about'] as const) {
      expect(decideRoute(T, played, null, `#/${r}`)).toBe(r)
      expect(decideRoute(T, {}, null, `#/${r}`)).toBe(r)
    }
  })
})
