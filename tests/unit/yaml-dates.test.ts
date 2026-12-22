import { describe, it, expect, beforeEach, afterEach } from 'vitest'
import { promises as fs } from 'fs'
import { join } from 'path'
import { tmpdir } from 'os'
import {
  ensureBoardDirs,
  ensureProjectDirs,
  readCharacter,
  readNote,
  readTimelineUnit,
  writeCharacter,
  writeNote,
  writeTimelineUnit
} from '@main/data/repository'
import { parseFrontmatter } from '@main/data/frontmatter'

/**
 * Dates in frontmatter read as text, as in Obsidian and Zyx Plot (#251). Zyx Plot
 * writes them unquoted (`created: 2026-12-01`), which StoryLine used to read as
 * a Date: a save then deleted `created` and rewrote other dates as timestamps.
 */

let root: string
// Characters are the project's since schema 5 (Zyx Plot #83); the rest is the board's.
const dir = (...p: string[]): string =>
  p[0] === 'characters' ? join(root, ...p) : join(root, 'boards', 'main', ...p)
const data = async (...p: string[]): Promise<Record<string, unknown>> =>
  parseFrontmatter(await fs.readFile(dir(...p), 'utf8')).data

beforeEach(async () => {
  root = await fs.mkdtemp(join(tmpdir(), 'zn-story-line-yaml-'))
  await ensureBoardDirs(root, 'main')
  await ensureProjectDirs(root)
})
afterEach(async () => {
  await fs.rm(root, { recursive: true, force: true })
})

describe('reading YAML as Obsidian does (#251)', () => {
  it('reads unquoted dates as text; numbers, true/false and lists as before', () => {
    const { data: d } = parseFrontmatter(
      '---\nsince: 1984-06-12\nwhen: 2026-12-01T10:00:00Z\nheight: 180\nalive: true\naliases:\n  - Kay\nbc: 85000 BC\n---\n'
    )
    expect(d).toEqual({
      since: '1984-06-12',
      when: '2026-12-01T10:00:00Z',
      height: 180,
      alive: true,
      aliases: ['Kay'],
      bc: '85000 BC'
    })
  })

  it('a note keeps created, card dates and the author\'s own dates through a save', async () => {
    await fs.writeFile(
      dir('notes', 'n.md'),
      '---\nuid: n_1\ntitle: T\ncreated: 2026-12-01\ndate: 1875-06-01\nend: 1876\npublished: 2026-12-01T10:00:00Z\n---\nBody\n'
    )
    const { value } = await readNote(root, 'main', 'n')
    expect(value.created).toBe('2026-12-01')
    await writeNote(root, 'main', { ...value, title: 'Renamed' })
    expect(await data('notes', 'n.md')).toEqual({
      uid: 'n_1',
      title: 'Renamed',
      created: '2026-12-01',
      date: '1875-06-01',
      // A card date is text since StoryLine#257, quoted when saved, as Zyx Plot writes it
      // (Zyx Plot #93, "Design - Month and day dates" §5). The year itself is kept.
      end: '1876',
      published: '2026-12-01T10:00:00Z'
    })
  })

  it('a column keeps its date / end through a save', async () => {
    await fs.writeFile(dir('timeline', 'ch1.md'), '---\nid: ch1\nlabel: Chapter 1\norder: 1\ndate: 1893-05-03\nend: 1893-11-06\n---\n')
    const { value } = await readTimelineUnit(root, 'main', 'ch1')
    await writeTimelineUnit(root, 'main', value)
    expect(await data('timeline', 'ch1.md')).toMatchObject({ date: '1893-05-03', end: '1893-11-06' })
  })

  it('a character keeps an unquoted birthday, and a date custom field', async () => {
    await fs.writeFile(
      dir('characters', 'k.md'),
      '---\nid: k\ntype: character\nname: K\ncolour: "#888888"\nbirthday: 1984-06-12\nmet: 1999-01-02\n---\n'
    )
    const { value } = await readCharacter(root, 'k')
    expect(value.birthday).toBe('1984-06-12')
    await writeCharacter(root, value)
    expect(await data('characters', 'k.md')).toMatchObject({ birthday: '1984-06-12', met: '1999-01-02' })
  })
})
