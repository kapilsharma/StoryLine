import { useEffect } from 'react'
import { StoreProvider, useStore } from './store'
import { PromptProvider } from './components/PromptModal'
import { Dashboard } from './components/Dashboard'
import { ProjectView } from './components/ProjectView'
import { EditorPage } from './components/EditorPage'
import { useMenuCommands, useMenuState } from './lib/menuBridge'

export interface AppProps {
  /** Published static build — see `StoreValue.readOnly`. */
  readOnly?: boolean
  /** Open this project on mount instead of showing the dashboard. */
  bootRoot?: string
}

/**
 * Transient error surface. Until now `error` was only rendered on the dashboard,
 * so a failed save inside a project was silent; this shows it wherever you are —
 * and carries the read-only notice in the published build.
 */
function ErrorToast(): JSX.Element | null {
  const { error, clearError } = useStore()

  useEffect(() => {
    if (!error) return
    const timer = setTimeout(clearError, 6000)
    return () => clearTimeout(timer)
  }, [error, clearError])

  if (!error) return null
  return (
    <div className="toast" role="status">
      <span className="toast-message">{error}</span>
      <button className="toast-close" onClick={clearError} title="Dismiss">
        ✕
      </button>
    </div>
  )
}

/** Fixed credit badge on a published (read-only) build. See issue #89. */
function CreditFooter(): JSX.Element {
  return (
    <a
      className="credit-footer"
      href="https://github.com/kapilsharma/StoryLine"
      target="_blank"
      rel="noreferrer"
    >
      Built by Zoey Nyxx Story Line
    </a>
  )
}

/**
 * The app's part of the menu (#168): whether a project is open, the recent
 * projects, word count — and the File items that need no project to act on.
 */
function AppMenu(): null {
  const {
    snapshot,
    readOnly,
    config,
    editorTarget,
    newProject,
    openPicker,
    openByPath,
    closeProject,
    toggleWordCount
  } = useStore()
  useMenuState('app', {
    project: !!snapshot,
    readOnly,
    editorOpen: !!editorTarget,
    recents: (config?.recents ?? []).map((r) => ({ name: r.name, path: r.path })),
    wordCount: config?.settings.showWordCount ?? true
  })
  useMenuCommands({
    'file.new': () => void newProject(),
    'file.open': () => void openPicker(),
    'file.openRecent': ({ path }) => void openByPath(path),
    'file.close': closeProject,
    'view.wordCount': toggleWordCount
  })
  return null
}

function Root(): JSX.Element {
  const { snapshot, editorTarget, readOnly } = useStore()
  // The published build boots straight into its one project, so show a neutral
  // placeholder while it loads rather than flashing the (useless) dashboard.
  const fallback = readOnly ? <p className="placeholder muted">Loading…</p> : <Dashboard />
  return (
    <>
      {snapshot ? <ProjectView /> : fallback}
      {/* Fullscreen editor overlays everything; the view underneath keeps its
          state, so closing returns to exactly where you were. */}
      {/* Keyed by board and heading too: a Zyx Plot link (#244) can reach the
          same id on another board, or another heading in the same note. */}
      {editorTarget && (
        <EditorPage
          key={`${editorTarget.boardId}:${editorTarget.kind}:${editorTarget.id}#${editorTarget.heading ?? ''}`}
          target={editorTarget}
        />
      )}
      <ErrorToast />
      <AppMenu />
      {readOnly && <CreditFooter />}
    </>
  )
}

function App({ readOnly, bootRoot }: AppProps = {}): JSX.Element {
  return (
    <StoreProvider readOnly={readOnly} bootRoot={bootRoot}>
      <PromptProvider>
        <Root />
      </PromptProvider>
    </StoreProvider>
  )
}

export default App
