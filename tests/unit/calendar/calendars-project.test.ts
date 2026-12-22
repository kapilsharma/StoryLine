import { describe, it, expect, beforeEach, afterEach } from 'vitest'
import { promises as fs } from 'fs'
import { join } from 'path'
import { tmpdir } from 'os'
import { snapshotOf } from '../../replies'
import { createProject, loadSnapshot } from '@main/projectService'
import { buildExportBundle } from '@main/data/exportBundle'
import { readNote, writeNote } from '@main/data/repository'
import { classify } from '@main/data/watcher'
import { planReload } from '@shared/patch'
import type { Calendar } from '@shared/calendar/calendars'
import { createStaticApi, STATIC_ROOT } from '../../../src/web/staticApi'

// StoryLine#257, step 1: the project's calendars.json (Zyx Plot #58) and a card's
// date (Zyx Plot #59) reach the snapshot and the published site.

const CR: Calendar = { name: 'Council Reckoning', short: 'CR', start: '6000 BC', yearLength: 1 }
const ST: Calendar = { name: 'Secundus Turns', short: 'ST', start: '60000 BC', yearLength: 40 }

let base: string
let root: string
const options = { appVersion: '9.9.9', generatedAt: '2026-12-22T00:00:00.000Z' }
const writeCalendars = (text: string): Promise<void> => fs.writeFile(join(root, 'calendars.json'), text)

beforeEach(async () => {
  base = await fs.mkdtemp(join(tmpdir(), 'zn-story-line-calendars-'))
  root = join(base, 'novel')
  await fs.mkdir(root)
  await createProject(root)
})
afterEach(async () => {
  await fs.rm(base, { recursive: true, force: true })
})

describe('calendars.json in the snapshot', () => {
  it('leaves the snapshot as before when there is no file', async () => {
    expect('calendars' in (await loadSnapshot(root))).toBe(false)
  })

  it('reads the calendars, in the file’s order', async () => {
    await writeCalendars(JSON.stringify({ calendars: [CR, ST] }, null, 2))
    expect((await loadSnapshot(root)).calendars).toEqual([CR, ST])
  })

  it('falls back to Gregorian only when the file is broken, as Zyx Plot does', async () => {
    await writeCalendars('{ not json')
    expect((await loadSnapshot(root)).calendars).toBeUndefined()
  })

  it('reloads the whole project when calendars.json changes', async () => {
    const change = classify('calendars.json', 'change')
    expect(change).toEqual({ kind: 'calendars', id: 'calendars', type: 'change' })
    expect(planReload(await loadSnapshot(root), [change!])).toEqual({ mode: 'full' })
  })
})

describe('calendars on the published site', () => {
  it('carries the calendars in the bundle, and the site reads them back', async () => {
    await writeCalendars(JSON.stringify({ calendars: [CR, ST] }))
    const bundle = await buildExportBundle(root, options)
    expect(bundle.calendars).toEqual([CR, ST])
    expect((await snapshotOf(createStaticApi(bundle).openProject(STATIC_ROOT))).calendars).toEqual([CR, ST])
  })

  it('has none without a file, nor in a bundle made before calendars', async () => {
    const bundle = await buildExportBundle(root, options)
    expect(bundle.calendars).toBeUndefined()
    expect((await snapshotOf(createStaticApi(bundle).openProject(STATIC_ROOT))).calendars).toBeUndefined()
  })
})

describe('a card’s date', () => {
  it('is read as text, and written back exactly, in Zyx Plot’s order', async () => {
    const path = join(root, 'boards', 'main', 'notes', 'the-war.md')
    const text = '---\nuid: n_war\ntitle: The war\ndate: 85000 BC\nend: ~84990 BC\nmood: grim\n---\nIt begins.\n'
    await fs.writeFile(path, text)
    const { value: note } = await readNote(root, 'main', 'the-war')
    expect([note.date, note.end]).toEqual(['85000 BC', '~84990 BC'])
    expect(note.extra).toEqual({ mood: 'grim' })
    await writeNote(root, 'main', note)
    expect((await fs.readFile(path, 'utf8')).replace(/\r\n/g, '\n')).toBe(text)
  })

  it('goes to the published site with the card', async () => {
    await writeNote(root, 'main', { id: 'dawn', uid: 'n_dawn', title: 'Dawn', body: '', date: '1875-06', end: '1876' })
    const bundle = await buildExportBundle(root, options)
    expect(bundle.boards[0].notes.find((n) => n.id === 'dawn')).toMatchObject({ date: '1875-06', end: '1876' })
  })
})
