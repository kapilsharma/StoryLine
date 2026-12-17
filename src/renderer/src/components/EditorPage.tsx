import { useEffect, useRef, useState } from 'react'
import type { Note } from '@shared/types'
import type { EntityBodyKind } from '@shared/ipc'
import { useStore, type EditorTarget } from '../store'
import { BlockPreview } from './BlockPreview'
import { WordCount } from './WordCount'
import { useAssetInsert } from './useAssetInsert'
import { CardImageField } from './CardImageField'
import { useWikiLinkComplete } from './useWikiLinkComplete'
import { findHeading } from '@shared/deepLink'
import { markdownHeadings } from '../lib/zyxLinks'
import {
  HEADING_LEVELS,
  INLINE_TOOLS,
  headingLevelAt,
  insertAt,
  setHeading,
  toggleInline,
  type HeadingLevel,
  type MdSelection
} from '../lib/mdFormat'

const parseTags = (s: string): string[] => s.split(',').map((t) => t.trim()).filter(Boolean)

/**
 * The text as a textarea holds it: a textarea turns `\r\n` into `\n`. Loading it
 * that way keeps state and textarea equal, so React doesn't write the value back
 * on every render (which moves the caret, #244), and offsets agree. Typing saved
 * `\n` before too, as the body always came from the textarea.
 */
const asTextarea = (s: string): string => s.replace(/\r\n?/g, '\n')

/** The body to save: the text as read when it is unchanged, so its line endings stay as they were. */
const bodyToSave = (edited: string, read: string): string => (edited === asTextarea(read) ? read : edited)

/**
 * Dedicated fullscreen markdown editor (Feature 12). Edits a note (title, tags,
 * body) or a character/timeline body, with a live preview. Preview side follows
 * the `previewPosition` setting. Auto-saves; Close returns to the prior view.
 */
export function EditorPage({ target }: { target: EditorTarget }): JSX.Element {
  const { kind, id } = target
  const {
    closeEditor,
    followEditorLink,
    editorBack,
    activeBoard,
    config,
    getNote,
    saveNote,
    getEntityBody,
    saveEntityBody,
    readOnly
  } = useStore()
  const previewOnLeft = (config?.settings.previewPosition ?? 'left') === 'left'
  const assets = useAssetInsert()

  const [title, setTitle] = useState('')
  const [tags, setTags] = useState('')
  const [hover, setHover] = useState('')
  const [image, setImage] = useState<string | undefined>(undefined)
  const [body, setBody] = useState('')
  const [loaded, setLoaded] = useState(false)
  // Caret position, mirrored into state only so the heading dropdown can show
  // the level of the line you are on. The textarea itself stays uncontrolled
  // where the selection is concerned.
  const [caret, setCaret] = useState(0)
  // The moving end of the selection — where the cursor actually is. The preview
  // highlights and follows its paragraph (Issue #201), as VS Code's does.
  const [head, setHead] = useState(0)
  const noteRef = useRef<Note | null>(null)
  const textareaRef = useRef<HTMLTextAreaElement | null>(null)
  const dirty = useRef(false)

  // Load the content for this target (component is keyed on the target, so this
  // runs once per open).
  useEffect(() => {
    let cancelled = false
    if (kind === 'note') {
      getNote(id)
        .then((n) => {
          if (cancelled) return
          noteRef.current = n
          setTitle(n.title)
          setTags((n.tags ?? []).join(', '))
          setHover(n.hover ?? '')
          setImage(n.image)
          setBody(asTextarea(n.body))
          setLoaded(true)
        })
        .catch(() => !cancelled && setLoaded(true))
    } else {
      getEntityBody(kind, id)
        .then((b) => !cancelled && (setBody(asTextarea(b)), setLoaded(true)))
        .catch(() => !cancelled && setLoaded(true))
    }
    return () => {
      cancelled = true
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // A Zyx Plot link to a heading (#244): once loaded, put the caret on it. The
  // preview follows the caret's block, so it scrolls there too. Matched the way
  // Zyx Plot and Obsidian match a heading link (`A#B` is B under A).
  useEffect(() => {
    if (!loaded || !target.heading) return
    const headings = markdownHeadings(body)
    const i = findHeading(headings, target.heading)
    if (i < 0) return
    // `body` is already as the textarea holds it (asTextarea), so its offsets are the textarea's.
    const at = headings[i].offset
    setCaret(at)
    setHead(at)
    requestAnimationFrame(() => {
      const el = textareaRef.current
      if (!el) return
      // Selection first, then focus: the browser scrolls the textarea to its
      // caret on focus, not on a selection set while it already has focus.
      el.blur()
      el.setSelectionRange(at, at)
      el.focus()
    })
    // Only when the note first arrives, not on every keystroke.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loaded])

  // Debounced auto-save. Skipped entirely when read-only: you can still type and
  // watch the preview, but firing a doomed save every second would just spam the
  // error toast.
  const save = async (): Promise<void> => {
    if (readOnly || !dirty.current || !loaded) return
    dirty.current = false
    if (kind === 'note' && noteRef.current) {
      await saveNote({
        ...noteRef.current,
        title: title.trim() || noteRef.current.title,
        tags: parseTags(tags),
        hover: hover.trim() || undefined,
        body: bodyToSave(body, noteRef.current.body)
      })
    } else if (kind !== 'note') {
      await saveEntityBody(kind as EntityBodyKind, id, body)
    }
  }

  useEffect(() => {
    if (readOnly || !dirty.current || !loaded) return
    const timer = setTimeout(() => void save(), 900)
    return () => clearTimeout(timer)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [title, tags, hover, body])

  /**
   * Leave this note — closing, going Back, or following a wiki-link (#219).
   * Saves first rather than leaving it to the debounce: the timer dies with the
   * page, and the next note may read this one back from disk (Back).
   */
  const leave = (go: () => void): void => {
    void save().finally(go)
  }


  // An image card's picture (#218) is a pick, not typing: saved at once, and put
  // on the ref so the next debounced save carries it rather than undoing it.
  const changeImage = (next: string | undefined): void => {
    setImage(next)
    if (readOnly || !noteRef.current) return
    noteRef.current = { ...noteRef.current, image: next }
    saveNote({
      ...noteRef.current,
      title: title.trim() || noteRef.current.title,
      tags: parseTags(tags),
      hover: hover.trim() || undefined,
      body: bodyToSave(body, noteRef.current.body)
    })
  }

  const displayName =
    kind === 'note'
      ? title
      : kind === 'character'
        ? (activeBoard?.characters.find((c) => c.id === id)?.name ?? id)
        : kind === 'colgroup'
          ? (activeBoard?.colGroups.find((g) => g.id === id)?.label ?? id)
          : (activeBoard?.timeline.find((t) => t.id === id)?.label ?? id)

  /** Where the textarea's selection is right now, falling back to the end. */
  const selection = (): MdSelection => {
    const el = textareaRef.current
    return {
      text: body,
      start: el ? el.selectionStart : body.length,
      end: el ? el.selectionEnd : body.length
    }
  }

  /**
   * Run one of the pure edits from `lib/mdFormat` over the current selection and
   * write the result back, restoring focus and the selection the edit asks for
   * once React has re-rendered — otherwise clicking a toolbar button would leave
   * the caret at the end of the note.
   */
  const applyEdit = (edit: (sel: MdSelection) => MdSelection): void => {
    const next = edit(selection())
    dirty.current = true
    setBody(next.text)
    setCaret(next.start)
    setHead(next.end)
    requestAnimationFrame(() => {
      const el = textareaRef.current
      if (!el) return
      el.focus()
      el.setSelectionRange(next.start, next.end)
    })
  }

  /** Mirror the textarea's selection into state after a change or caret move. */
  const trackCaret = (el: HTMLTextAreaElement): void => {
    setCaret(el.selectionStart)
    setHead(el.selectionDirection === 'backward' ? el.selectionStart : el.selectionEnd)
  }

  const links = useWikiLinkComplete({
    selfId: kind === 'note' ? id : undefined,
    apply: (next) => applyEdit(() => next)
  })

  /** Put markdown for an imported asset into the text at the caret (Issue #61). */
  const insertMarkdown = (markdown: string): void => applyEdit((sel) => insertAt(sel, markdown))

  const editorPane = (
    <div className="editor-pane">
      {!readOnly && (
        <div className="editor-tools">
          {/* Formatting shortcuts for people who don't write Markdown by hand
              (Issue #72). Underline is deliberately absent — Markdown has none;
              highlight is the equivalent emphasis the preview supports. */}
          <select
            className="editor-heading-select"
            aria-label="Heading level"
            value={String(headingLevelAt(body, caret))}
            onChange={(e) => {
              const level = Number(e.target.value) as HeadingLevel
              applyEdit((sel) => setHeading(sel, level))
            }}
          >
            {HEADING_LEVELS.map((level) => (
              <option key={level} value={level}>
                {level === 0 ? 'Normal text' : `Heading ${level}`}
              </option>
            ))}
          </select>
          {INLINE_TOOLS.map(({ format, label, title }) => (
            <button
              key={format}
              className={`btn small md-tool md-tool-${format}`}
              title={title}
              aria-label={title.split('  ')[0]}
              onClick={() => applyEdit((sel) => toggleInline(sel, format))}
            >
              {label}
            </button>
          ))}
          <button
            className="btn small"
            onClick={async () => {
              const markdown = await assets.pick()
              if (markdown) insertMarkdown(markdown)
            }}
            title="Add an image or PDF — it is copied into this board's assets folder"
          >
            + Image
          </button>
          <span className="muted small">…or paste / drop a file into the text.</span>
        </div>
      )}
      {assets.error && <p className="small error">{assets.error}</p>}
      <textarea
        ref={textareaRef}
        className="editor-textarea"
        value={body}
        onChange={(e) => {
          dirty.current = true
          setBody(e.target.value)
          trackCaret(e.target)
          links.track(e.target)
        }}
        onSelect={(e) => {
          trackCaret(e.target as HTMLTextAreaElement)
          links.track(e.target as HTMLTextAreaElement)
        }}
        onKeyDown={links.onKeyDown}
        onBlur={links.close}
        onPaste={(e) => {
          const files = Array.from(e.clipboardData.files)
          if (files.length === 0 || readOnly) return
          e.preventDefault()
          void assets.importFiles(files, insertMarkdown)
        }}
        onDragOver={(e) => {
          if (!readOnly && e.dataTransfer.types.includes('Files')) e.preventDefault()
        }}
        onDrop={(e) => {
          if (readOnly || e.dataTransfer.files.length === 0) return
          e.preventDefault()
          void assets.importFiles(e.dataTransfer.files, insertMarkdown)
        }}
        placeholder={loaded ? 'Write in Markdown…' : 'Loading…'}
        autoFocus
      />
      {links.menu}
    </div>
  )
  const previewPane = (
    <div className="editor-pane">
      <BlockPreview
        markdown={body}
        caret={head}
        className="editor-preview"
        onOpenNote={(noteId) => leave(() => followEditorLink(noteId))}
      />
    </div>
  )

  return (
    <div className="editor-page">
      <header className="editor-page-head">
        <button className="btn" onClick={() => leave(closeEditor)}>
          ‹ Close
        </button>
        {target.prev && (
          <button
            className="btn"
            onClick={() => leave(editorBack)}
            title="Back to the card you followed the link from"
          >
            ← Back
          </button>
        )}
        {kind === 'note' ? (
          <input
            className="editor-title-input"
            value={title}
            placeholder="Title"
            onChange={(e) => {
              dirty.current = true
              setTitle(e.target.value)
            }}
          />
        ) : (
          <h1 className="editor-title-static">{displayName}</h1>
        )}
        <span className="muted small autosave-hint">
          {readOnly ? 'Read-only — changes are not saved' : 'Auto-saves'}
        </span>
      </header>

      {kind === 'note' ? (
        <CardImageField
          className="editor-fields"
          image={image}
          onChange={changeImage}
          tags={
            <input
              className="editor-tags-input"
              value={tags}
              placeholder="tags, comma separated"
              onChange={(e) => {
                dirty.current = true
                setTags(e.target.value)
              }}
            />
          }
          hover={
            <textarea
              className="editor-hover-input"
              value={hover}
              rows={2}
              placeholder="hover text — a reminder shown when the mouse rests on the card (optional)"
              aria-label="Hover text"
              onChange={(e) => {
                dirty.current = true
                setHover(e.target.value)
              }}
            />
          }
        />
      ) : (
        <p className="muted small editor-frontmatter-hint">
          Editing the notes/research body. Fields (name, colour, etc.) are edited in the{' '}
          {kind === 'character' ? 'Characters' : 'Timeline'} tab.
        </p>
      )}

      <div className="editor-split">
        {previewOnLeft ? (
          <>
            {previewPane}
            {editorPane}
          </>
        ) : (
          <>
            {editorPane}
            {previewPane}
          </>
        )}
      </div>

      <footer className="editor-foot">
        <WordCount text={body} />
      </footer>
    </div>
  )
}
