import { describe, expect, it } from 'vitest'
import type { BoardData } from '@shared/ipc'
import { findHeading } from '@shared/deepLink'
import { markBrokenWikiLinks, renderMarkdown } from '../../src/renderer/src/lib/markdown'
import {
  markBrokenZyxLinks,
  markdownHeadings,
  projectFolder,
  resolveZyx,
  zyxLabel,
  zyxTarget
} from '../../src/renderer/src/lib/zyxLinks'

/** Zyx Plot links in notes (#244): recognised, labelled, marked broken, resolved. */

const actOne = {
  board: {
    id: 'b1',
    name: 'Act One',
    cards: [{ id: 'c1', noteUid: 'n_1', rowId: 'ana', colStart: 'ch1', colEnd: 'ch1' }],
    hiddenRows: [],
    hiddenCols: [],
    presets: []
  },
  notes: [{ id: 'the-arrival', uid: 'n_1', title: 'The Arrival' }],
  characters: [{ id: 'ana', type: 'character', name: 'Ana', colour: '#000' }],
  timeline: [{ id: 'ch1', label: 'Chapter 1', order: 0 }],
  colGroups: [{ id: 'p1', type: 'colgroup', label: 'Part One', order: 1 }],
  views: [],
  problems: []
} as unknown as BoardData
const boards = [actOne]

describe('telling a Zyx Plot link from a note link', () => {
  it('takes a target whose file ends in .zyxp, with or without folders', () => {
    expect(zyxTarget('Thettana.zyxp#Act One#card:The Arrival')).toEqual({ project: 'Thettana', subpath: '#Act One#card:The Arrival' })
    expect(zyxTarget('Novels/Thettana.ZYXP#Act One')).toEqual({ project: 'Thettana', subpath: '#Act One' })
    expect(zyxTarget('Thettana.zyxp')).toEqual({ project: 'Thettana', subpath: '' })
  })

  it('leaves note links alone', () => {
    expect(zyxTarget('the-arrival')).toBeNull()
    expect(zyxTarget('the-arrival#Aftermath')).toBeNull()
    expect(zyxTarget('notes.zyxp.md')).toBeNull()
  })

  it('labels a link by its last part, never the raw text', () => {
    const label = (t: string): string => zyxLabel(zyxTarget(t)!)
    expect(label('Thettana.zyxp#Act One#card:The Arrival#Part#Aftermath')).toBe('Aftermath')
    expect(label('Thettana.zyxp#Act One#card:The Arrival')).toBe('The Arrival')
    expect(label('Thettana.zyxp#Act One')).toBe('Act One')
    expect(label('Thettana.zyxp')).toBe('Thettana')
  })
})

describe('rendering and marking', () => {
  const html = (md: string, folder: string | null = 'Thettana'): string =>
    markBrokenZyxLinks(markBrokenWikiLinks(renderMarkdown(md), new Set(['the-arrival'])), boards, folder)

  it('renders a live link with its label, and leaves note links as they were', () => {
    const out = html('See [[Thettana.zyxp#Act One#card:The Arrival|the arrival]] and [[the-arrival]].')
    expect(out).toContain('<a href="#" class="wikilink zyx-link" data-zyx-project="Thettana" data-zyx-link="#Act One#card:The Arrival">the arrival</a>')
    expect(out).toContain('<a href="#" class="wikilink" data-note-id="the-arrival">the-arrival</a>')
    expect(out).not.toContain('broken')
  })

  it('marks broken: an item or board that is not here, or another project', () => {
    expect(html('[[Thettana.zyxp#Act One#card:Nowhere]]')).toContain('class="wikilink zyx-link broken"')
    expect(html('[[Thettana.zyxp#Act Nine]]')).toContain('class="wikilink zyx-link broken"')
    expect(html('[[Other.zyxp#Act One]]')).toContain('class="wikilink zyx-link broken"')
  })

  it('cannot tell another project on an old published site, so judges by what it names', () => {
    expect(html('[[Other.zyxp#Act One]]', null)).not.toContain('broken')
  })
})

describe('resolving (#244)', () => {
  const go = (t: string) => resolveZyx(zyxTarget(t)!, boards, 'thettana')

  it('finds a card, chapter, group and character, with the heading', () => {
    const card = go('Thettana.zyxp#Act One#The Arrival#Aftermath')
    expect(card.ok && card.resolved).toMatchObject({ boardId: 'b1', item: { kind: 'card', noteId: 'the-arrival' }, heading: 'Aftermath' })
    const ch = go('Thettana.zyxp#Act One#chapter:Chapter 1')
    expect(ch.ok && ch.resolved.item).toMatchObject({ kind: 'column', id: 'ch1' })
    const group = go('Thettana.zyxp#Act One#chapter:Part One')
    expect(group.ok && group.resolved.item).toMatchObject({ kind: 'colgroup', id: 'p1' })
    const ana = go('Thettana.zyxp#act one#character:ana')
    expect(ana.ok && ana.resolved.item).toMatchObject({ kind: 'character', id: 'ana' })
  })

  it('takes the link file alone as the project', () => {
    const r = go('Thettana.zyxp')
    expect(r.ok && r.resolved).toMatchObject({ boardId: null, item: null })
  })

  it('reads the project folder from a root path, and not from a published root', () => {
    expect(projectFolder('C:\\Users\\me\\Novels\\Thettana')).toBe('Thettana')
    expect(projectFolder('/home/me/Thettana/')).toBe('Thettana')
    expect(projectFolder('/')).toBeNull()
    expect(projectFolder(undefined)).toBeNull()
  })
})

describe('headings in a note, for the editor to jump to', () => {
  const md = '# Scene\n\nText\n\n## Notes\n\n```\n## not a heading\n```\n\n# Aftermath\n\n## Notes ##\n\n### C#\n'

  it('lists ATX headings outside code, with where each line starts', () => {
    const hs = markdownHeadings(md)
    expect(hs.map((h) => [h.level, h.text])).toEqual([
      [1, 'Scene'],
      [2, 'Notes'],
      [1, 'Aftermath'],
      [2, 'Notes'],
      [3, 'C#']
    ])
    expect(md.slice(hs[2].offset).startsWith('# Aftermath')).toBe(true)
  })

  it('finds a nested heading as Zyx Plot does', () => {
    const hs = markdownHeadings(md)
    expect(findHeading(hs, 'Aftermath#Notes')).toBe(3)
    expect(findHeading(hs, 'Notes')).toBe(1)
  })
})
