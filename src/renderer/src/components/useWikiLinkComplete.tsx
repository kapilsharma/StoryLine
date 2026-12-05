import { useMemo, useRef, useState, type KeyboardEvent } from 'react'
import { useStore } from '../store'
import type { MdSelection } from '../lib/mdFormat'
import {
  completeWikiLink,
  matchNotes,
  wikiLinkQuery,
  type LinkableNote,
  type WikiLinkQuery
} from '../lib/wikiLinkComplete'

interface Options {
  /** The note being edited, left out of the list — a link to itself goes nowhere. */
  selfId?: string
  /** Write a finished edit back to the textarea, caret included. */
  apply: (next: MdSelection) => void
}

interface WikiLinkComplete {
  /** Call after every change and caret move, with the textarea. */
  track: (el: HTMLTextAreaElement) => void
  /**
   * Call first in the textarea's keydown. True when the key drove the list, in
   * which case the caller must not act on it too.
   */
  onKeyDown: (e: KeyboardEvent<HTMLTextAreaElement>) => boolean
  /** Hide the list — for the textarea's blur. */
  close: () => void
  /** The list itself, or null while no link is being typed. */
  menu: JSX.Element | null
}

interface Open {
  at: WikiLinkQuery
  caret: number
  text: string
  /** Viewport position of the caret's line bottom, for the fixed-position list. */
  left: number
  top: number
}

/**
 * `[[` autocomplete over this board's cards (Issue #219), shared by the
 * fullscreen editor and the side panel's block editor so the two cannot drift.
 * The rules live in `lib/wikiLinkComplete`; this is the keyboard, mouse and
 * placement.
 */
export function useWikiLinkComplete({ selfId, apply }: Options): WikiLinkComplete {
  const { activeBoard } = useStore()
  const [open, setOpen] = useState<Open | null>(null)
  const [active, setActive] = useState(0)
  // Escape hides the list for *this* link only; typing a fresh `[[` brings it back.
  const [dismissed, setDismissed] = useState<number | null>(null)
  // The text a pick just replaced. React can fire `onSelect` in the same keydown
  // as the Enter that picked, before the new text renders; tracking that stale
  // value would reopen the list on the query just completed.
  const replaced = useRef<string | null>(null)

  const notes = useMemo<LinkableNote[]>(
    () => (activeBoard?.notes ?? []).filter((n) => n.id !== selfId),
    [activeBoard, selfId]
  )
  const matches = useMemo(() => (open ? matchNotes(notes, open.at.query) : []), [open, notes])
  const showing = open !== null && open.at.start !== dismissed

  const track = (el: HTMLTextAreaElement): void => {
    if (el.value === replaced.current) return
    replaced.current = null
    const caret = el.selectionEnd
    const at = el.selectionStart === caret ? wikiLinkQuery(el.value, caret) : null
    if (!at) {
      setOpen(null)
      setDismissed(null)
      return
    }
    if (open?.at.query !== at.query || open.at.start !== at.start) setActive(0)
    setOpen({ at, caret, text: el.value, ...caretPoint(el, at.start) })
  }

  const pick = (note: LinkableNote): void => {
    if (!open) return
    setOpen(null)
    replaced.current = open.text
    apply(completeWikiLink(open.text, open.caret, open.at, note))
  }

  const onKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>): boolean => {
    if (!showing || !open) return false
    if (e.key === 'Escape') {
      // Not the panel's Escape, nor the block editor's: just the list's.
      e.preventDefault()
      e.stopPropagation()
      setDismissed(open.at.start)
      return true
    }
    if (matches.length === 0) return false
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault()
      const step = e.key === 'ArrowDown' ? 1 : -1
      setActive((i) => (i + step + matches.length) % matches.length)
      return true
    }
    if ((e.key === 'Enter' || e.key === 'Tab') && !e.shiftKey && !e.ctrlKey && !e.metaKey) {
      e.preventDefault()
      pick(matches[Math.min(active, matches.length - 1)])
      return true
    }
    return false
  }

  const menu = showing && open ? (
    <div
      className="context-menu wikilink-menu"
      role="listbox"
      aria-label="Link to a card"
      style={{ left: open.left, top: open.top }}
    >
      {matches.length === 0 ? (
        <button disabled>No card matches “{open.at.query}”</button>
      ) : (
        matches.map((n, i) => (
          <button
            key={n.id}
            role="option"
            aria-selected={i === active}
            className={i === active ? 'active' : undefined}
            // Keep focus (and the caret) in the textarea.
            onMouseDown={(e) => e.preventDefault()}
            onMouseEnter={() => setActive(i)}
            onClick={() => pick(n)}
          >
            <span className="wikilink-menu-title">{n.title || n.id}</span>
            <span className="muted small">{n.id}</span>
          </button>
        ))
      )}
    </div>
  ) : null

  return { track, onKeyDown, close: () => setOpen(null), menu }
}

/**
 * Where `offset` sits on screen inside a textarea — just below its line.
 *
 * Textareas expose no caret geometry, so this lays the text out in an invisible
 * copy with the same box and font and measures a marker at the offset: the usual
 * trick, and cheap at the size of a note. Falls back to the textarea's own
 * corner where layout is unavailable (jsdom).
 */
function caretPoint(el: HTMLTextAreaElement, offset: number): { left: number; top: number } {
  const box = el.getBoundingClientRect()
  const style = window.getComputedStyle(el)
  const mirror = document.createElement('div')
  for (const prop of MIRRORED) mirror.style.setProperty(prop, style.getPropertyValue(prop))
  Object.assign(mirror.style, {
    position: 'absolute',
    visibility: 'hidden',
    whiteSpace: 'pre-wrap',
    overflowWrap: 'break-word',
    top: '0',
    left: '-9999px'
  })
  mirror.textContent = el.value.slice(0, offset)
  const marker = document.createElement('span')
  marker.textContent = '​'
  mirror.appendChild(marker)
  document.body.appendChild(mirror)
  const lineHeight = marker.offsetHeight || parseFloat(style.lineHeight) || 18
  const left = box.left + marker.offsetLeft - el.scrollLeft
  const top = box.top + marker.offsetTop - el.scrollTop + lineHeight
  mirror.remove()
  // Keep the list inside the window when the caret is near its right edge.
  return { left: Math.max(0, Math.min(left, window.innerWidth - 280)), top }
}

const MIRRORED = [
  'box-sizing',
  'width',
  'padding-top',
  'padding-right',
  'padding-bottom',
  'padding-left',
  'border-top-width',
  'border-right-width',
  'border-bottom-width',
  'border-left-width',
  'font-family',
  'font-size',
  'font-weight',
  'font-style',
  'letter-spacing',
  'line-height',
  'tab-size',
  'text-indent',
  'text-transform',
  'word-spacing'
]
