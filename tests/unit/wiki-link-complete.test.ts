import { describe, it, expect } from 'vitest'
import { completeWikiLink, matchNotes, wikiLinkQuery } from '@renderer/lib/wikiLinkComplete'

/**
 * `[[` autocomplete (Issue #219). Cases mark the caret with `^` — not the `|`
 * the toolbar tests use, since a wiki-link label is written after a `|`.
 */
function at(marked: string): [string, number] {
  return [marked.replace('^', ''), marked.indexOf('^')]
}

const notes = [
  { id: 'ferry-scene', title: 'The ferry' },
  { id: 'arrival', title: 'Arrival at dawn' },
  { id: 'dawn-chorus', title: 'Birds' },
  { id: 'storm', title: 'Storm | night' }
]

describe('wikiLinkQuery', () => {
  it('opens on [[ with an empty query', () => {
    expect(wikiLinkQuery(...at('see [[^'))).toEqual({ start: 4, query: '' })
  })

  it('carries what has been typed since', () => {
    expect(wikiLinkQuery(...at('see [[the fe^'))).toEqual({ start: 4, query: 'the fe' })
  })

  it('is closed outside a link', () => {
    expect(wikiLinkQuery(...at('plain text^'))).toBeNull()
    expect(wikiLinkQuery(...at('one [ bracket^'))).toBeNull()
  })

  it('is closed once the link is finished, labelled or broken across lines', () => {
    expect(wikiLinkQuery(...at('[[ferry-scene]] and^'))).toBeNull()
    expect(wikiLinkQuery(...at('[[ferry-scene|The f^'))).toBeNull()
    expect(wikiLinkQuery(...at('[[ferry\nscene^'))).toBeNull()
  })

  it('follows the latest [[ when there are several', () => {
    expect(wikiLinkQuery(...at('[[a]] then [[b^'))).toEqual({ start: 11, query: 'b' })
  })
})

describe('matchNotes', () => {
  it('lists everything for an empty query, up to the limit', () => {
    expect(matchNotes(notes, '')).toEqual(notes)
    expect(matchNotes(notes, '', 2)).toEqual(notes.slice(0, 2))
  })

  it('matches title or file name, ignoring case', () => {
    expect(matchNotes(notes, 'FERRY').map((n) => n.id)).toEqual(['ferry-scene'])
    expect(matchNotes(notes, 'birds').map((n) => n.id)).toEqual(['dawn-chorus'])
  })

  it('ranks prefix matches ahead of matches inside', () => {
    // "dawn" starts dawn-chorus's id but sits inside "Arrival at dawn".
    expect(matchNotes(notes, 'dawn').map((n) => n.id)).toEqual(['dawn-chorus', 'arrival'])
  })

  it('finds nothing for a query nothing contains', () => {
    expect(matchNotes(notes, 'zebra')).toEqual([])
  })
})

describe('completeWikiLink', () => {
  const complete = (marked: string, note: { id: string; title: string }): string => {
    const [text, caret] = at(marked)
    const q = wikiLinkQuery(text, caret)!
    const r = completeWikiLink(text, caret, q, note)
    return r.text.slice(0, r.start) + '^' + r.text.slice(r.start)
  }

  it('writes the file name with the title as label, caret after', () => {
    expect(complete('see [[fer^ now', notes[0])).toBe('see [[ferry-scene|The ferry]]^ now')
  })

  it('absorbs a ]] that is already there', () => {
    expect(complete('see [[fer^]] now', notes[0])).toBe('see [[ferry-scene|The ferry]]^ now')
  })

  it('leaves the label out when it adds nothing or would break the link', () => {
    expect(complete('[[^', { id: 'storm', title: 'storm' })).toBe('[[storm]]^')
    expect(complete('[[^', { id: 'blank', title: '  ' })).toBe('[[blank]]^')
    expect(complete('[[^', notes[3])).toBe('[[storm]]^')
  })
})
