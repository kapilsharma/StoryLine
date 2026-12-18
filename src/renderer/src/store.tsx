import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode
} from 'react'
import type { AppConfig, AppSettings } from '@shared/config'
import type { ProjectMeta } from '@shared/project'
import type { SearchHit, SearchScope } from '@shared/search'
import type { AssetImport, AssetRef } from '@shared/assets'
import type {
  BoardData,
  DocExportOptions,
  DocExportResult,
  EntityBodyKind,
  NewCardInput,
  ProjectSnapshot,
  SnapshotReply,
  StaticExportResult
} from '@shared/ipc'
import type {
  Board,
  Card,
  Character,
  ColumnGroup,
  Note,
  TimelineUnit,
  View,
  ViewMode
} from '@shared/types'
import type { ColumnRef } from '@shared/columns'
import type { OutlineItem } from '@shared/outline'
import type { ProjectChange } from '@shared/changes'
import { applyReply, planReload } from '@shared/patch'
import { buildGraph, type FamilyGraph } from '@shared/graph'
import { api } from './api'
import { editorStyleVars } from './lib/markdown'

/** What the dedicated fullscreen editor is currently editing. */
export type EditorKind = 'note' | EntityBodyKind
export interface EditorTarget {
  kind: EditorKind
  boardId: string
  id: string
  /** What a followed wiki-link left (#219) — where Back returns to. */
  prev?: EditorTarget
  /** A heading to put the caret on once loaded (a Zyx Plot link, #244): `A#B` for B under A. */
  heading?: string
}

/**
 * A request to show a character on the Characters tab, from somewhere else in
 * the app (issue #41: the board's character-note popup). The `nonce` makes each
 * request distinct, so asking for the same character twice still navigates after
 * the user has wandered off to another tab.
 */
export interface RevealTarget {
  kind: 'character'
  id: string
  nonce: number
}

interface StoreValue {
  config: AppConfig | null
  snapshot: ProjectSnapshot | null
  loading: boolean
  error: string | null
  /** Dismiss the current error (the toast's close button). */
  clearError: () => void
  /**
   * True in a published static export: the UI stays interactive, but anything
   * backed by a file on disk is refused by the api layer. Components use this to
   * suppress auto-save and hide actions that make no sense off the desktop.
   */
  readOnly: boolean

  /** All boards (metadata) for the tab strip / picker. */
  boards: Board[]
  activeBoardId: string | null
  activeBoard: BoardData | null
  setActiveBoard: (id: string) => void

  /**
   * The project's characters as people-and-unions, for the Family tab (the pool
   * since schema 5, Zyx Plot #86). Derived from the snapshot and memoised —
   * never rebuilt per frame. Null with no project.
   */
  graph: FamilyGraph | null
  /** The project's saved family trees, in tab order (Zyx Plot #86). */
  views: View[]
  activeViewId: string | null
  activeView: View | null
  setActiveView: (id: string) => void

  newProject: () => Promise<void>
  openPicker: () => Promise<void>
  openByPath: (root: string) => Promise<void>
  removeRecent: (root: string) => Promise<void>
  closeProject: () => void
  saveProjectMeta: (meta: ProjectMeta) => Promise<void>
  saveFamilyColours: (families: Record<string, string>) => Promise<void>
  updateSettings: (settings: AppSettings) => Promise<void>
  /** Show or hide the editors' word count (#194) — Ctrl+Alt+W, or the View menu (#168). */
  toggleWordCount: () => void

  // Per-board mutations operate on the active board.
  /**
   * Create or update a character. A *new* character is not added to the board
   * grid unless `addToBoard` is set — membership is opt-in, so someone entered
   * for the family tree stays off the plot.
   */
  saveCharacter: (character: Character, addToBoard?: boolean) => Promise<void>
  addCharacters: (characters: Character[]) => Promise<void>
  deleteCharacter: (id: string) => Promise<void>
  /** Renames the character's file and retargets every reference to its old id. */
  renameCharacter: (id: string, newName: string) => Promise<void>
  /** Rewrites the children's `father`/`mother` — children are never stored. */
  setChildren: (parentId: string, childIds: string[]) => Promise<void>
  saveTimelineUnit: (unit: TimelineUnit) => Promise<void>
  deleteTimelineUnit: (id: string) => Promise<void>
  // Column hierarchy (Issue #104)
  saveColumnGroup: (group: ColumnGroup) => Promise<void>
  /** Deletes the group and everything under it. Ask the author first. */
  deleteColumnGroup: (id: string) => Promise<void>
  reorderColumns: (parentId: string | null, order: ColumnRef[]) => Promise<void>
  moveColumn: (ref: ColumnRef, newParentId: string | null, index?: number) => Promise<void>
  wrapColumnInGroup: (unitId: string, label: string, moveNote: boolean) => Promise<void>
  addColumnOutline: (items: OutlineItem[]) => Promise<void>
  saveNote: (note: Note) => Promise<void>
  deleteNote: (id: string) => Promise<void>
  /** Fetch a note's full content (body is lazy-loaded) from the active board. */
  getNote: (id: string) => Promise<Note>
  /**
   * Full-text search over note/character/timeline bodies (Issues #59, #60).
   * Runs in the main process because bodies are not in the snapshot.
   */
  searchNotes: (query: string, scope?: SearchScope) => Promise<SearchHit[]>
  /** Copy a file into the active board's assets folder (Issue #61). */
  importAsset: (file: AssetImport) => Promise<AssetRef>
  /** Pictures already in the active board's assets folder (#218). */
  listImageAssets: () => Promise<string[]>
  /** Open the OS picker and import the chosen file into the active board. */
  pickAsset: (imagesOnly?: boolean) => Promise<AssetRef | null>
  /**
   * Export the whole project as a static site (Issue #48). Opens a native
   * folder picker for the destination; null if cancelled.
   */
  exportStaticSite: () => Promise<StaticExportResult | null>
  /**
   * Export the active board as a single Markdown/PDF document (Issue #125).
   * Opens a native save dialog; null if cancelled. Distinct from the static
   * site export — see `exportDocument` in the IPC contract.
   */
  exportDocument: (options: DocExportOptions) => Promise<DocExportResult | null>
  renameNote: (oldId: string, newName: string) => Promise<void>
  getEntityBody: (kind: EntityBodyKind, id: string) => Promise<string>
  saveEntityBody: (kind: EntityBodyKind, id: string, body: string) => Promise<void>

  saveBoard: (board: Board) => Promise<void>
  createBoard: (name: string) => Promise<void>
  renameBoard: (id: string, name: string) => Promise<void>
  deleteBoard: (id: string) => Promise<void>
  reorderBoards: (orderedIds: string[]) => Promise<void>

  createCard: (input: NewCardInput) => Promise<void>
  updateCard: (boardId: string, card: Card) => Promise<void>
  deleteCard: (boardId: string, cardId: string) => Promise<void>

  saveView: (view: View) => Promise<void>
  createView: (name: string, rootCharacterId?: string | null, mode?: ViewMode) => Promise<void>
  duplicateView: (id: string, name: string) => Promise<void>
  renameView: (id: string, name: string) => Promise<void>
  deleteView: (id: string) => Promise<void>
  reorderViews: (orderedIds: string[]) => Promise<void>

  // Dedicated fullscreen editor
  editorTarget: EditorTarget | null
  openEditor: (kind: EditorKind, id: string) => void
  closeEditor: () => void
  /** Open a linked note in the editor, remembering the current one for Back (#219). */
  followEditorLink: (noteId: string) => void
  /**
   * Open a note, character, column or group on any board in the fullscreen
   * editor, switching to that board first (a Zyx Plot link, #244). From the
   * editor, Back returns to where the link was followed.
   */
  openLinkTarget: (target: Omit<EditorTarget, 'prev'>) => void
  /** Return to what the editor showed before the last followed link. */
  editorBack: () => void

  // Cross-tab navigation
  revealTarget: RevealTarget | null
  /** Switch to the Characters tab with `id` selected. */
  revealCharacter: (id: string) => void
}

const StoreContext = createContext<StoreValue | null>(null)

export interface StoreProviderProps {
  children: ReactNode
  /** See {@link StoreValue.readOnly}. */
  readOnly?: boolean
  /**
   * Open this project on mount instead of showing the dashboard. Used by the
   * static build, where the folder holds exactly one project and there is no
   * picker to show.
   */
  bootRoot?: string
}

export function StoreProvider({ children, readOnly = false, bootRoot }: StoreProviderProps): JSX.Element {
  const [config, setConfig] = useState<AppConfig | null>(null)
  const [snapshot, setSnapshot] = useState<ProjectSnapshot | null>(null)
  const [activeBoardId, setActiveBoardId] = useState<string | null>(null)
  const [activeViewId, setActiveViewId] = useState<string | null>(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const rootRef = useRef<string | null>(null)
  rootRef.current = snapshot?.root ?? null

  // The live-reload effect runs once (its listener must stay subscribed), so it
  // reads the current snapshot through a ref rather than closing over stale state.
  const snapshotRef = useRef<ProjectSnapshot | null>(null)
  snapshotRef.current = snapshot
  // Which numbered state of the project `snapshot` is (#188): replies from the
  // main process are patches from one version to the next.
  const versionRef = useRef<number | null>(null)

  const boards = useMemo(() => (snapshot?.boards ?? []).map((bd) => bd.board), [snapshot])
  const activeBoard = useMemo(
    () => snapshot?.boards.find((bd) => bd.board.id === activeBoardId) ?? null,
    [snapshot, activeBoardId]
  )
  const activeBoardRef = useRef<string | null>(null)
  activeBoardRef.current = activeBoardId

  // Keep the active board valid as boards come and go.
  useEffect(() => {
    if (!snapshot || snapshot.boards.length === 0) {
      setActiveBoardId(null)
    } else if (!snapshot.boards.some((bd) => bd.board.id === activeBoardId)) {
      setActiveBoardId(snapshot.boards[0].board.id)
    }
  }, [snapshot, activeBoardId])

  // Trees are the project's since schema 5 (Zyx Plot #86), the same for every board.
  const views = useMemo(() => snapshot?.views ?? [], [snapshot?.views])
  const activeView = useMemo(() => views.find((v) => v.id === activeViewId) ?? null, [views, activeViewId])

  // Keep the active view valid as views (and boards) come and go.
  useEffect(() => {
    if (!views.length) setActiveViewId(null)
    else if (!views.some((v) => v.id === activeViewId)) setActiveViewId(views[0].id)
  }, [views, activeViewId])

  /**
   * The family graph is derived, not stored — rebuilt only when the project's
   * characters change. Depending on the array identity rather than the whole
   * snapshot keeps a note or card edit from re-laying-out the tree. Built from
   * the pool, not a board's cast: a published board carries only the people it
   * needs (StoryLine#253), and a tree may draw anyone in the project.
   */
  const characters = snapshot?.characters
  const graph = useMemo<FamilyGraph | null>(
    // Plot rows (Issue #119) are planning threads, not people, so they are kept
    // out of the family graph — otherwise a "transformation" row would show up as
    // a person on the tree.
    () => (characters ? buildGraph(characters.filter((c) => c.rowKind !== 'plot')) : null),
    [characters]
  )

  useEffect(() => {
    api.getConfig().then(setConfig).catch((e) => setError(String(e)))
  }, [])

  useEffect(() => {
    document.documentElement.dataset.theme = config?.settings.theme ?? 'light'
  }, [config?.settings.theme])

  // Apply the markdown preview colours/sizes as CSS variables on :root. Colours
  // are theme-specific (Issue 14), so re-apply when the theme changes too.
  useEffect(() => {
    const vars = editorStyleVars(config?.settings.editorStyles, config?.settings.theme ?? 'light')
    for (const [k, v] of Object.entries(vars)) document.documentElement.style.setProperty(k, v)
  }, [config?.settings.editorStyles, config?.settings.theme])

  // Live reload: debounce filesystem changes, then reload only the entities that
  // actually changed (#131). The watcher names each one, so an external edit of a
  // single note re-reads that one file instead of every board in the project. A
  // change that alters the board set (a board folder added or removed) falls back
  // to a full reload, which is also the backstop if anything can't be patched.
  /**
   * Take a reply from the main process (#188): a whole snapshot, or the patch
   * from the version we hold to the next. The refs move at once rather than on
   * the next render, so a second reply arriving before React re-renders patches
   * the first one's result, not the state before it. A patch for a version we
   * don't hold is a gap — the project is read again whole rather than guessed at.
   */
  const receive = useCallback(async (reply: SnapshotReply): Promise<void> => {
    const held = snapshotRef.current && versionRef.current !== null
      ? { snapshot: snapshotRef.current, version: versionRef.current }
      : null
    let next = applyReply(held, reply)
    if (!next && reply.kind === 'patch') next = applyReply(null, await api.reloadProject(reply.root))
    if (!next) return
    snapshotRef.current = next.snapshot
    versionRef.current = next.version
    setSnapshot(next.snapshot)
  }, [])

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | null = null
    let pending: ProjectChange[] = []
    // Transient failures (Google Drive mid-sync, a file briefly unavailable) are
    // silent — the watcher fires again and the next reload succeeds. Only a
    // user-initiated action should raise the error bar.
    const warn = (e: unknown): void => console.warn('[live-reload] reload failed (ignored):', e)

    const unsubscribe = api.onProjectChange((change) => {
      if (!rootRef.current) return
      pending.push(change)
      if (timer) clearTimeout(timer)
      timer = setTimeout(() => {
        const root = rootRef.current
        const snap = snapshotRef.current
        const batch = pending
        pending = []
        if (!root || !snap) return
        const plan = planReload(snap, batch)
        if (plan.mode === 'full') {
          api.reloadProject(root).then(receive).catch(warn)
        } else if (plan.changes.length > 0) {
          // The reply patches from whatever version we hold by then, so an in-app
          // edit that landed while the read was in flight is accounted for.
          api.reloadChanges(root, plan.changes).then(receive).catch(warn)
        }
      }, 150)
    })
    return () => {
      if (timer) clearTimeout(timer)
      unsubscribe()
    }
  }, [receive])

  const run = useCallback(async (fn: () => Promise<void>): Promise<void> => {
    setError(null)
    setLoading(true)
    try {
      await fn()
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e))
    } finally {
      setLoading(false)
    }
  }, [])

  /** Mutation that returns what changed in the project; applies it. */
  const mutate = useCallback(
    (fn: (root: string) => Promise<SnapshotReply>): Promise<void> =>
      run(async () => {
        const root = rootRef.current
        if (!root) return
        await receive(await fn(root))
      }),
    [run, receive]
  )

  /** Mutation that also needs the active board id. */
  const mutateBoard = useCallback(
    (fn: (root: string, boardId: string) => Promise<SnapshotReply>): Promise<void> =>
      run(async () => {
        const root = rootRef.current
        const boardId = activeBoardRef.current
        if (!root || !boardId) return
        await receive(await fn(root, boardId))
      }),
    [run, receive]
  )

  const clearError = useCallback(() => setError(null), [])

  const openByPath = useCallback(
    (root: string) =>
      run(async () => {
        await receive(await api.openProject(root))
        setConfig(await api.getConfig())
      }),
    [run, receive]
  )

  // Static build: open the bundled project immediately. Guarded by a ref because
  // StrictMode double-invokes effects in development.
  const booted = useRef(false)
  useEffect(() => {
    if (!bootRoot || booted.current) return
    booted.current = true
    void openByPath(bootRoot)
  }, [bootRoot, openByPath])

  const newProject = useCallback(
    () =>
      run(async () => {
        const path = await api.createProject()
        if (path) {
          await receive(await api.openProject(path))
          setConfig(await api.getConfig())
        }
      }),
    [run, receive]
  )

  const openPicker = useCallback(
    () =>
      run(async () => {
        const path = await api.pickProject()
        if (path) {
          await receive(await api.openProject(path))
          setConfig(await api.getConfig())
        }
      }),
    [run, receive]
  )

  const removeRecent = useCallback(
    (root: string) => run(async () => setConfig(await api.removeRecent(root))),
    [run]
  )

  const closeProject = useCallback(() => {
    snapshotRef.current = null
    versionRef.current = null
    setSnapshot(null)
  }, [])

  const updateSettings = useCallback(
    (settings: AppSettings) => run(async () => setConfig(await api.updateSettings(settings))),
    [run]
  )

  // Ctrl+Alt+W (Cmd+Alt+W on a Mac) shows or hides the editors' word count
  // anywhere in the app (#194). By key position, not character: with Alt held a
  // Mac types "∑" for W. Read through a ref so the listener is attached once.
  const configRef = useRef(config)
  configRef.current = config
  const toggleWordCount = useCallback(() => {
    const settings = configRef.current?.settings
    if (settings) void updateSettings({ ...settings, showWordCount: !settings.showWordCount })
  }, [updateSettings])
  useEffect(() => {
    const onKey = (e: KeyboardEvent): void => {
      if (!(e.ctrlKey || e.metaKey) || !e.altKey || e.shiftKey || e.code !== 'KeyW') return
      if (!configRef.current?.settings) return
      e.preventDefault()
      toggleWordCount()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [toggleWordCount])

  const [editorTarget, setEditorTarget] = useState<EditorTarget | null>(null)
  const openEditor = useCallback((kind: EditorKind, id: string) => {
    const boardId = activeBoardRef.current
    if (boardId) setEditorTarget({ kind, boardId, id })
  }, [])
  const closeEditor = useCallback(() => setEditorTarget(null), [])
  const followEditorLink = useCallback((noteId: string) => {
    setEditorTarget((cur) => (cur ? { kind: 'note', boardId: cur.boardId, id: noteId, prev: cur } : cur))
  }, [])
  const openLinkTarget = useCallback((target: Omit<EditorTarget, 'prev'>) => {
    // The editor reads through the active board (getNote, getEntityBody), so the
    // board switches with it: the ref is updated as this provider renders,
    // before the editor's load effect runs.
    setActiveBoardId(target.boardId)
    setEditorTarget((cur) => (cur ? { ...target, prev: cur } : { ...target }))
  }, [])
  // Back may cross boards since #244, so it takes its board with it.
  const editorBack = useCallback(() => {
    const prev = editorTarget?.prev ?? null
    if (prev && prev.boardId !== activeBoardRef.current) setActiveBoardId(prev.boardId)
    setEditorTarget(prev)
  }, [editorTarget])

  const [revealTarget, setRevealTarget] = useState<RevealTarget | null>(null)
  const revealCharacter = useCallback((id: string) => {
    setRevealTarget((prev) => ({ kind: 'character', id, nonce: (prev?.nonce ?? 0) + 1 }))
  }, [])

  const getNote = useCallback(async (id: string): Promise<Note> => {
    const root = rootRef.current
    const boardId = activeBoardRef.current
    if (!root || !boardId) throw new Error('No active board')
    return api.getNote(root, boardId, id)
  }, [])

  /**
   * Search is called from an effect in the Notes tab, so its identity has to be
   * stable — the same reason `getNote` reads its root from a ref rather than
   * closing over the snapshot.
   */
  const searchNotes = useCallback(
    async (query: string, scope?: SearchScope): Promise<SearchHit[]> => {
      const root = rootRef.current
      if (!root) return []
      return api.searchNotes(root, query, scope ?? {})
    },
    []
  )

  const importAsset = useCallback(async (file: AssetImport): Promise<AssetRef> => {
    const root = rootRef.current
    const boardId = activeBoardRef.current
    if (!root || !boardId) throw new Error('No active board')
    return api.importAsset(root, boardId, file)
  }, [])

  const pickAsset = useCallback(async (imagesOnly?: boolean): Promise<AssetRef | null> => {
    const root = rootRef.current
    const boardId = activeBoardRef.current
    if (!root || !boardId) return null
    return api.pickAsset(root, boardId, imagesOnly)
  }, [])

  const listImageAssets = useCallback(async (): Promise<string[]> => {
    const root = rootRef.current
    const boardId = activeBoardRef.current
    if (!root || !boardId) return []
    return api.listImageAssets(root, boardId)
  }, [])

  const exportStaticSite = useCallback(async (): Promise<StaticExportResult | null> => {
    const root = rootRef.current
    if (!root) return null
    return api.exportStaticSite(root)
  }, [])

  const exportDocument = useCallback(
    async (options: DocExportOptions): Promise<DocExportResult | null> => {
      const root = rootRef.current
      const boardId = activeBoardRef.current
      if (!root || !boardId) return null
      return api.exportDocument(root, boardId, options)
    },
    []
  )

  const getEntityBody = useCallback(async (kind: EntityBodyKind, id: string): Promise<string> => {
    const root = rootRef.current
    const boardId = activeBoardRef.current
    if (!root || !boardId) throw new Error('No active board')
    return api.getEntityBody(root, boardId, kind, id)
  }, [])

  const value = useMemo<StoreValue>(
    () => ({
      config,
      snapshot,
      loading,
      error,
      clearError,
      readOnly,
      boards,
      activeBoardId,
      activeBoard,
      setActiveBoard: setActiveBoardId,
      graph,
      views,
      activeViewId,
      activeView,
      setActiveView: setActiveViewId,
      newProject,
      openPicker,
      openByPath,
      removeRecent,
      closeProject,
      updateSettings,
      toggleWordCount,
      saveProjectMeta: (meta) => mutate((root) => api.saveProjectMeta(root, meta)),
      searchNotes,
      importAsset,
      pickAsset,
      listImageAssets,
      exportStaticSite,
      exportDocument,
      saveFamilyColours: (families) => mutate((root) => api.saveFamilyColours(root, families)),
      saveCharacter: (c, addToBoard) => mutateBoard((root, b) => api.saveCharacter(root, b, c, addToBoard)),
      addCharacters: (chars) => mutateBoard((root, b) => api.addCharacters(root, b, chars)),
      deleteCharacter: (id) => mutateBoard((root, b) => api.deleteCharacter(root, b, id)),
      renameCharacter: (id, newName) => mutateBoard((root, b) => api.renameCharacter(root, b, id, newName)),
      setChildren: (parentId, childIds) =>
        mutateBoard((root, b) => api.setChildren(root, b, parentId, childIds)),
      saveTimelineUnit: (u) => mutateBoard((root, b) => api.saveTimelineUnit(root, b, u)),
      deleteTimelineUnit: (id) => mutateBoard((root, b) => api.deleteTimelineUnit(root, b, id)),
      saveColumnGroup: (g) => mutateBoard((root, b) => api.saveColumnGroup(root, b, g)),
      deleteColumnGroup: (id) => mutateBoard((root, b) => api.deleteColumnGroup(root, b, id)),
      reorderColumns: (parentId, order) =>
        mutateBoard((root, b) => api.reorderColumns(root, b, parentId, order)),
      moveColumn: (ref, newParentId, index) =>
        mutateBoard((root, b) => api.moveColumn(root, b, ref, newParentId, index)),
      wrapColumnInGroup: (unitId, label, moveNote) =>
        mutateBoard((root, b) => api.wrapColumnInGroup(root, b, unitId, label, moveNote)),
      addColumnOutline: (items) => mutateBoard((root, b) => api.addColumnOutline(root, b, items)),
      saveNote: (n) => mutateBoard((root, b) => api.saveNote(root, b, n)),
      deleteNote: (id) => mutateBoard((root, b) => api.deleteNote(root, b, id)),
      getNote,
      renameNote: (oldId, newName) => mutateBoard((root, b) => api.renameNote(root, b, oldId, newName)),
      getEntityBody,
      saveEntityBody: (kind, id, body) => mutateBoard((root, b) => api.saveEntityBody(root, b, kind, id, body)),
      saveBoard: (b) => mutate((root) => api.saveBoard(root, b)),
      createBoard: (name) => mutate((root) => api.createBoard(root, name)),
      renameBoard: (id, name) => mutate((root) => api.renameBoard(root, id, name)),
      deleteBoard: (id) => mutate((root) => api.deleteBoard(root, id)),
      reorderBoards: (ids) => mutate((root) => api.reorderBoards(root, ids)),
      createCard: (input) => mutate((root) => api.createCard(root, input)),
      updateCard: (boardId, card) => mutate((root) => api.updateCard(root, boardId, card)),
      deleteCard: (boardId, cardId) => mutate((root) => api.deleteCard(root, boardId, cardId)),
      saveView: (v) => mutateBoard((root, b) => api.saveView(root, b, v)),
      createView: (name, rootCharacterId, mode) =>
        mutateBoard((root, b) =>
          api.createView(root, b, name, rootCharacterId ?? null, mode ?? 'freeflow')
        ),
      duplicateView: (id, name) => mutateBoard((root, b) => api.duplicateView(root, b, id, name)),
      renameView: (id, name) => mutateBoard((root, b) => api.renameView(root, b, id, name)),
      deleteView: (id) => mutateBoard((root, b) => api.deleteView(root, b, id)),
      reorderViews: (ids) => mutateBoard((root, b) => api.reorderViews(root, b, ids)),
      editorTarget,
      openEditor,
      closeEditor,
      followEditorLink,
      openLinkTarget,
      editorBack,
      revealTarget,
      revealCharacter
    }),
    [config, snapshot, loading, error, clearError, readOnly, boards, activeBoardId, activeBoard, graph, views, activeViewId, activeView, newProject, openPicker, openByPath, removeRecent, closeProject, updateSettings, toggleWordCount, mutate, mutateBoard, getNote, searchNotes, importAsset, pickAsset, listImageAssets, exportStaticSite, exportDocument, getEntityBody, editorTarget, openEditor, closeEditor, followEditorLink, openLinkTarget, editorBack, revealTarget, revealCharacter]
  )

  return <StoreContext.Provider value={value}>{children}</StoreContext.Provider>
}

export function useStore(): StoreValue {
  const ctx = useContext(StoreContext)
  if (!ctx) throw new Error('useStore must be used within StoreProvider')
  return ctx
}
