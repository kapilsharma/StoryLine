import { describe, it, expect, beforeEach, afterEach } from 'vitest'
import { snapshotOf } from '../replies'
import { promises as fs } from 'fs'
import { join } from 'path'
import { tmpdir } from 'os'
import { entityBodyKey, EXPORT_FORMAT_VERSION } from '@shared/export'
import { DEFAULT_SETTINGS } from '@shared/config'
import { createProject } from '@main/projectService'
import {
  applyThemeToHtml,
  buildExportBundle,
  copyExportAssets,
  publishedCharacters,
  UnknownBoardError
} from '@main/data/exportBundle'
import { defaultView, type Board, type Character, type View } from '@shared/types'
import {
  ensureBoardDirs,
  readBoard,
  readProject,
  writeBoard,
  writeCharacter,
  writeColumnGroup,
  writeEntityBody,
  writeNote,
  writeProject,
  writeTimelineUnit,
  writeAsset,
  writeView
} from '@main/data/repository'
import { ASSETS_DIR, staticAssetResolver } from '@shared/assets'
import { createStaticApi, STATIC_ROOT } from '../../src/web/staticApi'

let base: string
let root: string

/** A 1×1 PNG as base64, for the asset tests. */
const PNG_B64 =
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg=='

beforeEach(async () => {
  base = await fs.mkdtemp(join(tmpdir(), 'zn-story-line-export-'))
  root = join(base, 'my-novel')
  await fs.mkdir(root)
  await createProject(root)
})
afterEach(async () => {
  await fs.rm(base, { recursive: true, force: true })
})

const options = { appVersion: '9.9.9', generatedAt: '2026-08-10T00:00:00.000Z' }

/** Populate the scaffolded `main` board with one of each entity. */
async function seedMain(): Promise<void> {
  await writeCharacter(root, {
    id: 'aeri',
    type: 'character',
    name: 'Aeri',
    colour: '#22c55e'
  })
  await writeTimelineUnit(root, 'main', { id: 'ch1', label: 'Chapter 1', order: 1 })
  await writeNote(root, 'main', {
    id: 'the-discovery',
    uid: 'n_abc12345',
    title: 'The discovery',
    body: '\nAeri finds the fault in the numbers.\n'
  })
  await writeEntityBody(root, 'main', 'character', 'aeri', '\n## Notes\n\nQuiet, precise.\n')
  await writeEntityBody(root, 'main', 'timeline', 'ch1', '\n## Notes\n\nOpens on the observatory.\n')
  await setMembers('main', ['aeri'])
}

/** Which of the project's characters are rows on a board (schema 5, Zyx Plot #83). */
async function setMembers(boardId: string, members: string[]): Promise<void> {
  const { value: board, mtimeMs } = await readBoard(root, boardId)
  await writeBoard(root, { ...board, members }, mtimeMs)
}

const person = (id: string, extra: Partial<Character> = {}): Character => ({
  id,
  type: 'character',
  name: id,
  colour: '#888888',
  ...extra
})

/** Add a second board so board selection can be exercised. */
async function addBoard(id: string, name: string): Promise<void> {
  await ensureBoardDirs(root, id)
  await writeBoard(root, {
    id,
    name,
    cards: [],
    hiddenRows: [],
    hiddenCols: [],
    presets: [],
    rowOrder: [],
    rowGroupOrder: [],
    colOrder: [],
    collapsedRowGroups: [],
    collapsedColGroups: [],
    zoom: 1,
    members: null,
    views: []
  })
  const { value: project, mtimeMs } = await readProject(root)
  await writeProject(root, { ...project, boards: [...project.boards, id] }, mtimeMs)
}

/** Give the project a family tree, listed in its tab order (the project's since schema 5, Zyx Plot #86). */
async function addView(id: string, patch: Partial<View> = {}): Promise<void> {
  await writeView(root, { ...defaultView(id, id), ...patch })
  const { value: project, mtimeMs } = await readProject(root)
  await writeProject(root, { ...project, views: [...(project.views ?? []), id] }, mtimeMs)
}

describe('buildExportBundle', () => {
  it('stamps the format version and the supplied provenance', async () => {
    const bundle = await buildExportBundle(root, options)
    expect(bundle.formatVersion).toBe(EXPORT_FORMAT_VERSION)
    expect(bundle.appVersion).toBe('9.9.9')
    expect(bundle.generatedAt).toBe('2026-08-10T00:00:00.000Z')
  })

  it('includes full note bodies, unlike a live snapshot', async () => {
    await seedMain()
    const bundle = await buildExportBundle(root, options)
    const note = bundle.boards[0].notes.find((n) => n.id === 'the-discovery')
    expect(note?.body).toContain('Aeri finds the fault in the numbers.')
    expect(note?.uid).toBe('n_abc12345')
  })

  it('includes character and timeline markdown bodies', async () => {
    await seedMain()
    const bundle = await buildExportBundle(root, options)
    expect(bundle.entityBodies[entityBodyKey('main', 'character', 'aeri')]).toContain('Quiet, precise.')
    expect(bundle.entityBodies[entityBodyKey('main', 'timeline', 'ch1')]).toContain(
      'Opens on the observatory.'
    )
  })

  it('includes the column groups and their notes, so a published tier header can open its note (#104)', async () => {
    await seedMain()
    await writeColumnGroup(root, 'main', { id: 'part-one', type: 'colgroup', label: 'Part One', order: 1 })
    await writeEntityBody(root, 'main', 'colgroup', 'part-one', '\nHarker goes east.\n')
    await writeTimelineUnit(root, 'main', { id: 'ch1', label: 'Chapter 1', order: 1, parent: 'part-one' })

    const bundle = await buildExportBundle(root, options)
    const board = bundle.boards[0]
    expect(board.colGroups.map((g) => [g.id, g.label, g.hasNote])).toEqual([['part-one', 'Part One', true]])
    expect(board.timeline.find((t) => t.id === 'ch1')?.parent).toBe('part-one')
    expect(bundle.entityBodies[entityBodyKey('main', 'colgroup', 'part-one')]).toContain('Harker goes east.')

    // And the published site can actually read it back — end to end through the static API.
    const api = createStaticApi(bundle)
    expect(await api.getEntityBody(STATIC_ROOT, 'main', 'colgroup', 'part-one')).toContain('Harker goes east.')
    expect((await snapshotOf(api.openProject(STATIC_ROOT))).boards[0].colGroups).toHaveLength(1)
  })

  it('exports a flat board with no column groups as an empty list, not a missing field', async () => {
    await seedMain()
    expect((await buildExportBundle(root, options)).boards[0].colGroups).toEqual([])
  })

  it('carries the project’s family trees once, in the project’s view order (StoryLine#253)', async () => {
    await seedMain()
    await addView('ashvale-side', { root: 'aeri', parentDepth: 2 })
    await addView('everyone')

    const bundle = await buildExportBundle(root, options)
    expect(bundle.views.map((v) => v.id)).toEqual(['ashvale-side', 'everyone'])
    expect(bundle.views[0].root).toBe('aeri')
    expect(bundle.views[0].parentDepth).toBe(2)
    expect(bundle.boards[0]).not.toHaveProperty('views')
  })

  it('writes each character and its note once, however many boards it is on (StoryLine#253)', async () => {
    await seedMain()
    await addBoard('arcs', 'Character Arcs')
    await setMembers('arcs', ['aeri'])

    const bundle = await buildExportBundle(root, options)
    expect(bundle.characters.map((c) => c.id)).toEqual(['aeri'])
    expect(Object.keys(bundle.entityBodies).filter((k) => k.includes('character'))).toEqual([
      entityBodyKey('', 'character', 'aeri')
    ])
    for (const bd of bundle.boards) expect(bd).not.toHaveProperty('characters')
    expect(JSON.stringify(bundle).match(/Quiet, precise\./g)).toHaveLength(1)
  })

  it('keeps a board’s groups on the board, not on the character', async () => {
    await seedMain()
    const { value: board, mtimeMs } = await readBoard(root, 'main')
    await writeBoard(root, { ...board, rowGroups: { aeri: 'Crew' } }, mtimeMs)

    const bundle = await buildExportBundle(root, options)
    expect(bundle.characters[0].group).toBeUndefined()
    expect(bundle.boards[0].board.rowGroups).toEqual({ aeri: 'Crew' })
    const site = await snapshotOf(createStaticApi(bundle).openProject(STATIC_ROOT))
    expect(site.boards[0].characters.find((c) => c.id === 'aeri')?.group).toBe('Crew')
  })

  it('carries the family palette and the graph’s problems', async () => {
    await seedMain()
    // A parent with no file behind it — the tree draws a ghost and reports it.
    await writeCharacter(root, {
      id: 'orphan',
      type: 'character',
      name: 'Orphan',
      colour: '#888888',
      father: 'missing-dad'
    })
    await setMembers('main', ['aeri', 'orphan'])
    const { value: project, mtimeMs } = await readProject(root)
    await writeProject(root, { ...project, families: { Aeri: '#22c55e' } }, mtimeMs)

    const bundle = await buildExportBundle(root, options)
    expect(bundle.project.families).toEqual({ Aeri: '#22c55e' })
    expect(bundle.problems.map((p) => p.kind)).toContain('dangling')
  })

  // Schema 5 (Zyx Plot #86): trees are the project's, so they are published whole.
  it('exports all the project’s trees, whichever boards are selected', async () => {
    await addBoard('arcs', 'Character Arcs')
    await addView('main-tree')
    await addView('arcs-tree')

    const bundle = await buildExportBundle(root, { ...options, boards: ['arcs'] })
    expect(bundle.views.map((v) => v.id)).toEqual(['main-tree', 'arcs-tree'])
  })

  it('leaves out characters only on a board that is not published', async () => {
    await seedMain()
    await addBoard('arcs', 'Character Arcs')
    await writeCharacter(root, person('spoiler'))
    await setMembers('arcs', ['spoiler'])

    const bundle = await buildExportBundle(root, { ...options, boards: ['main'] })
    expect(bundle.characters.map((c) => c.id)).toEqual(['aeri'])
    expect(JSON.stringify(bundle)).not.toContain('spoiler')
  })

  it('exports every board when no selection is given', async () => {
    await addBoard('arcs', 'Character Arcs')
    const bundle = await buildExportBundle(root, options)
    expect(bundle.boards.map((bd) => bd.board.id)).toEqual(['main', 'arcs'])
    expect(bundle.project.boards).toEqual(['main', 'arcs'])
  })

  it('exports only the selected boards, and drops the rest from project.boards', async () => {
    await addBoard('arcs', 'Character Arcs')
    const bundle = await buildExportBundle(root, { ...options, boards: ['arcs'] })
    expect(bundle.boards.map((bd) => bd.board.id)).toEqual(['arcs'])
    // Otherwise the web shell would render a tab for a board with no data.
    expect(bundle.project.boards).toEqual(['arcs'])
  })

  it('publishes boards in the order requested', async () => {
    await addBoard('arcs', 'Character Arcs')
    const bundle = await buildExportBundle(root, { ...options, boards: ['arcs', 'main'] })
    expect(bundle.boards.map((bd) => bd.board.id)).toEqual(['arcs', 'main'])
  })

  it('rejects unknown board ids rather than silently exporting nothing', async () => {
    await expect(buildExportBundle(root, { ...options, boards: ['nope'] })).rejects.toBeInstanceOf(
      UnknownBoardError
    )
    await expect(buildExportBundle(root, { ...options, boards: ['nope'] })).rejects.toThrow(/nope/)
  })

  it('never carries recents into the bundle — they hold local absolute paths', async () => {
    const bundle = await buildExportBundle(root, options)
    expect(bundle.settings).toEqual(DEFAULT_SETTINGS)
    expect(JSON.stringify(bundle)).not.toContain('recents')
  })

  it('fails loudly for a folder that is not a project', async () => {
    const empty = join(base, 'not-a-project')
    await fs.mkdir(empty)
    await expect(buildExportBundle(empty, options)).rejects.toThrow(/not a ZN Story Line project/i)
  })
})

describe('publishedCharacters (StoryLine#253)', () => {
  const board = (id: string, members: string[] | null): Board =>
    ({ id, name: id, cards: [], members }) as unknown as Board
  const tree = (id: string, members: string[]): View => ({ ...defaultView(id, id), members })

  it('keeps the rows of the published boards and everyone a tree draws', () => {
    const pool = [person('a'), person('b'), person('c'), person('d')]
    const out = publishedCharacters(pool, [tree('t', ['c'])], [board('main', ['a'])])
    expect(out.map((c) => c.id)).toEqual(['a', 'c'])
  })

  it('keeps everyone for a board written before membership (members: null)', () => {
    const pool = [person('a'), person('b')]
    expect(publishedCharacters(pool, [], [board('main', null)]).map((c) => c.id)).toEqual(['a', 'b'])
  })

  it('drops relations to someone left out, so the site draws no "missing person" for them', () => {
    const pool = [
      person('kid', { father: 'dad', mother: 'mum', spouse: ['ex', 'wife'] }),
      person('dad'),
      person('ex'),
      person('wife')
    ]
    const [kid] = publishedCharacters(pool, [], [board('main', ['kid', 'wife'])])
    expect(kid.father).toBeUndefined()
    // Not in the project at all: kept, as the app shows it.
    expect(kid.mother).toBe('mum')
    expect(kid.spouse).toEqual(['wife'])
  })
})

describe('theme', () => {
  it('bakes the requested theme into the bundle settings', async () => {
    const dark = await buildExportBundle(root, {
      ...options,
      settings: { ...DEFAULT_SETTINGS, theme: 'dark' }
    })
    expect(dark.settings.theme).toBe('dark')
  })
})

describe('applyThemeToHtml', () => {
  const html = '<!doctype html>\n<html lang="en">\n  <head>\n    <title>x</title>\n  </head>\n</html>'

  it('stamps data-theme on <html>, keeping existing attributes', () => {
    const out = applyThemeToHtml(html, 'dark')
    expect(out).toContain('<html lang="en" data-theme="dark">')
  })

  it('adds a pre-paint background so a dark board does not flash white', () => {
    expect(applyThemeToHtml(html, 'dark')).toContain('<style id="zn-theme-bg">html{background:#1b1c1f}</style>')
    expect(applyThemeToHtml(html, 'light')).toContain('html{background:#ffffff}')
  })

  it('is idempotent — re-applying replaces rather than duplicating', () => {
    const once = applyThemeToHtml(html, 'dark')
    const twice = applyThemeToHtml(once, 'light')
    expect(twice.match(/data-theme=/g)).toHaveLength(1)
    expect(twice.match(/id="zn-theme-bg"/g)).toHaveLength(1)
    expect(twice).toContain('data-theme="light"')
    expect(twice).toContain('html{background:#ffffff}')
  })
})

/**
 * Assets in a published export (Issue #61).
 *
 * The exporter copies the project's `assets/` folder (one for every board since
 * schema 5, Zyx Plot #87) to `<out>/assets/` — the exact layout
 * `staticAssetResolver` builds URLs for (StoryLine#253). If the two ever
 * disagree, every image on a published site breaks, and nothing else would
 * catch it: the bundle itself carries no assets.
 */
describe('static export assets (#61)', () => {
  it('the resolver and the on-disk layout agree, for every board', async () => {
    await ensureBoardDirs(root, 'second')
    await writeAsset(root, 'main', { name: 'diagram.png', data: PNG_B64 })

    // What the renderer will ask for…
    const url = staticAssetResolver('main', 'assets/diagram.png')
    expect(url).toBe('assets/diagram.png')
    expect(staticAssetResolver('second', 'assets/diagram.png')).toBe(url)

    // …and what the exporter must therefore produce.
    const out = join(base, 'site')
    await copyExportAssets(root, out)
    await expect(fs.access(join(out, url))).resolves.toBeUndefined()
  })

  it('copies the project’s assets once, not once per board', async () => {
    await ensureBoardDirs(root, 'second')
    await writeAsset(root, 'main', { name: 'a.png', data: PNG_B64 })
    await writeAsset(root, 'second', { name: 'b.png', data: PNG_B64 })

    const out = join(base, 'site')
    expect(await copyExportAssets(root, out)).toBe(2)
    expect((await fs.readdir(join(out, ASSETS_DIR))).sort()).toEqual(['a.png', 'b.png'])
  })

  it('copies nothing for a project with no assets, without failing', async () => {
    const out = join(base, 'site')
    expect(await copyExportAssets(root, out)).toBe(0)
  })

  it('skips dotfiles', async () => {
    await writeAsset(root, 'main', { name: 'a.png', data: PNG_B64 })
    await fs.writeFile(join(root, 'assets', '.DS_Store'), 'x')
    const out = join(base, 'site')
    expect(await copyExportAssets(root, out)).toBe(1)
  })

  it('refuses to overwrite a file of the site’s own shell', async () => {
    await writeAsset(root, 'main', { name: 'a.png', data: PNG_B64 })
    const out = join(base, 'site')
    await fs.mkdir(join(out, ASSETS_DIR), { recursive: true })
    await fs.writeFile(join(out, ASSETS_DIR, 'a.png'), 'shell')
    await expect(copyExportAssets(root, out)).rejects.toThrow(/same name as a file of the site/)
    expect(await fs.readFile(join(out, ASSETS_DIR, 'a.png'), 'utf8')).toBe('shell')
  })
})

describe('the Manuscript row in a published site (#204)', () => {
  /** A board with one planning card and one Manuscript-row card, and the row turned on. */
  async function seedManuscript(): Promise<void> {
    await seedMain()
    await writeNote(root, 'main', {
      id: 'manuscript-chapter-1',
      uid: 'n_ms000001',
      title: 'Chapter 1',
      body: '\nIt was a dark and stormy night.\n'
    })
    const { value: board, mtimeMs } = await readBoard(root, 'main')
    await writeBoard(
      root,
      {
        ...board,
        cards: [
          { id: 'k1', noteUid: 'n_abc12345', rowId: 'aeri', colStart: 'ch1', colEnd: 'ch1' },
          {
            id: 'm1',
            noteUid: 'n_ms000001',
            rowId: '@manuscript',
            colStart: 'ch1',
            colEnd: 'ch1',
            cell: { kind: 'unit', id: 'ch1' }
          }
        ]
      },
      mtimeMs
    )
    const { value: project, mtimeMs: pm } = await readProject(root)
    await writeProject(root, { ...project, manuscriptLevel: 0 }, pm)
  }

  it('leaves the draft out by default: no row, no cards, no prose', async () => {
    await seedManuscript()
    const bundle = await buildExportBundle(root, options)
    const main = bundle.boards[0]
    expect(main.board.cards.map((c) => c.id)).toEqual(['k1'])
    expect(main.notes.map((n) => n.id)).toEqual(['the-discovery'])
    expect(bundle.project.manuscriptLevel).toBeUndefined()
    expect(JSON.stringify(bundle)).not.toContain('dark and stormy')
  })

  it('publishes it when asked', async () => {
    await seedManuscript()
    const bundle = await buildExportBundle(root, { ...options, includeManuscript: true })
    const main = bundle.boards[0]
    expect(main.board.cards.map((c) => c.id)).toEqual(['k1', 'm1'])
    expect(main.notes.find((n) => n.id === 'manuscript-chapter-1')?.body).toContain('dark and stormy')
    expect(bundle.project.manuscriptLevel).toBe(0)
  })
})
