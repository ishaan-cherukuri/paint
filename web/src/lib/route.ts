/**
 * Which screen a URL opens. Pure, so the daily flow is testable:
 * - info pages (#/how, #/about, #/stats) always open as asked;
 * - once today's puzzle is submitted, the game entry (and #/reveal) opens the results;
 * - #/reveal without a submission falls back to the game;
 * - the first visit of the (Eastern Time) day opens the landing screen, later loads go
 *   straight to play, where the autosaved painting is restored.
 */
import type { History } from './save.ts'

export type Route = 'landing' | 'play' | 'reveal' | 'stats' | 'how' | 'about'

export function decideRoute(today: string, history: History, landingSeen: string | null, hash: string): Route {
  const h = hash.replace(/^#\/?/, '')
  if (h === 'stats' || h === 'how' || h === 'about') return h
  if (history[today]) return 'reveal'
  if (h === 'play') return 'play'
  return landingSeen === today ? 'play' : 'landing'
}
