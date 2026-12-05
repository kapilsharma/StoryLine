/**
 * `[[` autocomplete for wiki-links (Issue #219).
 *
 * A wiki-link's target is a note's filename stem (see `markdown.ts`), which
 * nobody remembers. Typing `[[` offers the board's cards by title instead and
 * writes the stem for you. Everything here is pure over the textarea's text and
 * caret, so the rules — when the list is open, what it matches, what gets
 * written — are testable without a DOM; `useWikiLinkComplete` does the wiring.
 */

import type { MdSelection } from './mdFormat'

/** An unclosed `[[` before the caret, and what has been typed after it. */
export interface WikiLinkQuery {
  /** Offset of the first `[`. */
  start: number
  query: string
}

/** The fields autocomplete needs from a note. */
export interface LinkableNote {
  id: string
  title: string
}

/**
 * The link being typed at `caret`, or null when the caret is not in one.
 *
 * Open from `[[` until the link is closed or abandoned: a `]`, a `|` (the label
 * is being written by hand) or a line break ends it, because a wiki-link never
 * spans those.
 */
export function wikiLinkQuery(text: string, caret: number): WikiLinkQuery | null {
  const before = text.slice(0, caret)
  const start = before.lastIndexOf('[[')
  if (start < 0) return null
  const query = before.slice(start + 2)
  if (/[\]|\n]/.test(query)) return null
  return { start, query }
}

/**
 * Notes matching `query` on title or file name, case-insensitively: those that
 * start with it first, then those that merely contain it, each in board order.
 * An empty query lists every note.
 */
export function matchNotes<T extends LinkableNote>(
  notes: readonly T[],
  query: string,
  limit = 8
): T[] {
  const q = query.trim().toLowerCase()
  if (!q) return notes.slice(0, limit)
  const starts: T[] = []
  const contains: T[] = []
  for (const n of notes) {
    const title = n.title.toLowerCase()
    const id = n.id.toLowerCase()
    if (title.startsWith(q) || id.startsWith(q)) starts.push(n)
    else if (title.includes(q) || id.includes(q)) contains.push(n)
  }
  return [...starts, ...contains].slice(0, limit)
}

/**
 * Replace the `[[query` at `at` with a finished link to `note`, caret after it.
 *
 * Written as `[[id|Title]]` so the source reads like the preview. The label is
 * dropped when it would add nothing (same as the id) or could not be written (a
 * `]`, `|` or line break would end the link early). A `]]` already after the
 * caret — the editor or the writer closed it ahead of time — is absorbed rather
 * than doubled.
 */
export function completeWikiLink(
  text: string,
  caret: number,
  at: WikiLinkQuery,
  note: LinkableNote
): MdSelection {
  const title = note.title.trim()
  const label = title && title !== note.id && !/[\]|\n]/.test(title) ? `|${title}` : ''
  const link = `[[${note.id}${label}]]`
  const rest = text.slice(caret)
  const tail = rest.startsWith(']]') ? rest.slice(2) : rest
  const next = text.slice(0, at.start) + link + tail
  const end = at.start + link.length
  return { text: next, start: end, end }
}
