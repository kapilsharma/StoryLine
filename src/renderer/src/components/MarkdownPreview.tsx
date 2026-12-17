import { useCallback, useMemo, type MouseEvent, type RefObject } from 'react'
import { desktopAssetResolver, staticAssetResolver } from '@shared/assets'
import { useStore } from '../store'
import { markBrokenWikiLinks, renderMarkdown } from '../lib/markdown'
import { markBrokenZyxLinks, projectFolder, resolveZyx, unescapeAttr } from '../lib/zyxLinks'

interface Props {
  markdown: string
  /** Class on the wrapper; `markdown` is always added. */
  className?: string
  /**
   * Called when a `[[wiki-link]]` resolves to a note on this board (Issue #65).
   * Without it, wiki-links render but do nothing — which is right for a preview
   * with nowhere to navigate to.
   */
  onOpenNote?: (noteId: string) => void
  /**
   * Where to look for a footnote's other half. Defaults to this preview, which is
   * right when it holds the whole note — but the live-preview editor (#83)
   * renders one preview *per block*, so a reference and its definition are in
   * different ones and the search has to cover both.
   */
  scrollRoot?: RefObject<HTMLElement | null>
}

/**
 * The one place rendered markdown reaches the DOM.
 *
 * Centralised because three things have to happen consistently everywhere a
 * note is shown, and doing them at four separate call sites is how they drift:
 *
 *  - **Asset URLs** (#61) are rewritten for the current host — the `zn-asset://`
 *    protocol on the desktop, a plain relative path in a published export.
 *  - **Wiki-links** (#65) are intercepted so they navigate in-app rather than
 *    trying to load a URL, and are marked broken when the note does not exist.
 *    Zyx Plot links (#244) likewise, when what they name isn't in the project.
 *  - **Footnote jumps** (#64) scroll within the preview instead of pushing a
 *    hash onto the location, which inside a modal would do nothing useful.
 */
export function MarkdownPreview({
  markdown,
  className,
  onOpenNote,
  scrollRoot
}: Props): JSX.Element {
  const { activeBoard, activeBoardId, readOnly } = useStore()
  const markZyx = useMarkZyxLinks()

  const html = useMemo(() => {
    const rendered = renderMarkdown(markdown, {
      boardId: activeBoardId ?? undefined,
      resolveAsset: readOnly ? staticAssetResolver : desktopAssetResolver
    })
    // Mark links whose target is not a note on this board. Done here rather than
    // in the markdown layer because it depends on which board is open.
    return markZyx(markBrokenWikiLinks(rendered, new Set((activeBoard?.notes ?? []).map((n) => n.id))))
  }, [markdown, activeBoardId, activeBoard?.notes, readOnly, markZyx])

  const onClick = usePreviewClick(onOpenNote, scrollRoot)

  return (
    <div
      className={className ? `${className} markdown` : 'markdown'}
      onClick={onClick}
      dangerouslySetInnerHTML={{ __html: html }}
    />
  )
}

/** The project folder's name, from the published bundle or the root path (#244). */
function useProjectFolder(): string | null {
  const { snapshot } = useStore()
  return snapshot?.folder ?? projectFolder(snapshot?.root)
}

/**
 * Marks Zyx Plot links that lead nowhere in this project as broken (#244).
 * Stable while the project's boards are, so previews can memo on it.
 */
export function useMarkZyxLinks(): (html: string) => string {
  const { snapshot } = useStore()
  const folder = useProjectFolder()
  const boards = snapshot?.boards
  return useCallback((html: string) => markBrokenZyxLinks(html, boards ?? [], folder), [boards, folder])
}

/**
 * Click handling for rendered markdown: wiki-links navigate in-app (#65) and
 * footnote links scroll within the preview (#64). Shared with the fullscreen
 * editor's block-by-block preview (#201) so the two cannot drift.
 *
 * A Zyx Plot link (#244) opens what it names. A card on this board, with no
 * heading, opens as a note link does here; anything else (another board, a
 * chapter or character, a heading to scroll to) opens in the fullscreen editor
 * on its board. A link to a board alone switches to that board.
 */
export function usePreviewClick(
  onOpenNote?: (noteId: string) => void,
  scrollRoot?: RefObject<HTMLElement | null>
): (e: MouseEvent<HTMLDivElement>) => void {
  const { snapshot, activeBoardId, setActiveBoard, closeEditor, openLinkTarget } = useStore()
  const folder = useProjectFolder()
  return useCallback(
    (e: MouseEvent<HTMLDivElement>): void => {
      const anchor = (e.target as HTMLElement).closest('a')
      if (!anchor) return

      const noteId = anchor.getAttribute('data-note-id')
      if (noteId !== null) {
        e.preventDefault()
        if (!anchor.classList.contains('broken')) onOpenNote?.(noteId)
        return
      }

      const subpath = anchor.getAttribute('data-zyx-link')
      if (subpath !== null) {
        e.preventDefault()
        if (anchor.classList.contains('broken') || !snapshot) return
        const project = anchor.getAttribute('data-zyx-project') ?? ''
        const r = resolveZyx({ project: unescapeAttr(project), subpath: unescapeAttr(subpath) }, snapshot.boards, folder)
        if (!r.ok) return
        const { boardId, item, heading } = r.resolved
        const target = boardId ?? snapshot.boards[0]?.board.id
        if (!target) return
        if (!item) {
          setActiveBoard(target)
          closeEditor()
          return
        }
        if (item.kind === 'card' && target === activeBoardId && !heading && onOpenNote) {
          onOpenNote(item.noteId)
          return
        }
        const opened =
          item.kind === 'card'
            ? { kind: 'note' as const, id: item.noteId }
            : { kind: item.kind === 'column' ? ('timeline' as const) : item.kind, id: item.id }
        openLinkTarget({ ...opened, boardId: target, ...(heading ? { heading } : {}) })
        return
      }

      // Footnote reference ↔ definition, both directions.
      const href = anchor.getAttribute('href') ?? ''
      if (href.startsWith('#fn')) {
        e.preventDefault()
        const root = scrollRoot?.current ?? e.currentTarget
        const target = root.querySelector(`[id="${CSS.escape(href.slice(1))}"]`)
        target?.scrollIntoView({ behavior: 'smooth', block: 'center' })
      }
    },
    [onOpenNote, scrollRoot, snapshot, folder, activeBoardId, setActiveBoard, closeEditor, openLinkTarget]
  )
}
