/** Fetches dives.json and term files (pipeline/SCHEMA.md), each term once per session. */
import { decodePuzzle, type DecodedPuzzle, type DivesJSON, type TermJSON } from './puzzle.ts'

const BASE = import.meta.env.BASE_URL

async function getJSON<T>(path: string): Promise<T> {
  const res = await fetch(`${BASE}${path}`)
  if (!res.ok) throw new Error(`${path}: HTTP ${res.status}`)
  return (await res.json()) as T
}

export const loadDives = () => getJSON<DivesJSON>('dives.json')

const terms = new Map<string, Promise<DecodedPuzzle>>()

/** The decoded term; also used to prefetch the next prompt. A failed fetch is retried next call. */
export function loadTerm(id: string): Promise<DecodedPuzzle> {
  let p = terms.get(id)
  if (!p) {
    p = getJSON<TermJSON>(`terms/${encodeURIComponent(id)}.json`).then(decodePuzzle)
    p.catch(() => terms.delete(id))
    terms.set(id, p)
  }
  return p
}
