import { useEffect, useMemo, useRef, useState } from 'react'
import type { Note } from '@shared/types'
import { cardStatuses } from '@shared/cardStatus'
import { useStore } from '../../store'
import { CardStatusSelect } from '../CardStatusSelect'
import { CardProgressSelect } from '../CardProgressSelect'
import { CardImage, CardImageField } from '../CardImageField'
import { usePrompt } from '../PromptModal'
import { LiveMarkdownEditor } from '../LiveMarkdownEditor'
import { WordCount } from '../WordCount'
import type { PanelTarget } from './BoardUiContext'

interface Props {
  target: PanelTarget
  onClose: () => void
  /** Follow a `[[wiki-link]]` or a `related:` entry — stays in the panel. */
  onOpenNote: (noteId: string) => void
  /** The panel's share of the page, set by the caller's divider drag. */
  style?: React.CSSProperties
}

const parseTags = (s: string): string[] => s.split(',').map((t) => t.trim()).filter(Boolean)

/**
 * The note beside the board (Issue #83).
 *
 * Replaces the modal that used to open over the grid. A popup was fine on a
 * board with six cards and unreadable on a board with sixty: the plot showed
 * through it, and the note you were reading sat in the middle of the thing it
 * was about. Here the note takes a draggable share of the page and the board
 * keeps the rest — infinite scroll means losing width costs nothing you cannot
 * scroll back to.
 *
 * Editing happens in place through {@link LiveMarkdownEditor}, so a typo spotted
 * while reading is fixed where it was spotted. The fullscreen editor is still one
 * button away for long stretches of writing.
 */
export function NoteSidePanel({ target, onClose, onOpenNote, style }: Props): JSX.Element {
  const {
    snapshot,
    activeBoard,
    getNote,
    saveNote,
    renameNote,
    getEntityBody,
    saveEntityBody,
    openEditor,
    revealCharacter,
    readOnly
  } = useStore()
  const ask = usePrompt()

  const [title, setTitle] = useState('')
  const [tags, setTags] = useState('')
  const [hover, setHover] = useState('')
  const [body, setBody] = useState('')
  const [status, setStatus] = useState<string | undefined>(undefined)
  const [progress, setProgress] = useState<number | undefined>(undefined)
  const [image, setImage] = useState<string | undefined>(undefined)
  const [loaded, setLoaded] = useState(false)
  const noteRef = useRef<Note | null>(null)
  const dirty = useRef(false)

  const character =
    target.kind === 'character'
      ? (activeBoard?.characters.find((c) => c.id === target.id) ?? null)
      : null
  // A column or group header's note is titled by its label.
  const columnLabel =
    target.kind === 'timeline'
      ? (activeBoard?.timeline.find((t) => t.id === target.id)?.label ?? target.id)
      : target.kind === 'colgroup'
        ? (activeBoard?.colGroups.find((g) => g.id === target.id)?.label ?? target.id)
        : null

  // The panel is keyed on its target by the caller, so this runs once per open.
  useEffect(() => {
    let cancelled = false
    if (target.kind === 'note') {
      getNote(target.id)
        .then((n) => {
          if (cancelled) return
          noteRef.current = n
          setTitle(n.title)
          setTags((n.tags ?? []).join(', '))
          setHover(n.hover ?? '')
          setBody(n.body)
          setStatus(n.status)
          setProgress(n.progress)
          setImage(n.image)
          setLoaded(true)
        })
        .catch(() => !cancelled && setLoaded(true))
    } else {
      getEntityBody(target.kind, target.id)
        .then((b) => !cancelled && (setBody(b), setLoaded(true)))
        .catch(() => !cancelled && setLoaded(true))
    }
    return () => {
      cancelled = true
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // Debounced auto-save, the same 900ms the fullscreen editor uses. Skipped
  // entirely when read-only: a doomed save every second would only spam the
  // error toast.
  useEffect(() => {
    if (readOnly || !dirty.current || !loaded) return
    const timer = setTimeout(() => {
      if (target.kind === 'note' && noteRef.current) {
        saveNote({
          ...noteRef.current,
          title: title.trim() || noteRef.current.title,
          tags: parseTags(tags),
          hover: hover.trim() || undefined,
          body
        })
      } else if (target.kind !== 'note') {
        saveEntityBody(target.kind, target.id, body)
      }
    }, 900)
    return () => clearTimeout(timer)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [title, tags, hover, body])

  // Escape closes the panel — but only once no block is open for editing, since
  // the editor's own Escape (leave this block) stops the event getting here.
  useEffect(() => {
    const onKey = (e: KeyboardEvent): void => {
      if (e.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])

  // A status is a pick, not typing, so it saves at once rather than on the
  // debounce — closing the panel straight after must not lose it. The ref is
  // updated too, so the next debounced save carries it rather than undoing it.
  const changeStatus = (next: string | undefined): void => {
    setStatus(next)
    saveMeta({ status: next })
  }

  // % complete (#165) is a pick too, saved the same way.
  const changeProgress = (next: number | undefined): void => {
    setProgress(next)
    saveMeta({ progress: next })
  }

  // So is the picture of an image card (#218) — chosen, or cleared by Text.
  const changeImage = (next: string | undefined): void => {
    setImage(next)
    saveMeta({ image: next })
  }

  const saveMeta = (patch: Partial<Pick<Note, 'status' | 'progress' | 'image'>>): void => {
    if (target.kind !== 'note' || !noteRef.current) return
    noteRef.current = { ...noteRef.current, ...patch }
    saveNote({
      ...noteRef.current,
      title: title.trim() || noteRef.current.title,
      tags: parseTags(tags),
      hover: hover.trim() || undefined,
      body
    })
  }

  const notes = activeBoard?.notes ?? []
  const related = useMemo(
    () =>
      (noteRef.current?.related ?? []).map((r) => {
        const id = r.file.replace(/\.md$/, '')
        return { id, comment: r.comment, exists: notes.some((n) => n.id === id), file: r.file }
      }),
    // Rebuilt when the loaded note changes, which `loaded` and the id track.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [loaded, target.id, notes]
  )

  const onRename = async (): Promise<void> => {
    if (target.kind !== 'note') return
    const newName = await ask({
      title: 'Rename note file',
      defaultValue: target.id,
      confirmLabel: 'Rename'
    })
    if (newName && newName.trim() && newName.trim() !== target.id) {
      await renameNote(target.id, newName.trim())
      onClose()
    }
  }

  const filePath =
    target.kind === 'note'
      ? `${target.id}.md`
      : `${target.kind === 'character' ? 'characters' : target.kind === 'timeline' ? 'timeline' : 'colgroups'}/${target.id}.md`

  return (
    <aside className="note-panel" aria-label="Note" style={style}>
      <header className="note-panel-head">
        {target.kind === 'character' ? (
          <h2 className="note-panel-title">
            <span className="swatch" style={{ background: character?.colour }} />{' '}
            {character?.name ?? target.id}
          </h2>
        ) : columnLabel !== null ? (
          <h2 className="note-panel-title">{columnLabel}</h2>
        ) : readOnly ? (
          <h2 className="note-panel-title">{title}</h2>
        ) : (
          <input
            className="note-title-input"
            value={title}
            placeholder="Title"
            aria-label="Note title"
            onChange={(e) => {
              dirty.current = true
              setTitle(e.target.value)
            }}
          />
        )}
        <div className="note-popup-head-actions">
          <button
            className="btn small"
            onClick={() => {
              openEditor(target.kind, target.id)
              // The board stays mounted under the fullscreen editor, so a panel left
              // open would come back showing the body from before the edit — and
              // typing into it would autosave that stale text over the new one. Close
              // it, as the popup does when you press Edit.
              onClose()
            }}
            title="Open the fullscreen editor"
          >
            ⤢ Editor
          </button>
          <button className="icon-btn" onClick={onClose} title="Close (Esc)">
            ✕
          </button>
        </div>
      </header>

      {target.kind === 'note' && loaded && (
        <div className="card-meta-row">
          <CardStatusSelect
            statuses={snapshot ? cardStatuses(snapshot.project) : []}
            value={status}
            disabled={readOnly}
            onChange={changeStatus}
          />
          <CardProgressSelect value={progress} disabled={readOnly} onChange={changeProgress} />
        </div>
      )}

      {target.kind === 'note' ? (
        readOnly ? (
          <>
            {image && <CardImage image={image} className="note-panel-image" />}
            {(noteRef.current?.tags ?? []).length > 0 && (
              <div className="tag-row">
                {(noteRef.current?.tags ?? []).map((t) => (
                  <span key={t} className="tag">
                    {t}
                  </span>
                ))}
              </div>
            )}
            {hover.trim() && (
              <p className="note-hover-text">
                <span className="muted">Hover text</span> {hover.trim()}
              </p>
            )}
          </>
        ) : (
          <CardImageField
            className="note-panel-fields"
            image={image}
            onChange={changeImage}
            tags={
              <input
                className="note-tags-input"
                value={tags}
                placeholder="tags, comma separated"
                aria-label="Tags"
                onChange={(e) => {
                  dirty.current = true
                  setTags(e.target.value)
                }}
              />
            }
            hover={
              <textarea
                className="note-hover-input"
                value={hover}
                rows={2}
                placeholder="hover text — shown when the mouse rests on the card (optional)"
                aria-label="Hover text"
                onChange={(e) => {
                  dirty.current = true
                  setHover(e.target.value)
                }}
              />
            }
          />
        )
      ) : target.kind === 'character' ? (
        <p className="muted small note-panel-hint">
          {/* The note only. Name, colour and dates are the character form's job,
              and repeating them here would make the panel a second, worse one. */}
          Editing the note. Fields live on the{' '}
          <button className="link-btn" onClick={() => revealCharacter(target.id)}>
            Characters tab
          </button>
          .
        </p>
      ) : (
        <p className="muted small note-panel-hint">
          Editing the note. Name and place in the structure are set on the Timeline tab.
        </p>
      )}

      <div className="note-panel-body">
        {!loaded ? (
          <p className="muted small">Loading…</p>
        ) : (
          <LiveMarkdownEditor
            value={body}
            readOnly={readOnly}
            onOpenNote={onOpenNote}
            noteId={target.kind === 'note' ? target.id : undefined}
            onChange={(next) => {
              dirty.current = true
              setBody(next)
            }}
          />
        )}

        {related.length > 0 && (
          <div className="related-list">
            <h3>Related</h3>
            <ul>
              {related.map((r) => (
                <li key={r.file}>
                  {r.exists ? (
                    <button className="link-btn" onClick={() => onOpenNote(r.id)}>
                      {r.id}
                    </button>
                  ) : (
                    <span className="muted">{r.file} (missing)</span>
                  )}
                  {r.comment && <span className="related-comment"> — {r.comment}</span>}
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>

      <footer className="note-panel-foot">
        {loaded && <WordCount text={body} />}
        <span className="muted small autosave-hint">
          {readOnly ? 'Read-only' : 'Auto-saves'} · <code>{filePath}</code>
        </span>
        {target.kind === 'note' && !readOnly && (
          <button className="btn small" onClick={onRename}>
            Rename file
          </button>
        )}
      </footer>
    </aside>
  )
}
