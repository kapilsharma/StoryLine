import { describe, it, expect, beforeEach, afterEach } from 'vitest'
import { snapshotOf } from '../replies'
import { promises as fs } from 'fs'
import { join } from 'path'
import { tmpdir } from 'os'
import { createProject } from '@main/projectService'
import { buildExportBundle, publishedPlaces } from '@main/data/exportBundle'
import type { Card, Place } from '@shared/types'
import type { ExportBoard } from '@shared/export'
import { MANUSCRIPT_ROW_ID } from '@shared/manuscript'
import {
  ensureBoardDirs,
  readBoard,
  readProject,
  writeBoard,
  writeCharacter,
  writeNote,
  writePlace,
  writeProject,
  writeTimelineUnit
} from '@main/data/repository'
import { createStaticApi, ReadOnlyError, STATIC_ROOT } from '../../src/web/staticApi'

// StoryLine#256: places on the published site. Only the places a published card
// happens in go into the bundle; the site reads them back as the app does.

const place = (id: string, name: string, icon?: string): Place => ({ id, type: 'place', name, ...(icon ? { icon } : {}) })
const card = (id: string, noteUid: string, rowId = 'aeri'): Card => ({ id, noteUid, rowId, colStart: 'ch1', colEnd: 'ch1' })

describe('publishedPlaces', () => {
  const places = [place('home', 'Home'), place('office', 'Office'), place('park', 'Park')]
  const board = (cards: Card[], notes: { uid: string; places?: string[] }[]): ExportBoard =>
    ({
      board: { id: 'b', cards },
      notes: notes.map((n) => ({ id: n.uid, uid: n.uid, title: n.uid, body: '', ...(n.places ? { places: n.places } : {}) }))
    }) as unknown as ExportBoard

  it('keeps only the places a card names, in id order', () => {
    const b = board([card('c1', 'n1'), card('c2', 'n2')], [{ uid: 'n1', places: ['office'] }, { uid: 'n2', places: ['home'] }])
    expect(publishedPlaces(places, [b]).map((p) => p.id)).toEqual(['home', 'office'])
  })

  it('leaves out a place only a manuscript card names, and a note with no card', () => {
    const b = board(
      [card('c1', 'n1', MANUSCRIPT_ROW_ID)],
      [{ uid: 'n1', places: ['home'] }, { uid: 'loose', places: ['park'] }]
    )
    expect(publishedPlaces(places, [b])).toEqual([])
  })
})

describe('the export bundle', () => {
  let base: string
  let root: string
  const options = { appVersion: '9.9.9', generatedAt: '2026-12-22T00:00:00.000Z' }

  beforeEach(async () => {
    base = await fs.mkdtemp(join(tmpdir(), 'zn-story-line-places-'))
    root = join(base, 'my-novel')
    await fs.mkdir(root)
    await createProject(root)
    await writeCharacter(root, { id: 'aeri', type: 'character', name: 'Aeri', colour: '#22c55e' })
    await writePlace(root, place('home', 'Home', '🏠'))
    await writePlace(root, place('office', 'Office'))
    await writePlace(root, place('unused', 'Unused'))
  })
  afterEach(async () => {
    await fs.rm(base, { recursive: true, force: true })
  })

  /** One card on `boardId`, in chapter 1, happening in `places`. */
  async function cardIn(boardId: string, uid: string, places: string[]): Promise<void> {
    await writeTimelineUnit(root, boardId, { id: 'ch1', label: 'Chapter 1', order: 1 })
    await writeNote(root, boardId, { id: uid, uid, title: uid, body: '', places })
    const { value: board, mtimeMs } = await readBoard(root, boardId)
    await writeBoard(root, { ...board, members: ['aeri'], cards: [...board.cards, card(`c-${uid}`, uid)] }, mtimeMs)
  }

  async function addBoard(id: string): Promise<void> {
    await ensureBoardDirs(root, id)
    const { value: main } = await readBoard(root, 'main')
    await writeBoard(root, { ...main, id, name: id, cards: [] })
    const { value: project, mtimeMs } = await readProject(root)
    await writeProject(root, { ...project, boards: [...project.boards, id] }, mtimeMs)
  }

  it('carries the places of published cards, and not the others', async () => {
    await addBoard('second')
    await cardIn('main', 'n1', ['home'])
    await cardIn('second', 'n2', ['office'])

    const bundle = await buildExportBundle(root, { ...options, boards: ['main'] })
    expect(bundle.places).toEqual([place('home', 'Home', '🏠')])
    // The card keeps its place id, so the site can show it.
    expect(bundle.boards[0].notes[0].places).toEqual(['home'])

    const both = await buildExportBundle(root, options)
    expect(both.places?.map((p) => p.id)).toEqual(['home', 'office'])
  })

  it('serves the places on the site, and refuses to change them', async () => {
    await cardIn('main', 'n1', ['home'])
    const api = createStaticApi(await buildExportBundle(root, options))
    expect((await snapshotOf(api.openProject(STATIC_ROOT))).places).toEqual([place('home', 'Home', '🏠')])
    await expect(api.savePlace(STATIC_ROOT, place('', 'New'))).rejects.toBeInstanceOf(ReadOnlyError)
    await expect(api.deletePlace(STATIC_ROOT, 'home')).rejects.toBeInstanceOf(ReadOnlyError)
  })

  it('reads a bundle made before places as having none', async () => {
    const { places: _none, ...old } = await buildExportBundle(root, options)
    expect((await snapshotOf(createStaticApi(old).openProject(STATIC_ROOT))).places).toEqual([])
  })
})
