import { describe, expect, it } from 'vitest'
import { decideRoute } from './route.ts'

const T = '2026-12-23'

describe('decideRoute', () => {
  it('shows the landing on the first visit of the day', () => {
    expect(decideRoute(T, false, null, '')).toBe('landing')
    expect(decideRoute(T, false, '2026-12-22', '#/')).toBe('landing')
  })

  it('goes straight to play (resuming the dive) once the landing was seen today', () => {
    expect(decideRoute(T, false, T, '')).toBe('play')
    expect(decideRoute(T, false, T, '#/')).toBe('play')
  })

  it('opens play when asked for it (the landing Play button)', () => {
    expect(decideRoute(T, false, null, '#/play')).toBe('play')
  })

  it('opens the results on any game load once today’s dive is finished', () => {
    for (const hash of ['', '#/', '#/play', '#/results', '#/reveal']) {
      expect(decideRoute(T, true, T, hash)).toBe('results')
      expect(decideRoute(T, true, null, hash)).toBe('results')
    }
  })

  it('sends #/results without a finished dive back to the game', () => {
    expect(decideRoute(T, false, T, '#/results')).toBe('play')
    expect(decideRoute(T, false, null, '#/results')).toBe('landing')
  })

  it('always opens info pages as asked', () => {
    for (const r of ['stats', 'how', 'about'] as const) {
      expect(decideRoute(T, true, null, `#/${r}`)).toBe(r)
      expect(decideRoute(T, false, null, `#/${r}`)).toBe(r)
    }
  })
})
