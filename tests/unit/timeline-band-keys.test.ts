import { describe, it, expect, beforeEach, afterEach } from 'vitest'
import { promises as fs } from 'fs'
import { join } from 'path'
import { tmpdir } from 'os'
import {
  ensureBoardDirs,
  ensureProjectDirs,
  readBoard,
  readCharacter,
  readColumnGroup,
  readNote,
  readTimelineUnit,
  writeBoard,
  writeCharacter,
  writeColumnGroup,
  writeNote,
  writeTimelineUnit
} from '@main/data/repository'
import { defaultBoard } from '@main/projectService'
import { parseFrontmatter } from '@main/data/frontmatter'

/**
 * Zyx Plot's timeline band (Zyx Plot #60, #71–#75) adds keys StoryLine doesn't
 * use. Each one must survive a save by StoryLine (#249, #250).
 */

let root: string
// Characters are the project's since schema 5 (Zyx Plot #83); the rest is the board's.
const dir = (...p: string[]): string =>
  p[0] === 'characters' ? join(root, ...p) : join(root, 'boards', 'main', ...p)
const frontmatter = async (...p: string[]): Promise<Record<string, unknown>> =>
  parseFrontmatter(await fs.readFile(dir(...p), 'utf8')).data

beforeEach(async () => {
  root = await fs.mkdtemp(join(tmpdir(), 'zn-story-line-band-'))
  await ensureBoardDirs(root, 'main')
  await ensureProjectDirs(root)
})
afterEach(async () => {
  await fs.rm(root, { recursive: true, force: true })
})

describe('card placement startAt / endAt in board.json (#249)', () => {
  it('survives a load and save, and a card edited by spreading', async () => {
    const card = { id: 'c1', noteUid: 'n_1', rowId: 'eras', colStart: 'ch2', colEnd: 'ch5', startAt: 60, endAt: 30 }
    await fs.writeFile(dir('board.json'), JSON.stringify({ ...defaultBoard(), cards: [card] }, null, 2))
    const { value } = await readBoard(root, 'main')
    expect(value.cards[0]).toEqual(card)
    // As BoardGrid moves a card: `{ ...card, colStart, colEnd }`.
    await writeBoard(root, { ...value, cards: value.cards.map((c) => ({ ...c, colEnd: 'ch6' })) })
    const saved = JSON.parse(await fs.readFile(dir('board.json'), 'utf8')) as { cards: Record<string, unknown>[] }
    expect(saved.cards[0]).toMatchObject({ startAt: 60, endAt: 30, colEnd: 'ch6' })
  })
})

describe('column date / end (#250)', () => {
  it('on a timeline unit, survives a save of the unit as read', async () => {
    await fs.writeFile(dir('timeline', 'ch1.md'), '---\nid: ch1\nlabel: Chapter 1\norder: 1\ndate: 85000 BC\nend: ~84000 BC\n---\nBody.\n')
    const { value } = await readTimelineUnit(root, 'main', 'ch1')
    await writeTimelineUnit(root, 'main', { ...value, label: 'Renamed' })
    expect(await frontmatter('timeline', 'ch1.md')).toMatchObject({ label: 'Renamed', date: '85000 BC', end: '~84000 BC' })
  })

  it('on a column group, survives a save of a group built fresh by the form', async () => {
    await fs.writeFile(dir('colgroups', 'act-1.md'), '---\nid: act-1\ntype: colgroup\nlabel: Act 1\norder: 1\ndate: "1893"\nend: "1897"\n---\n')
    const { value } = await readColumnGroup(root, 'main', 'act-1')
    expect(value.extra).toMatchObject({ date: '1893', end: '1897' })
    await writeColumnGroup(root, 'main', { id: 'act-1', type: 'colgroup', label: 'Act One', order: 1 })
    expect(await frontmatter('colgroups', 'act-1.md')).toMatchObject({ label: 'Act One', date: '1893', end: '1897' })
  })
})

describe('note dependsOn (#250)', () => {
  it('keeps the list of wiki links, written as Zyx Plot writes it', async () => {
    const text =
      '---\nuid: n_1\ntitle: The siege\ndependsOn:\n  - "[[boards/main/notes/the-war-begins|The war begins]]"\n  - "[[Elsewhere]]"\n---\nBody.\n'
    await fs.writeFile(dir('notes', 'the-siege.md'), text)
    const { value } = await readNote(root, 'main', 'the-siege')
    await writeNote(root, 'main', { ...value, title: 'The long siege' })
    const after = await fs.readFile(dir('notes', 'the-siege.md'), 'utf8')
    expect(parseFrontmatter(after).data).toMatchObject({
      title: 'The long siege',
      dependsOn: ['[[boards/main/notes/the-war-begins|The war begins]]', '[[Elsewhere]]']
    })
    expect(parseFrontmatter(after).body).toBe(parseFrontmatter(text).body)
  })
})

describe('calendar row (#250, Zyx Plot #60)', () => {
  it('keeps calendarRow: true on a plot row, as a boolean', async () => {
    await fs.writeFile(dir('characters', 'eras.md'), '---\nid: eras\ntype: character\nname: Eras\ncolour: "#888888"\nrowKind: plot\ncalendarRow: true\n---\n')
    const { value } = await readCharacter(root, 'eras')
    await writeCharacter(root, { ...value, name: 'Ages' })
    expect(await frontmatter('characters', 'eras.md')).toMatchObject({ name: 'Ages', rowKind: 'plot', calendarRow: true })
  })
})
