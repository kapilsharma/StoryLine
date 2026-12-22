/**
 * The payload a static export ships to the browser.
 *
 * Written by `scripts/export-static.mts` as **`snapshot.js`** — a
 * `window.<SNAPSHOT_GLOBAL> = {…}` assignment rather than a `.json` file, so the
 * exported folder also opens straight from `file://` (where `fetch()` is blocked
 * by CORS) and the web shell stays data-independent enough to prebuild once.
 * Consumed by `src/web/staticApi.ts`.
 */
import type { AppSettings } from './config'
import type { BoardData, EntityBodyKind } from './ipc'
import type { Character, Place, Problem, Project, View } from './types'
import type { Calendar } from './calendar/calendars'

/** Global that the generated `snapshot.js` assigns the bundle to. */
export const SNAPSHOT_GLOBAL = '__ZN_SNAPSHOT__'

/**
 * Bumped only if the bundle shape changes in a way an older shell can't read.
 * 2: characters and family trees moved from each board to the project
 * (schema 5, StoryLine#253).
 */
export const EXPORT_FORMAT_VERSION = 2

/**
 * Key into {@link ExportBundle.entityBodies}. A character's body is the
 * project's since schema 5 (Zyx Plot #83), so its key has no board in it.
 */
export function entityBodyKey(boardId: string, kind: EntityBodyKind, id: string): string {
  return kind === 'character' ? `character/${id}` : `${boardId}/${kind}/${id}`
}

/**
 * A board as the bundle holds it. Its characters, trees and family-graph
 * problems are the project's ({@link ExportBundle.characters} and friends), so
 * they are written once rather than with every board; `createStaticApi` puts
 * them back. The board's rows are `board.members`, its groups `board.rowGroups`.
 */
export type ExportBoard = Omit<BoardData, 'characters' | 'views' | 'problems'>

export interface ExportBundle {
  formatVersion: number
  /** ISO timestamp of the export. */
  generatedAt: string
  /** Version of the app that produced the bundle. */
  appVersion: string
  /** Project metadata. `boards` lists only the exported boards, in order. */
  project: Project
  /**
   * The exported boards. Unlike a live `ProjectSnapshot`, notes here carry their
   * full markdown body — a static export has no lazy loader to fetch them from.
   */
  boards: ExportBoard[]
  /**
   * The project's characters that the site shows (StoryLine#253), each once and
   * without `group` (that is per board, in `board.rowGroups`): the rows of the
   * exported boards and everyone a family tree draws.
   */
  characters: Character[]
  /** The project's family trees, in `project.views` order (Zyx Plot #86). */
  views: View[]
  /** Family-graph problems over {@link characters}. */
  problems: Problem[]
  /** Character/timeline/column-group markdown bodies, keyed by {@link entityBodyKey}. */
  entityBodies: Record<string, string>
  /**
   * Appearance settings only — theme, card font size, preview colours. Recents
   * are deliberately **excluded**: they hold absolute local filesystem paths
   * that must never be published.
   */
  settings: AppSettings
  /**
   * The project folder's name, not its path (#244). Zyx Plot's links name their
   * project by it (`[[Thettana.zyxp#…]]`). Added without bumping
   * {@link EXPORT_FORMAT_VERSION}: optional, and an older bundle simply can't
   * tell another project's links from this one's.
   */
  projectFolder?: string
  /**
   * The places the published cards happen in (StoryLine#256, Zyx Plot #115),
   * in id order: only those a published card names, never the rest of the
   * project's. Optional, so added without bumping {@link EXPORT_FORMAT_VERSION}:
   * an older bundle has none, and its cards show no place.
   */
  places?: Place[]
  /**
   * The project's fictional calendars (StoryLine#257, Zyx Plot #58), so the
   * site shows dates in them as Zyx Plot does. Absent when there are none, and
   * in older bundles: dates are then Gregorian only.
   */
  calendars?: Calendar[]
}
