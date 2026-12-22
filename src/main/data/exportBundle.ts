import { promises as fs } from 'fs'
import { basename, dirname, join } from 'path'
import {
  EXPORT_FORMAT_VERSION,
  SNAPSHOT_GLOBAL,
  entityBodyKey,
  type ExportBoard,
  type ExportBundle
} from '@shared/export'
import { DEFAULT_SETTINGS, type AppSettings, type Theme } from '@shared/config'
import { ASSETS_DIR } from '@shared/assets'
import { buildGraph } from '@shared/graph'
import { withoutManuscript } from '@shared/manuscript'
import { placeUses } from '@shared/places'
import { viewMembers } from '@shared/selection'
import type { Board, Character, Place, View } from '@shared/types'
import { loadSnapshot } from '../projectService'
import { listNotes, readEntityBody } from './repository'
import {
  applyGroupScriptToHtml,
  groupManifestSource,
  resolveProjectGroup,
  type ResolvedProjectGroup
} from './projectGroup'

/**
 * Builds the {@link ExportBundle} for a static export.
 *
 * Deliberately reuses `loadSnapshot` — including its schema migration — so an
 * export can never disagree with what the desktop app would show. Two things it
 * adds on top of a live snapshot: full note bodies (a static site has no lazy
 * loader) and the character/timeline markdown bodies the editor reads.
 *
 * Characters and family trees are the project's since schema 5 (Zyx Plot #83,
 * #86), so the bundle carries them once, not with every board (StoryLine#253).
 *
 * Pure Node: no Electron, so it runs from a plain script.
 */

export interface ExportOptions {
  /** Board ids to include, in the order given. Omit/empty for every board. */
  boards?: string[]
  /** Appearance settings to bake in. Defaults to {@link DEFAULT_SETTINGS}. */
  settings?: AppSettings
  /** Stamped into the bundle as the producing app version. */
  appVersion: string
  /** ISO timestamp; injected so tests and reproducible builds can pin it. */
  generatedAt: string
  /**
   * Publish the Manuscript row and its notes (Issue #204). Off by default: the
   * row holds the draft novel, which a published planning board should not give
   * away by accident.
   */
  includeManuscript?: boolean
}

/**
 * Page background per theme, mirroring `--bg` in `src/renderer/src/index.css`.
 * Duplicated deliberately: see {@link applyThemeToHtml}.
 */
const THEME_BG: Record<Theme, string> = { light: '#ffffff', dark: '#1b1c1f' }

/**
 * Stamp the exported theme into `index.html`.
 *
 * The web build inlines its CSS into the (deferred) JS bundle, so nothing is
 * styled until that whole file has parsed — which means a dark board would flash
 * white first. Setting `data-theme` up front, plus a one-line inline background,
 * paints the right colour immediately. It has to be a `<style>` rather than a
 * script because the page's CSP allows inline styles but not inline scripts.
 *
 * Safe to re-apply to already-stamped html.
 */
export function applyThemeToHtml(html: string, theme: Theme): string {
  const stamped = html.replace(/<html([^>]*)>/i, (_match, attrs: string) => {
    const cleaned = attrs.replace(/\s*data-theme="[^"]*"/gi, '')
    return `<html${cleaned} data-theme="${theme}">`
  })
  const style = `<style id="zn-theme-bg">html{background:${THEME_BG[theme]}}</style>`
  return /<style id="zn-theme-bg">[^<]*<\/style>/i.test(stamped)
    ? stamped.replace(/<style id="zn-theme-bg">[^<]*<\/style>/i, style)
    : stamped.replace('</head>', `  ${style}\n  </head>`)
}

/** Thrown when `--boards` names something the project doesn't have. */
export class UnknownBoardError extends Error {
  constructor(
    readonly requested: string[],
    readonly available: string[]
  ) {
    super(
      `Unknown board id(s): ${requested.join(', ')}. ` +
        `Available: ${available.join(', ') || '(none)'}`
    )
    this.name = 'UnknownBoardError'
  }
}

/**
 * The characters a published site shows (StoryLine#253): the rows of the
 * exported boards, and everyone a family tree draws (the trees are the
 * project's, published whole). Anyone else in the pool stays out: characters
 * only on boards left unpublished, and reference characters on no board or tree.
 *
 * A relation to someone left out is dropped too, or the site's tree would draw
 * them as a "missing person" where the app draws nothing. A relation to an id
 * that is not in the project at all stays, as the app shows it.
 */
export function publishedCharacters(pool: Character[], views: View[], boards: Board[]): Character[] {
  const keep = new Set<string>()
  for (const board of boards) for (const id of board.members ?? pool.map((c) => c.id)) keep.add(id)
  // The same graph the app draws trees from: plot rows are not people (Issue #119).
  const graph = buildGraph(pool.filter((c) => c.rowKind !== 'plot'))
  for (const view of views) for (const id of viewMembers(graph, view)) keep.add(id)

  const inPool = new Set(pool.map((c) => c.id))
  const gone = (id: string): boolean => inPool.has(id) && !keep.has(id)
  return pool
    .filter((c) => keep.has(c.id))
    .map((c) => {
      if (!(c.father && gone(c.father)) && !(c.mother && gone(c.mother)) && !c.spouse?.some(gone)) return c
      const next = { ...c }
      if (next.father && gone(next.father)) delete next.father
      if (next.mother && gone(next.mother)) delete next.mother
      if (next.spouse) {
        const spouse = next.spouse.filter((id) => !gone(id))
        if (spouse.length > 0) next.spouse = spouse
        else delete next.spouse
      }
      return next
    })
}

/**
 * The places a published site shows (StoryLine#256): those a published card
 * happens in. A place no published card names stays out, as characters on no
 * published board do. Manuscript cards have no place (`placeUses` skips them).
 */
export function publishedPlaces(places: Place[], boards: ExportBoard[]): Place[] {
  const used = placeUses({ boards })
  return places.filter((p) => used.has(p.id))
}

export async function buildExportBundle(root: string, options: ExportOptions): Promise<ExportBundle> {
  const snapshot = await loadSnapshot(root)
  const available = snapshot.boards.map((bd) => bd.board.id)

  const requested = options.boards?.filter((id) => id.length > 0) ?? []
  if (requested.length > 0) {
    const missing = requested.filter((id) => !available.includes(id))
    if (missing.length > 0) throw new UnknownBoardError(missing, available)
  }
  // Selection order wins when given, so `--boards b,a` publishes tabs in that order.
  const selected = requested.length > 0 ? requested : available

  const boards: ExportBoard[] = []
  const entityBodies: Record<string, string> = {}

  for (const boardId of selected) {
    const boardData = snapshot.boards.find((bd) => bd.board.id === boardId)
    if (!boardData) continue

    // Snapshot notes are metadata-only (bodies are lazy in the app); the export
    // needs them in full.
    const notes = await listNotes(root, boardId)
    const full = { ...boardData, notes }
    // The pool, trees and problems are the project's, written once below.
    const { characters: _pool, views: _trees, problems: _graph, ...board } = options.includeManuscript
      ? full
      : withoutManuscript(full)
    boards.push(board)

    for (const unit of boardData.timeline) {
      entityBodies[entityBodyKey(boardId, 'timeline', unit.id)] = await readEntityBody(
        root,
        boardId,
        'timeline',
        unit.id
      )
    }
    // A tier's note opens from its board header, so the published site needs it too.
    for (const group of boardData.colGroups) {
      entityBodies[entityBodyKey(boardId, 'colgroup', group.id)] = await readEntityBody(
        root,
        boardId,
        'colgroup',
        group.id
      )
    }
  }

  const characters = publishedCharacters(
    snapshot.characters,
    snapshot.views,
    boards.map((bd) => bd.board)
  )
  // One body per character, however many boards it is on.
  for (const character of characters) {
    entityBodies[entityBodyKey('', 'character', character.id)] = await readEntityBody(
      root,
      '',
      'character',
      character.id
    )
  }

  return {
    formatVersion: EXPORT_FORMAT_VERSION,
    generatedAt: options.generatedAt,
    appVersion: options.appVersion,
    // Without its cards the row would only be a strip of empty cells.
    project: options.includeManuscript
      ? { ...snapshot.project, boards: selected }
      : { ...snapshot.project, boards: selected, manuscriptLevel: undefined },
    boards,
    characters,
    views: snapshot.views,
    problems: buildGraph(characters).problems,
    entityBodies,
    settings: options.settings ?? { ...DEFAULT_SETTINGS },
    // The folder's name only, never its path (#244): Zyx Plot names its link file
    // after it, so the site can tell this project's links from another's.
    projectFolder: basename(root),
    places: publishedPlaces(snapshot.places, boards),
    ...(snapshot.calendars ? { calendars: snapshot.calendars } : {})
  }
}

/** Written into the output folder so a re-export knows it may clean it. */
const EXPORT_MARKER = '.zn-story-line-export'

/**
 * Make `dir` an empty, writable output folder.
 *
 * Refuses to clean a non-empty folder it didn't create, so a mistyped output
 * path can't wipe something else. `force` overrides.
 */
async function prepareExportOutDir(dir: string, force: boolean): Promise<void> {
  let entries: string[]
  try {
    entries = await fs.readdir(dir)
  } catch (err) {
    if ((err as NodeJS.ErrnoException).code !== 'ENOENT') throw err
    await fs.mkdir(dir, { recursive: true })
    return
  }

  if (entries.length === 0) return

  const ours = entries.includes(EXPORT_MARKER)
  if (!ours && !force) {
    throw new Error(
      `Refusing to overwrite ${dir}: it is not empty and wasn't created by this exporter.\n` +
        `Choose an empty folder, or pass --force if you're sure.`
    )
  }
  // Clean stale hashed assets from the previous export rather than layering on top.
  await Promise.all(entries.map((e) => fs.rm(join(dir, e), { recursive: true, force: true })))
}

/**
 * Copy the project's `assets/` folder into `<out>/assets/`, the layout
 * `staticAssetResolver` expects. Returns how many files were copied.
 *
 * One folder for the whole site: since schema 5 (Zyx Plot #87) the assets are
 * the project's, shared by every board (StoryLine#253).
 */
export async function copyExportAssets(projectRoot: string, outDir: string): Promise<number> {
  const from = join(projectRoot, ASSETS_DIR)
  let names: string[]
  try {
    names = await fs.readdir(from)
  } catch {
    return 0 // no assets in this project
  }
  const files = names.filter((n) => !n.startsWith('.'))
  if (files.length === 0) return 0
  const to = join(outDir, ASSETS_DIR)
  await fs.mkdir(to, { recursive: true })
  for (const name of files) {
    // The shell's own hashed bundle lives in `assets/` too; never overwrite it.
    await fs.cp(join(from, name), join(to, name), { recursive: true, force: false, errorOnExist: true }).catch((err) => {
      if ((err as NodeJS.ErrnoException).code !== 'ERR_FS_CP_EEXIST') throw err
      throw new Error(`Project asset "${name}" has the same name as a file of the site itself. Rename it.`)
    })
  }
  return files.length
}

/** Total bytes and file count under a folder, for the summary line. */
async function measureExportDir(dir: string): Promise<{ files: number; bytes: number }> {
  let files = 0
  let bytes = 0
  for (const entry of await fs.readdir(dir, { withFileTypes: true })) {
    const path = join(dir, entry.name)
    if (entry.isDirectory()) {
      const sub = await measureExportDir(path)
      files += sub.files
      bytes += sub.bytes
    } else {
      files++
      bytes += (await fs.stat(path)).size
    }
  }
  return { files, bytes }
}

export interface AssembleSiteOptions {
  bundle: ExportBundle
  /** The project folder the bundle was built from (for assets + group lookup). */
  projectRoot: string
  /** The prebuilt, data-independent web shell to copy from (`out/web`). */
  shellDir: string
  outDir: string
  theme: Theme
  /** Allow writing into a non-empty folder this tool didn't create. */
  force?: boolean
  /**
   * Already-resolved project group, when the caller needs it for its own
   * purposes too (the CLI logs member names before assembling). Resolved
   * internally when omitted.
   */
  group?: ResolvedProjectGroup | null
}

export interface AssembleSiteResult {
  files: number
  bytes: number
  assetCount: number
  group: ResolvedProjectGroup | null
}

/**
 * Assemble a static site into `outDir`: copy the prebuilt shell, stamp the
 * theme, write the story data as `snapshot.js`, copy referenced assets, and
 * link a sibling project group's dropdown if one applies.
 *
 * Shared by `scripts/export-static.mts` (which builds `shellDir` itself via
 * `npm run build:web`) and the in-app "Export static site" action (which reads
 * a shell already bundled with the packaged app) — the two differ only in
 * where the shell comes from.
 */
export async function assembleStaticSite(options: AssembleSiteOptions): Promise<AssembleSiteResult> {
  const { bundle, projectRoot, shellDir, outDir, theme, force = false } = options

  await prepareExportOutDir(outDir, force)
  await fs.cp(shellDir, outDir, { recursive: true })

  // Stamp the theme into the copied html, not the shell, so the shell stays
  // data-independent and reusable across exports with different themes.
  const indexPath = join(outDir, 'index.html')
  await fs.writeFile(indexPath, applyThemeToHtml(await fs.readFile(indexPath, 'utf8'), theme), 'utf8')

  // A script assignment rather than JSON, so the folder also opens over file://.
  const snapshotJs =
    `/* ZN Story Line ${bundle.appVersion} — generated ${bundle.generatedAt}. Do not edit. */\n` +
    `window.${SNAPSHOT_GLOBAL} = ${JSON.stringify(bundle)};\n`
  await fs.writeFile(join(outDir, 'snapshot.js'), snapshotJs, 'utf8')

  // Images and other files a note references (Issue #61). They are copied rather
  // than inlined so the page stays small and the CSP's `img-src 'self'` is
  // satisfied by a plain relative URL — which is exactly what
  // `staticAssetResolver` produces.
  const assetCount = await copyExportAssets(projectRoot, outDir)

  const group = options.group !== undefined ? options.group : await resolveProjectGroup(projectRoot)
  if (group) {
    // One shared file in the output parent, not a copy per member (issue #86)
    // — every grouped sibling's page links to the same ../group.js, so the
    // dropdown can never drift out of sync between them.
    const groupJsPath = join(dirname(outDir), 'group.js')
    await fs.writeFile(groupJsPath, groupManifestSource(group.manifest), 'utf8')
    await fs.writeFile(indexPath, applyGroupScriptToHtml(await fs.readFile(indexPath, 'utf8')), 'utf8')
  }

  await fs.writeFile(
    join(outDir, EXPORT_MARKER),
    JSON.stringify(
      {
        generatedAt: bundle.generatedAt,
        appVersion: bundle.appVersion,
        project: bundle.project.name,
        boards: bundle.project.boards
      },
      null,
      2
    ) + '\n',
    'utf8'
  )

  const { files, bytes } = await measureExportDir(outDir)
  return { files, bytes, assetCount, group }
}
