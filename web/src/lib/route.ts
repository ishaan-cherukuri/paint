/**
 * Which screen a URL opens. Pure, so the daily flow is testable:
 * - info pages (#/how, #/about, #/stats) always open as asked;
 * - once today's dive is finished, the game entry (and #/results) opens the results;
 * - #/results without a finished dive falls back to the game;
 * - the first visit of the (Eastern Time) day opens the landing screen, later loads go
 *   straight to play, where the dive in progress resumes.
 */
export type Route = 'landing' | 'play' | 'results' | 'stats' | 'how' | 'about'

export function decideRoute(today: string, finishedToday: boolean, landingSeen: string | null, hash: string): Route {
  const h = hash.replace(/^#\/?/, '')
  if (h === 'stats' || h === 'how' || h === 'about') return h
  if (finishedToday) return 'results'
  if (h === 'play') return 'play'
  return landingSeen === today ? 'play' : 'landing'
}
