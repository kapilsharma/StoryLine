import { Fragment, memo, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import type { Board, Card, Character, ColumnGroup, Note, Place } from '@shared/types'
import {
  ROW_HEADER_W_DEFAULT,
  ROW_HEADER_W_MAX_FRACTION,
  ROW_HEADER_W_MIN
} from '@shared/types'
import type { BoardData } from '@shared/ipc'
import { cardStatuses, findCardStatus } from '@shared/cardStatus'
import { cardColors, solidColors } from '@shared/cardColor'
import { cardImageActions, cardMenuGroups, type CardMenuPatch } from '@shared/cardMenu'
import { DEFAULT_SETTINGS } from '@shared/config'
import type { CardImageTitle } from '@shared/config'
import { desktopAssetResolver, staticAssetResolver } from '@shared/assets'
import { MANUSCRIPT_ROW_ID, cellKey, isManuscriptCard, manuscriptLevel } from '@shared/manuscript'
import { placeOf } from '@shared/places'
import type { Calendar } from '@shared/calendar/calendars'
import { GREGORIAN, cardDateLine, cardSpan, spanLines, storedDateProblems } from '@shared/calendar/dates'
import { anyColumnDated, columnSpans, type ColumnSpan } from '@shared/calendar/columnDates'
import { dependsLines, resolveDependsOn, type DependsLine } from '@renderer/lib/calendar/dependsOn'
import { isCalendarRow } from '@shared/types'
import { shownDateCalendars } from '@shared/dateCalendars'
import { useStore } from '../../store'
import { usePrompt } from '../PromptModal'
import { CardImageDialog } from '../CardImageField'
import { useBoardUi } from './BoardUiContext'
import { CardHoverTipHost, showCardHoverTip, hideCardHoverTip } from './CardHoverTip'
import {
  buildBoardLayout,
  columnWindow,
  imageCardHeight,
  markerKey,
  noteForCard,
  orderedColumnIds,
  removeBoardMember,
  reorderRowBlocks,
  reorderRowMember,
  rowWindow,
  withFilters,
  withCardFilters,
  withPlaceFilter,
  isBandLine
} from './grid-utils'
import type { PlacedCard, PlacedManuscriptCell, RowLine } from './grid-utils'

const MIME_MEMBER = 'application/x-znstoryline-row-member'
const MIME_BLOCK = 'application/x-znstoryline-row-block'

const BASE_COL_W = 160
// Compact default row height — fits ~2 lines of card text. Rows with an
// expanded card grow to fit (see the per-row track heights below).
const COMPACT_ROW_H = 66
const GROUPHEAD_LINE_H = 30
const GROUP_H = 26
const COLHEAD_H = 44
/** How long Ctrl+scroll must pause before the new zoom is written to disk (#129). */
const ZOOM_SAVE_DELAY = 150
/** Vertical gap between stacked cards, and above/below the stack (#66). */
const STACK_GAP = 6
/**
 * The timeline band (StoryLine#257, Zyx Plot #71): calendar rows are thin, their
 * cards one-line solid bars. The same sizes as Zyx Plot's, at 100% zoom.
 */
const BAND_ROW_H = 28
const BAND_CARD_H = 22
const BAND_GAP = 3
/** Columns rendered beyond each edge of the viewport, so a scroll shows no gap (#150). */
const OVERSCAN_COLS = 6
/** Row lines rendered beyond each edge of the viewport (#157). */
const OVERSCAN_ROWS = 4

/**
 * Coalesce rapid pointer-move updates to at most one per animation frame (#152).
 *
 * A card resize or header drag fires `mousemove` many times a second; each one
 * sets state that re-runs the layout and re-renders the grid. Throttling to the
 * frame means the preview updates at most ~60fps and never queues more work than
 * a frame can do. The latest event always wins. On pointer-up call `flush` to
 * apply that last event synchronously (so the end state is exact, not a frame
 * stale, and doesn't depend on the pointer-up coordinates), or `cancel` to drop
 * a pending frame without applying it.
 */
function rafThrottle<E>(fn: (e: E) => void): {
  run: (e: E) => void
  flush: () => void
  cancel: () => void
} {
  let raf: number | null = null
  let last: E | null = null
  let pending = false
  const stop = (): void => {
    if (raf != null) {
      cancelAnimationFrame(raf)
      raf = null
    }
  }
  return {
    run(e: E): void {
      last = e
      pending = true
      if (raf != null) return
      raf = requestAnimationFrame(() => {
        raf = null
        if (pending) {
          pending = false
          fn(last as E)
        }
      })
    },
    flush(): void {
      stop()
      if (pending) {
        pending = false
        fn(last as E)
      }
    },
    cancel(): void {
      stop()
      pending = false
      last = null
    }
  }
}

/** Stable empty list, so a board without groups doesn't re-run the layout memo every render. */
const NO_GROUPS: ColumnGroup[] = []
const NO_PLACES: Place[] = []
const NO_CALENDARS: Calendar[] = []
const NO_FILTER = new Set<string>()

/**
 * The id a line's height is tracked under — a character's, or the Manuscript
 * row's (#204) — or null for the lines that are always one fixed height.
 */
const lineRowId = (line: RowLine): string | null =>
  line.kind === 'row' ? line.char.id : line.kind === 'manuscript' ? MANUSCRIPT_ROW_ID : null

interface ContextMenu {
  cardId: string
  x: number
  y: number
}

/** Right-click on a row header. Hiding and removing are different things. */
interface RowMenu {
  charId: string
  name: string
  x: number
  y: number
}

interface Preview {
  cardId: string
  colStart: string
  colEnd: string
}

/**
 * A character's name in the fixed first column (#80).
 *
 * The name wraps to two lines by default and the expand button opens it out in
 * full. Whether it *needs* expanding is measured rather than guessed from the
 * length: the column is resizable and the name shares the line with a swatch
 * and a 📝, so no character count predicts the wrap.
 */
function RowHeadName({
  char,
  expanded,
  headerW,
  zoom,
  onOpenNote,
  onToggle
}: {
  char: Character
  expanded: boolean
  headerW: number
  zoom: number
  onOpenNote: () => void
  onToggle: () => void
}): JSX.Element {
  const nameRef = useRef<HTMLSpanElement>(null)
  const [clipped, setClipped] = useState(false)

  useEffect(() => {
    // Only measure while clamped — expanded, the name fits by definition, and
    // re-measuring would drop the button needed to collapse it again.
    if (expanded) return
    const el = nameRef.current
    if (el) setClipped(el.scrollHeight > el.clientHeight + 1)
  }, [expanded, char.name, char.hasNote, headerW, zoom])

  const name = (
    <span className="row-name-text" ref={nameRef}>
      {char.name}
    </span>
  )

  return (
    <>
      {/* Only a character who has a note is clickable (issue #41), and the 📝
          marks which those are — so the board never offers a click that opens
          nothing. */}
      {char.hasNote ? (
        <button className="row-name row-note" title={`Read ${char.name}’s note`} onClick={onOpenNote}>
          {name}
          <span className="row-note-icon" aria-hidden="true">
            📝
          </span>
        </button>
      ) : (
        <span className="row-name">{name}</span>
      )}
      {(clipped || expanded) && (
        <button
          className="row-expand"
          title={expanded ? 'Collapse name' : 'Show full name'}
          onClick={(e) => {
            e.stopPropagation()
            onToggle()
          }}
        >
          {expanded ? '⤡' : '⤢'}
        </button>
      )}
    </>
  )
}

/**
 * One plotted card. Memoised (#133) so a re-render of the grid — a hover, a
 * collapse, another card expanding, a menu opening — doesn't re-diff every card
 * on the board. All props are either the stable `PlacedCard` from the layout
 * memo, primitives, or callbacks the grid keeps stable with `useCallback`, so a
 * card re-renders only when something about *that* card changed.
 */
interface BoardCardProps {
  pc: PlacedCard
  gridRow: number
  /** This card's own height: the compact one, or the image one (#218). */
  cardH: number
  /**
   * Height of one stack level on this card's line — the image card height when
   * the line holds one (#218), so a text card stacked with an image card still
   * lands on its own level.
   */
  slotH: number
  lineDepth: number
  /** Resolved picture URL for an image card (#218); undefined = a text card. */
  image?: string
  /** Where an image card's title sits (#218). */
  imageTitle: CardImageTitle
  masked: boolean
  isExp: boolean
  expandable: boolean
  hoverText?: string
  /** The author's own hover text is set (#116): the ℹ️ marker. A place alone fills the tip but shows no ℹ️. */
  hasHoverNote?: boolean
  statusIcon?: string
  /** Where the card happens (StoryLine#256, Zyx Plot #115): its place's icon. */
  placeIcon?: string
  statusLabel?: string
  /** % complete, 0–100 (#165); undefined = not tracked, no bar. */
  progress?: number
  /**
   * The card's own background (#245): from the note's `color:`, as Zyx Plot
   * draws it. Plain strings rather than an object, so the memo holds.
   */
  cardBg?: string
  /** The text colour on `cardBg` (a hex colour); undefined keeps the normal text. */
  cardText?: string
  noteId?: string
  title: string
  hasBody: boolean
  hasLinks: boolean
  /** The card's dates in the board's chosen calendars (StoryLine#257, Zyx Plot #59); '' = no date line. */
  dateLine?: string
  /** Why a date can't be read (Zyx Plot #59): shown as ⚠️ before the title. '' = none. */
  dateProblem?: string
  /**
   * A bar in the timeline band (Zyx Plot #71): one solid colour, its title on
   * one line and nothing else, never expanded. `inset*` (px) start or end it
   * inside its first or last column (Zyx Plot #74).
   */
  band?: { fill: string; text: string; insetLeft: number; insetRight: number }
  /** The gap between stacked cards on this line. */
  stackGap?: number
  /**
   * A card shown inside a collapsed group (#161): it opens and hovers like any
   * card but can't be dragged, resized, expanded or edited from its menu, since
   * the cell under it stands for a whole group rather than one column.
   */
  readOnly?: boolean
  /**
   * A Manuscript-row card (#204): it snaps to its column, so it can't be dragged
   * or resized — but it opens, expands and has its menu like any other card.
   */
  fixed?: boolean
  onOpenNote: (noteId: string) => void
  onToggleReveal: (cardId: string) => void
  onToggleExpand: (cardId: string) => void
  onBeginResize: (e: React.PointerEvent, card: Card, edge: 'start' | 'end') => void
  onCardDragStart: (e: React.DragEvent, card: Card) => void
  onOpenMenu: (e: React.MouseEvent, cardId: string) => void
}

/** Gap between a card and its column's edges: `.board-card`'s side margin. */
const CARD_SIDE_MARGIN = 6

/**
 * The depends-on lines (Zyx Plot #75) as one SVG over the grid: from the end of
 * each earlier bar to the start of the bar that depends on it, red and dashed
 * when that bar starts first. Worked out from the layout, not measured, like
 * the row window; the same curves Zyx Plot draws.
 */
function DependsLines({
  lines,
  headerW,
  colW,
  lineTops,
  stackDepth,
  slotHOf,
  gapOf
}: {
  lines: DependsLine[]
  headerW: number
  colW: number
  lineTops: number[]
  stackDepth: Map<number, number>
  slotHOf: (lineIndex: number) => number
  gapOf: (lineIndex: number) => number
}): JSX.Element {
  const slotX = (slot: number): number => headerW + slot * colW
  // Along time: where a bar's start and end are drawn (its margins, #74 insets included).
  const startAt = (pc: PlacedCard): number =>
    slotX(pc.startSlot) + (pc.startFrac > 0 ? pc.startFrac * colW : CARD_SIDE_MARGIN)
  const endAt = (pc: PlacedCard): number =>
    slotX(pc.endSlot + 1) - (pc.endFrac < 1 ? (1 - pc.endFrac) * colW : CARD_SIDE_MARGIN)
  // Across: the middle of the bar, on its stack level.
  const middle = (pc: PlacedCard): number => {
    const top = lineTops[pc.lineIndex]
    const depth = stackDepth.get(pc.lineIndex) ?? 1
    if (depth === 1) return (top + lineTops[pc.lineIndex + 1]) / 2
    const h = slotHOf(pc.lineIndex)
    const gap = gapOf(pc.lineIndex)
    return top + gap + pc.stackIndex * (h + gap) + h / 2
  }
  return (
    <svg className="board-depends" aria-hidden="true" width={1} height={1}>
      <defs>
        {(['ok', 'late'] as const).map((kind) => (
          <marker
            key={kind}
            id={`dep-arrow-${kind}`}
            viewBox="0 0 8 8"
            refX="7"
            refY="4"
            markerWidth="7"
            markerHeight="7"
            orient="auto-start-reverse"
          >
            <path d="M0,0 L8,4 L0,8 z" className={`dep-head ${kind}`} />
          </marker>
        ))}
      </defs>
      {lines.map((line) => {
        const x1 = endAt(line.from)
        const y1 = middle(line.from)
        const x2 = startAt(line.to)
        const y2 = middle(line.to)
        const bend = Math.max(24, Math.abs(x2 - x1) / 2)
        const kind = line.late ? 'late' : 'ok'
        return (
          <path
            key={`${line.from.card.id}>${line.to.card.id}`}
            d={`M${x1},${y1} C${x1 + bend},${y1} ${x2 - bend},${y2} ${x2},${y2}`}
            className={`dep-line ${kind}`}
            markerEnd={`url(#dep-arrow-${kind})`}
            data-from={line.from.card.id}
            data-to={line.to.card.id}
          />
        )
      })}
    </svg>
  )
}

const BoardCard = memo(function BoardCard({
  pc,
  gridRow,
  cardH,
  slotH,
  lineDepth,
  image,
  imageTitle,
  masked,
  isExp,
  expandable,
  hoverText,
  hasHoverNote = false,
  statusIcon,
  placeIcon,
  statusLabel,
  progress,
  cardBg,
  cardText,
  noteId,
  title,
  hasBody,
  hasLinks,
  dateLine = '',
  dateProblem = '',
  band,
  stackGap = STACK_GAP,
  readOnly = false,
  fixed = false,
  onOpenNote,
  onToggleReveal,
  onToggleExpand,
  onBeginResize,
  onCardDragStart,
  onOpenMenu
}: BoardCardProps): JSX.Element {
  const card = pc.card
  const movable = !readOnly && !fixed
  // A hidden card hides its picture too — it would give the scene away (#67).
  const pictured = !!image && !masked
  const titleContent = band && !masked ? (
    title
  ) : masked ? (
    <span className="card-masked" aria-label="Hidden — click to reveal">
      • • •
    </span>
  ) : (
    <>
      {/* Where the scene stands, leftmost so a glance down a row reads as
          a progress bar (#108). */}
      {statusIcon && (
        <span className="card-status-icon" title={statusLabel}>
          {statusIcon}{' '}
        </span>
      )}
      {/* Where it happens (StoryLine#256): after the status, the name in the hover tip. */}
      {placeIcon && <span className="card-place-icon">{placeIcon} </span>}
      {/* A card whose note has a body opens onto more than its title, so
          it says so up front (#46). */}
      {hasBody && (
        <span className="card-note-icon" title="Has note details">
          📝{' '}
        </span>
      )}
      {/* A date that can't be read (Zyx Plot #59): the card still shows, with a warning. */}
      {dateProblem && (
        <span className="card-date-problem" title={dateProblem}>
          ⚠️{' '}
        </span>
      )}
      {/* With the title off (#218), the picture carries the card and only the
          markers stay, over its corner. */}
      {!(pictured && imageTitle === 'none') && title}
      {hasLinks && <span className="link-icon"> 🔗</span>}
    </>
  )
  const showBadges = pictured && imageTitle === 'none' && (!!statusIcon || !!placeIcon || hasBody || hasLinks || !!dateProblem)
  return (
    <div
      className={`board-card${pictured ? ' image-card' : ''}${progress !== undefined ? ' has-progress' : ''}${isExp ? ' expanded' : ''}${masked ? ' masked' : ''}${readOnly ? ' read-only' : ''}${fixed ? ' manuscript-card' : ''}${band ? ' band-card' : ''}`}
      draggable={movable}
      onDragStart={
        !movable
          ? undefined
          : (e) => {
              hideCardHoverTip()
              onCardDragStart(e, card)
            }
      }
      onMouseEnter={hoverText ? (e) => showCardHoverTip(e.currentTarget, hoverText) : undefined}
      onMouseLeave={hoverText ? hideCardHoverTip : undefined}
      onPointerDown={hoverText ? hideCardHoverTip : undefined}
      style={{
        gridColumn: `${pc.startSlot + 2} / ${pc.endSlot + 3}`,
        gridRow,
        height: isExp ? 'auto' : `${cardH}px`,
        ['--card-border' as string]: pc.colour,
        // Drawn by CSS (::after) so the bar adds no element to the board (#165).
        ...(progress !== undefined ? { ['--pct' as string]: `${progress}%` } : {}),
        // The card's colour (#245). Both backgrounds, so an expanded card keeps it,
        // and a masked card's stripes (drawn with --card-bg) take it too. The
        // outline stays the row's colour.
        ...(cardBg ? { ['--card-bg' as string]: cardBg, ['--card-bg-expanded' as string]: cardBg } : {}),
        ...(cardText ? { color: cardText } : {}),
        // Stacked rows lay their cards out from the top so the levels line up; a
        // lone card keeps centring (#66).
        ...(lineDepth > 1
          ? {
              alignSelf: 'start',
              marginTop: `${stackGap + pc.stackIndex * (slotH + stackGap)}px`
            }
          : {}),
        // A bar is filled and bordered in one colour, so it reads as a bar (#71).
        ...(band
          ? {
              ['--card-border' as string]: band.fill,
              ['--card-bg' as string]: band.fill,
              ['--card-bg-expanded' as string]: band.fill,
              color: band.text,
              ...(band.insetLeft > 0 ? { marginLeft: `${band.insetLeft}px` } : {}),
              ...(band.insetRight > 0 ? { marginRight: `${band.insetRight}px` } : {})
            }
          : {})
      }}
      onClick={() => {
        // In revision mode the first click is the reveal — opening the note would
        // give the answer away (#67).
        if (masked) {
          onToggleReveal(card.id)
          return
        }
        if (noteId) onOpenNote(noteId)
      }}
      onContextMenu={readOnly ? (e) => e.preventDefault() : (e) => onOpenMenu(e, card.id)}
    >
      {movable && (
        <span className="resize-handle left" onPointerDown={(e) => onBeginResize(e, card, 'start')} />
      )}
      {pictured ? (
        <div className={`card-image-body title-${imageTitle}`}>
          <img className="card-image" src={image} alt="" loading="lazy" draggable={false} />
          {imageTitle !== 'none' && <div className="card-title">{titleContent}</div>}
          {imageTitle !== 'none' && dateLine && <div className="card-date">{dateLine}</div>}
          {showBadges && <div className="card-image-badges">{titleContent}</div>}
        </div>
      ) : (
        <div className="card-content">
          <div className="card-title">{titleContent}</div>
          {/* Under the title (Zyx Plot #59): the card's dates in the chosen calendars. */}
          {dateLine && <div className="card-date">{dateLine}</div>}
        </div>
      )}
      {/* Says "rest the mouse here" (#116) — in the corner, so it sits in one
          place on every card and a glance down a row finds the ones with a hint. */}
      {hasHoverNote && (
        <span className="card-hover-icon" aria-label="Has hover text">
          ℹ️
        </span>
      )}
      {expandable && !readOnly && !(pictured && imageTitle === 'none') && (
        <button
          className="card-expand"
          title={isExp ? 'Collapse card' : 'Expand card'}
          onClick={(e) => {
            e.stopPropagation()
            onToggleExpand(card.id)
          }}
        >
          {isExp ? '⤡' : '⤢'}
        </button>
      )}
      {movable && (
        <span className="resize-handle right" onPointerDown={(e) => onBeginResize(e, card, 'end')} />
      )}
    </div>
  )
})

export function BoardGrid({ data }: { data: BoardData }): JSX.Element {
  const {
    snapshot,
    config,
    createCard,
    updateCard,
    deleteCard,
    saveBoard,
    openEditor,
    getNote,
    saveNote,
    readOnly
  } = useStore()
  const statuses = snapshot ? cardStatuses(snapshot.project) : []
  // Card colours (#245) are fixed shades per theme, as the app has no theme variables for them.
  const theme = config?.settings.theme ?? 'light'
  const ask = usePrompt()
  const board = data.board
  const characters = data.characters
  const timeline = data.timeline
  const notes = data.notes
  const colGroups = data.colGroups ?? NO_GROUPS
  const places = snapshot?.places ?? NO_PLACES
  // Dates (StoryLine#257, Zyx Plot #59): the project's calendars, and the ones the date line shows.
  const calendars = snapshot?.calendars ?? NO_CALENDARS
  const dateSetting = config?.settings.cardDateCalendars
  const shownCalendars = useMemo(() => shownDateCalendars(dateSetting, calendars), [dateSetting, calendars])

  const [menu, setMenu] = useState<ContextMenu | null>(null)
  // The card menu's image chooser (#235): which note, and its current image.
  const [imageFor, setImageFor] = useState<{ noteId: string; image: string | undefined } | null>(null)
  const [rowMenu, setRowMenu] = useState<RowMenu | null>(null)
  const [preview, setPreview] = useState<Preview | null>(null)
  // Live width while the header column is being dragged; null when it isn't.
  const [headerDrag, setHeaderDrag] = useState<number | null>(null)
  const {
    isExpanded,
    toggle: toggleExpand,
    registerCards,
    isRowExpanded,
    toggleRow,
    openPanel,
    rowFilter,
    colFilter,
    statusFilter,
    progressFilter,
    placeFilter,
    revising,
    isRevealed,
    toggleRevealed,
    revealMany
  } = useBoardUi()
  // With no places the Place dropdown is gone, so a filter left from before can't hide cards.
  const activePlaceFilter = places.length > 0 ? placeFilter : NO_FILTER
  // Both clicks that used to open a modal now open the side panel beside the
  // board (#83); `BoardsView` is what renders it. `openNote` is kept stable so
  // it can be a prop of the memoised card (#133).
  const openNote = useCallback((id: string): void => openPanel({ kind: 'note', id }), [openPanel])
  const openCharacterNote = (id: string): void => openPanel({ kind: 'character', id })
  const scrollRef = useRef<HTMLDivElement>(null)

  // Deferred zoom write (#129); see the zoom block below.
  const zoomTimer = useRef<ReturnType<typeof setTimeout> | null>(null)
  // The card hover tip (#111) now lives in an external store (CardHoverTip), so
  // showing or hiding a tip re-renders only the tip host, not the whole grid and
  // its thousands of cells (#133). Clear anything pending/shown on unmount.
  useEffect(
    () => () => {
      hideCardHoverTip()
      if (zoomTimer.current) clearTimeout(zoomTimer.current)
    },
    []
  )

  // Zoom writes are debounced (#129): a Ctrl+scroll gesture fires many wheel
  // events, and each saveBoard writes board.json and reloads the project. The new
  // zoom is shown at once from local state, and a single save is flushed once
  // scrolling pauses. `pendingZoom` is cleared by an effect only after the saved
  // board catches up, so the view never flickers back to the old value in between.
  const [pendingZoom, setPendingZoom] = useState<number | null>(null)
  const zoom = (pendingZoom ?? board.zoom) || 1
  const lastBoardId = useRef(board.id)
  useEffect(() => {
    // Switching boards (this component isn't remounted) must drop a pending zoom,
    // or the new board would render at the old board's in-flight value.
    if (lastBoardId.current !== board.id) {
      lastBoardId.current = board.id
      setPendingZoom(null)
    } else if (pendingZoom != null && board.zoom === pendingZoom) {
      // Saved board has caught up — hand the view back to the persisted value.
      setPendingZoom(null)
    }
  }, [board.id, board.zoom, pendingZoom])

  // The header column keeps the width the user dragged (#80). Unlike the data
  // columns it is deliberately not scaled by zoom: zoom is about how much of the
  // plot fits on screen, and the names have to stay readable either way.
  const headerW = headerDrag ?? board.rowHeaderWidth ?? ROW_HEADER_W_DEFAULT
  const colW = BASE_COL_W * zoom
  const rowH = COMPACT_ROW_H * zoom
  const cardH = Math.round(rowH - 16)

  // Tell the toolbar which cards exist on the active board (for expand-all).
  const cardIdsKey = board.cards.map((c) => c.id).join(',')
  useEffect(() => {
    registerCards(board.cards.map((c) => c.id))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cardIdsKey])
  // Card text scales with zoom so the amount of visible text is consistent
  // across zoom levels; base size is the user's setting.
  const cardFont = (config?.settings.cardFontSize ?? 13) * zoom
  // Image cards (#218): one height for every image card, from the settings.
  // Text cards beside them keep the compact height; only the row grows.
  const imageMaxH = config?.settings.cardImageMaxHeight ?? DEFAULT_SETTINGS.cardImageMaxHeight
  const imageTitle = config?.settings.cardImageTitle ?? DEFAULT_SETTINGS.cardImageTitle
  const imageCardH = Math.max(cardH, imageCardHeight(imageMaxH, zoom, imageTitle, cardFont))
  // The board's assets are served differently in the app and in a published site.
  const resolveAsset = readOnly ? staticAssetResolver : desktopAssetResolver

  // Apply the transient filters (#140 rows/columns, #182 cards), then any live
  // resize preview, before computing layout. Filtering goes first so the preview
  // still edits the one card by id; each just returns the board unchanged when
  // there's nothing to do.
  // `statuses` is a fresh array every render; key the memo on the ids instead.
  const statusIdsKey = statuses.map((s) => s.id).join('\n')
  const effectiveBoard = useMemo<Board>(() => {
    const byCard = withCardFilters(
      withFilters(board, rowFilter, colFilter),
      notes,
      new Set(statusIdsKey.split('\n')),
      statusFilter,
      progressFilter
    )
    const filtered = withPlaceFilter(byCard, notes, places, activePlaceFilter)
    if (!preview) return filtered
    return {
      ...filtered,
      cards: filtered.cards.map((c) =>
        c.id === preview.cardId ? { ...c, colStart: preview.colStart, colEnd: preview.colEnd } : c
      )
    }
  }, [board, preview, rowFilter, colFilter, notes, statusIdsKey, statusFilter, progressFilter, places, activePlaceFilter])

  // The project's Manuscript-row depth (#204); null when the project has none.
  const msLevel = snapshot ? manuscriptLevel(snapshot.project) : null
  // The Dates row (Zyx Plot #73): atop the timeline band, when a column or group has dates.
  const datesRow = useMemo(() => anyColumnDated(timeline, colGroups), [timeline, colGroups])
  const layout = useMemo(
    () => buildBoardLayout(effectiveBoard, characters, timeline, notes, colGroups, msLevel, datesRow),
    [effectiveBoard, characters, timeline, notes, colGroups, msLevel, datesRow]
  )
  const { cols, rows, fullCards, markers, loneCards, stackDepth, imageLines, manuscript } = layout
  // A line's stack-level height and its compact row height: taller on a line
  // that holds an image card (#218).
  // A thin line of the timeline band (Zyx Plot #71): a calendar row, a folded
  // group of them, or the Dates row. It never grows to fit an expanded card.
  const isBandAt = (lineIndex: number): boolean => {
    const line = rows.lines[lineIndex]
    return !!line && isBandLine(line)
  }
  const slotHOf = (lineIndex: number): number =>
    isBandAt(lineIndex) ? BAND_CARD_H * zoom : imageLines.has(lineIndex) ? imageCardH : cardH
  const rowHOf = (lineIndex: number): number =>
    isBandAt(lineIndex) ? BAND_ROW_H * zoom : imageLines.has(lineIndex) ? imageCardH + 16 : rowH
  const gapOf = (lineIndex: number): number => (isBandAt(lineIndex) ? BAND_GAP : STACK_GAP)
  /** A bar's one colour (Zyx Plot #71): the card's own, else its row's; and text that reads on it. */
  const bandColors = (cardColor: string | undefined, rowColour: string): { fill: string; text: string } =>
    solidColors(cardColor, rowColour, theme)
  // Zyx Plot #75: lines from the end of each earlier bar to the start of the one that depends on it.
  const depLines = useMemo(
    () => dependsLines(fullCards, (pc) => isBandAt(pc.lineIndex), notes),
    // isBandAt reads rows.lines.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [fullCards, rows.lines, notes]
  )
  /** The hover tip's lines about what a card depends on (#75); '' when nothing. */
  const dependsTip = (cardId: string, note: Note): string =>
    resolveDependsOn(note, notes)
      .map((d) => {
        const late = depLines.some((l) => l.to.card.id === cardId && l.from.note?.id === d.noteId && l.late)
        if (late) return `⚠️ Depends on “${d.name}”, but starts before it ends.`
        return d.noteId ? `Depends on “${d.name}”.` : `Depends on ${d.text} (not on this board).`
      })
      .join('\n')
  /** A column's or group's dates, every calendar on a line, for its tip (#73); '' when it has none. */
  const spanTip = (cs: ColumnSpan | undefined): string =>
    cs
      ? [cs.derived ? "From its columns' dates:" : '', ...spanLines(cs.span, calendars).map((l) => `${l.name}: ${l.text}`)]
          .filter(Boolean)
          .join('\n')
      : ''
  // Zyx Plot #73: each dated column's and group's span, for the Dates row.
  const colSpans = useMemo(() => columnSpans(timeline, colGroups, calendars), [timeline, colGroups, calendars])
  const fullOrder = useMemo(() => orderedColumnIds(timeline, colGroups), [timeline, colGroups])

  // unit id per slot (null for collapsed-group slots), for resize hit-testing.
  const unitIdBySlot = useMemo(
    () => cols.slots.map((s) => (s.kind === 'col' ? s.unit.id : null)),
    [cols]
  )

  // ── Grid virtualization (columns #150, rows #157) ──────────────────────────
  // Only the cells near the viewport are rendered. The full `gridTemplate*` is
  // kept, so every track still exists and the scroll size and track positions
  // are unchanged — off-screen headers, cells and cards are simply left out.
  // Columns are a fixed width (arithmetic window); rows vary in height, so the
  // row window works off measured line offsets (see `lineTops` below).
  // The window is null until the container is measured — meaning "render
  // everything" — so the board is never shown missing columns before the first
  // measurement (and jsdom, which never lays out, always renders all).
  type Win = { first: number; last: number }
  const slotCount = cols.slots.length
  const [colWin, setColWin] = useState<Win | null>(null)
  const recomputeColWin = useCallback(() => {
    const el = scrollRef.current
    if (!el) return
    const next = columnWindow(el.scrollLeft, el.clientWidth, headerW, colW, slotCount, OVERSCAN_COLS)
    setColWin((prev) => (prev && prev.first === next.first && prev.last === next.last ? prev : next))
  }, [colW, headerW, slotCount])

  // slot.index equals its position in cols.slots, so a slice is exactly the
  // slots whose index is in the window; a null window renders them all.
  const visibleSlots = useMemo(
    () => (colWin ? cols.slots.slice(colWin.first, colWin.last + 1) : cols.slots),
    [cols.slots, colWin]
  )
  /** True if a column span [startSlot, endSlot] touches the rendered window. */
  const inWindow = (startSlot: number, endSlot: number): boolean =>
    !colWin || (startSlot <= colWin.last && endSlot >= colWin.first)

  useEffect(() => {
    if (!menu) return
    const close = (): void => setMenu(null)
    window.addEventListener('click', close)
    return () => window.removeEventListener('click', close)
  }, [menu])

  useEffect(() => {
    if (!rowMenu) return
    const close = (): void => setRowMenu(null)
    window.addEventListener('click', close)
    return () => window.removeEventListener('click', close)
  }, [rowMenu])

  // One header row per level of grouping actually in use, then the column labels.
  // A board that uses a single level has none of the former (Issue #104).
  const headerRows = cols.depth + 1
  const colHeadRow = headerRows // 1-based grid row for the column-header line
  const dataRowBase = colHeadRow + 1

  // Rows containing an expanded card grow to fit; everything else stays compact.
  const expandedLines = useMemo(() => {
    const s = new Set<number>()
    for (const pc of fullCards) if (isExpanded(pc.card.id) && !isBandAt(pc.lineIndex)) s.add(pc.lineIndex)
    return s
    // isBandAt reads rows.lines.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fullCards, isExpanded, rows.lines])

  // ── Row virtualization (#157) ──────────────────────────────────────────────
  // Character ids whose row is auto-height right now (an expanded card or an
  // expanded name). These are the only rows whose height isn't known up front,
  // so they're the only ones that need measuring.
  const expandedRowIds = useMemo(() => {
    const s = new Set<string>()
    for (const line of rows.lines) {
      const id = lineRowId(line)
      if (id && !isBandLine(line) && (expandedLines.has(line.index) || isRowExpanded(id))) s.add(id)
    }
    return s
  }, [rows.lines, expandedLines, isRowExpanded])

  const rowHeights = useRef(new Map<string, number>())
  const [measureTick, setMeasureTick] = useState(0)

  // Cumulative pixel top of each line in the grid's own coordinates: tops[0] is
  // the sticky header band's height, tops[i]/tops[i+1] bound line i, tops[n] is
  // the board's full height. Fixed-height lines are exact; an auto-height
  // (expanded) row uses its measured height, falling back to the compact height
  // until measured. The branch logic mirrors `rowTracks` below — keep them in
  // step (rowTracks emits the CSS tracks; this gives the window the numbers).
  const lineTops = useMemo(() => {
    const tops = new Array<number>(rows.lines.length + 1)
    tops[0] = cols.depth * GROUP_H + COLHEAD_H
    for (let i = 0; i < rows.lines.length; i++) {
      const line = rows.lines[i]
      let h: number
      const id = lineRowId(line)
      if (line.kind === 'groupHeader') h = GROUPHEAD_LINE_H * zoom
      else if (id && expandedRowIds.has(id)) h = rowHeights.current.get(id) ?? rowHOf(line.index)
      else {
        const depth = id ? (stackDepth.get(line.index) ?? 1) : 1
        h = depth > 1 ? depth * slotHOf(line.index) + (depth + 1) * gapOf(line.index) : rowHOf(line.index)
      }
      tops[i + 1] = tops[i] + h
    }
    return tops
    // slotHOf/rowHOf are derived from imageLines, imageCardH, cardH and rowH.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rows.lines, expandedRowIds, zoom, rowH, cardH, imageLines, imageCardH, stackDepth, cols.depth, measureTick])

  const [rowWin, setRowWin] = useState<Win | null>(null)
  const recomputeRowWin = useCallback(() => {
    const el = scrollRef.current
    if (!el) return
    const next = rowWindow(el.scrollTop, el.clientHeight, lineTops, OVERSCAN_ROWS)
    setRowWin((prev) => (prev && prev.first === next.first && prev.last === next.last ? prev : next))
  }, [lineTops])

  // line.index equals its position in rows.lines, so a slice is exactly the
  // lines whose index is in the window; a null window renders them all.
  const visibleLines = useMemo(
    () => (rowWin ? rows.lines.slice(rowWin.first, rowWin.last + 1) : rows.lines),
    [rows.lines, rowWin]
  )

  // Recompute both windows before paint, on the container's own resizes, and on
  // scroll (at most once per animation frame).
  const recompute = useCallback(() => {
    recomputeColWin()
    recomputeRowWin()
  }, [recomputeColWin, recomputeRowWin])

  useLayoutEffect(() => {
    recompute()
    const el = scrollRef.current
    if (!el || typeof ResizeObserver === 'undefined') return
    const ro = new ResizeObserver(() => recompute())
    ro.observe(el)
    return () => ro.disconnect()
  }, [recompute])

  const scrollRaf = useRef<number | null>(null)
  const onBoardScroll = (): void => {
    hideCardHoverTip()
    if (scrollRaf.current != null) return
    scrollRaf.current = requestAnimationFrame(() => {
      scrollRaf.current = null
      recompute()
    })
  }
  useEffect(
    () => () => {
      if (scrollRaf.current != null) cancelAnimationFrame(scrollRaf.current)
    },
    []
  )

  // Measure the real height of the auto-height rows that are on screen and feed
  // it back into `lineTops` (#157). The set is small (only expanded rows) and a
  // row can only be expanded while it's visible, so its height is captured then
  // and kept even after it scrolls away. jsdom reports 0 and never ticks, so the
  // unmeasured fallback (render everything) stands in tests.
  useLayoutEffect(() => {
    const el = scrollRef.current
    if (!el || expandedRowIds.size === 0) return
    let changed = false
    el.querySelectorAll<HTMLElement>('.row-head[data-rowid]').forEach((head) => {
      const id = head.dataset.rowid
      if (!id || !expandedRowIds.has(id)) return
      const h = head.getBoundingClientRect().height
      if (h > 0 && Math.abs((rowHeights.current.get(id) ?? -1) - h) > 0.5) {
        rowHeights.current.set(id, h)
        changed = true
      }
    })
    if (changed) setMeasureTick((t) => t + 1)
  }, [expandedRowIds, zoom, rowWin, colWin, measureTick])

  const rowTracks = rows.lines
    .map((line) => {
      if (line.kind === 'groupHeader') return `${GROUPHEAD_LINE_H * zoom}px`
      const id = lineRowId(line)
      // A row grows to fit either an expanded card or an expanded header name.
      if (id && !isBandLine(line) && (expandedLines.has(line.index) || isRowExpanded(id)))
        return `minmax(${rowHOf(line.index)}px, auto)`
      // A row holding overlapping cards grows to fit the whole stack (#66).
      const depth = id ? (stackDepth.get(line.index) ?? 1) : 1
      if (depth > 1) return `${depth * slotHOf(line.index) + (depth + 1) * gapOf(line.index)}px`
      return `${rowHOf(line.index)}px`
    })
    .join(' ')

  const gridStyle: React.CSSProperties = {
    gridTemplateColumns: `${headerW}px repeat(${cols.slots.length}, ${colW}px)`,
    gridTemplateRows: `${`${GROUP_H}px `.repeat(cols.depth)}${COLHEAD_H}px ${rowTracks}`,
    ['--card-font' as string]: `${cardFont}px`,
    ['--card-image-h' as string]: `${Math.round(imageMaxH * zoom)}px`,
    ['--progress-0' as string]: config?.settings.progressColorStart ?? DEFAULT_SETTINGS.progressColorStart,
    ['--progress-100' as string]: config?.settings.progressColorEnd ?? DEFAULT_SETTINGS.progressColorEnd
  }

  // ── Toggles ──
  const toggleColGroup = (group: string): void => {
    const set = board.collapsedColGroups.includes(group)
      ? board.collapsedColGroups.filter((g) => g !== group)
      : [...board.collapsedColGroups, group]
    void saveBoard({ ...board, collapsedColGroups: set })
  }
  const toggleRowGroup = (group: string): void => {
    const set = board.collapsedRowGroups.includes(group)
      ? board.collapsedRowGroups.filter((g) => g !== group)
      : [...board.collapsedRowGroups, group]
    void saveBoard({ ...board, collapsedRowGroups: set })
  }
  const hideRow = (id: string): void => {
    void saveBoard({ ...board, hiddenRows: [...board.hiddenRows, id] })
  }
  /**
   * Take a character off this board without deleting them. Their file — and any
   * family-tree relations — survive; only their row, cards and place in the order
   * go. On a pre-v0.6.0 board this is also the action that stamps `members`.
   */
  const removeRow = (id: string): void => {
    void saveBoard(removeBoardMember(board, characters, id))
  }
  const hideCol = (id: string): void => {
    void saveBoard({ ...board, hiddenCols: [...board.hiddenCols, id] })
  }

  // ── Reorder rows / groups (drag headers) ──
  const allowDrop = (e: React.DragEvent): void => e.preventDefault()
  const onMemberDrop = (e: React.DragEvent, targetId: string): void => {
    const id = e.dataTransfer.getData(MIME_MEMBER)
    if (id) void saveBoard({ ...board, rowOrder: reorderRowMember(board, characters, id, targetId) })
  }
  const onBlockDrop = (e: React.DragEvent, targetKey: string): void => {
    const key = e.dataTransfer.getData(MIME_BLOCK)
    if (key) void saveBoard({ ...board, rowGroupOrder: reorderRowBlocks(board, characters, key, targetKey) })
  }

  // ── Zoom ──
  const onWheel = (e: React.WheelEvent): void => {
    // A zoom resizes the card under the tip, so the tip would point at nothing.
    hideCardHoverTip()
    if (!e.ctrlKey && !e.metaKey) return
    e.preventDefault()
    const next = Math.round(Math.min(2, Math.max(0.5, zoom * (1 - e.deltaY * 0.0015))) * 100) / 100
    setPendingZoom(next) // immediate visual update; the write is deferred below
    if (zoomTimer.current) clearTimeout(zoomTimer.current)
    zoomTimer.current = setTimeout(() => {
      zoomTimer.current = null
      void saveBoard({ ...board, zoom: next })
    }, ZOOM_SAVE_DELAY)
  }

  // ── Create / move / resize ──
  /**
   * Reveal a whole row or column at once, or put it back (#67).
   *
   * "Reveal" flips to "hide" once everything in the group is already showing, so
   * one control does both and you can re-hide a column to try it again.
   */
  const revealGroup = (ids: string[]): void => {
    if (ids.length === 0) return
    revealMany(ids, !ids.every((id) => isRevealed(id)))
  }
  const revealRow = (lineIndex: number): void =>
    revealGroup(fullCards.filter((pc) => pc.lineIndex === lineIndex).map((pc) => pc.card.id))
  const revealColumn = (slotIndex: number): void =>
    revealGroup(
      fullCards
        .filter((pc) => pc.startSlot <= slotIndex && pc.endSlot >= slotIndex)
        .map((pc) => pc.card.id)
    )

  const createAt = async (rowId: string, colId: string): Promise<void> => {
    const title = await ask({ title: 'New card', placeholder: 'Card title' })
    if (title && title.trim()) {
      createCard({ boardId: board.id, title: title.trim(), rowId, colStart: colId, colEnd: colId })
    }
  }

  /**
   * Start a Manuscript-row cell (#204): its note, titled after the column, then
   * straight into the fullscreen editor — the cell exists to be written in. The
   * editor opens once the new card arrives with the next snapshot.
   */
  const pendingManuscript = useRef<string | null>(null)
  const startManuscript = (cell: PlacedManuscriptCell): void => {
    if (readOnly || pendingManuscript.current) return
    pendingManuscript.current = cell.key
    createCard({
      boardId: board.id,
      title: cell.label,
      rowId: MANUSCRIPT_ROW_ID,
      colStart: cell.unitIds[0],
      colEnd: cell.unitIds[cell.unitIds.length - 1],
      cell: cell.ref
    }).catch(() => {
      pendingManuscript.current = null
    })
  }
  useEffect(() => {
    const key = pendingManuscript.current
    if (!key) return
    const card = board.cards.find((c) => isManuscriptCard(c) && c.cell && cellKey(c.cell) === key)
    const note = card && noteForCard(notes, card.noteUid)
    if (!note) return
    pendingManuscript.current = null
    openEditor('note', note.id)
  }, [board.cards, notes, openEditor])

  // Stable for the memoised card (#133) — it closes over nothing that changes.
  const onCardDragStart = useCallback((e: React.DragEvent, card: Card): void => {
    e.dataTransfer.setData('text/plain', card.id)
    e.dataTransfer.effectAllowed = 'move'
  }, [])

  // Stable context-menu opener for the memoised card (#133).
  const openCardMenu = useCallback((e: React.MouseEvent, cardId: string): void => {
    e.preventDefault()
    hideCardHoverTip()
    setMenu({ cardId, x: e.clientX, y: e.clientY })
  }, [])
  // The note of the card whose menu is open.
  const menuCard = menu ? board.cards.find((c) => c.id === menu.cardId) : undefined
  const menuNote = menuCard && noteForCard(notes, menuCard.noteUid)
  // Status, % complete and image from the card menu (#234, #235): one pick,
  // saved at once, as in the popup. The board's notes have no body, so the save starts from the
  // full note or it would empty the body.
  const saveFromMenu = async (noteId: string, patch: CardMenuPatch): Promise<void> => {
    const full = await getNote(noteId)
    await saveNote({ ...full, ...patch })
  }
  const onCellDrop = (e: React.DragEvent, rowId: string, colId: string): void => {
    e.preventDefault()
    const cardId = e.dataTransfer.getData('text/plain')
    const card = board.cards.find((c) => c.id === cardId)
    if (!card) return
    const a = fullOrder.indexOf(card.colStart)
    const b = fullOrder.indexOf(card.colEnd)
    const width = Math.abs(b - a)
    const startPos = fullOrder.indexOf(colId)
    const endPos = Math.min(fullOrder.length - 1, startPos + width)
    updateCard(board.id, { ...card, rowId, colStart: colId, colEnd: fullOrder[endPos] })
  }

  // Empty-cell click and drop are delegated to the grid container (#133): read
  // the cell under the event from its data attributes rather than binding a
  // handler to each of the board's thousands of cells. Collapsed cells keep
  // their own handler, so the `:not(.collapsed-cell)` guard skips them here.
  const cellFromEvent = (e: React.SyntheticEvent): { row: string; col: string } | null => {
    const el = (e.target as HTMLElement).closest<HTMLElement>('.cell:not(.collapsed-cell)')
    const row = el?.dataset.row
    const col = el?.dataset.col
    return row && col ? { row, col } : null
  }
  const onGridClick = (e: React.MouseEvent): void => {
    const msKey = (e.target as HTMLElement).closest<HTMLElement>('.manuscript-cell')?.dataset.cell
    if (msKey) {
      const cell = manuscript?.cells.find((c) => c.key === msKey)
      if (cell) startManuscript(cell)
      return
    }
    const hit = cellFromEvent(e)
    if (hit) void createAt(hit.row, hit.col)
  }
  const onGridDragOver = (e: React.DragEvent): void => {
    if (cellFromEvent(e)) e.preventDefault()
  }
  const onGridDrop = (e: React.DragEvent): void => {
    const hit = cellFromEvent(e)
    if (hit) onCellDrop(e, hit.row, hit.col)
  }

  // Wrapped so the memoised card (#133) keeps a stable handler across the common
  // re-renders (hover, expand, menu). Its deps only move on zoom/layout/data
  // changes — cases where the cards re-render anyway.
  const beginResize = useCallback(
    (e: React.PointerEvent, card: Card, edge: 'start' | 'end'): void => {
      e.preventDefault()
      e.stopPropagation()
      const grid = scrollRef.current
      if (!grid) return
      const slotAtX = (clientX: number): number => {
        const rect = grid.getBoundingClientRect()
        const x = clientX - rect.left + grid.scrollLeft - headerW
        return Math.min(cols.slots.length - 1, Math.max(0, Math.floor(x / colW)))
      }
      const applyMove = (ev: PointerEvent): void => {
        const unitId = unitIdBySlot[slotAtX(ev.clientX)]
        if (!unitId) return
        setPreview(
          edge === 'end'
            ? { cardId: card.id, colStart: card.colStart, colEnd: unitId }
            : { cardId: card.id, colStart: unitId, colEnd: card.colEnd }
        )
      }
      const move = rafThrottle(applyMove)
      const onUp = (): void => {
        move.flush() // apply the last move now, so the commit isn't a frame stale
        window.removeEventListener('pointermove', move.run)
        window.removeEventListener('pointerup', onUp)
        setPreview((p) => {
          if (p && p.cardId === card.id) {
            const a = fullOrder.indexOf(p.colStart)
            const b = fullOrder.indexOf(p.colEnd)
            updateCard(board.id, {
              ...card,
              colStart: fullOrder[Math.min(a, b)],
              colEnd: fullOrder[Math.max(a, b)]
            })
          }
          return null
        })
      }
      window.addEventListener('pointermove', move.run)
      window.addEventListener('pointerup', onUp)
    },
    [headerW, colW, cols.slots.length, unitIdBySlot, fullOrder, updateCard, board.id]
  )

  /**
   * Drag the corner's right edge to widen or narrow the row headers (#80).
   *
   * The maximum is half the *visible* board rather than a fixed px, so however
   * small the window is the plot itself always keeps half of it. Only the final
   * width is saved — the drag itself just previews.
   */
  const beginHeaderResize = (e: React.PointerEvent): void => {
    e.preventDefault()
    e.stopPropagation()
    const scroll = scrollRef.current
    if (!scroll) return
    const startX = e.clientX
    const startW = board.rowHeaderWidth ?? ROW_HEADER_W_DEFAULT
    // Floored, not rounded: half is a ceiling, so overshooting it by a pixel on
    // an odd-width window would be wrong in the one direction that matters.
    const maxW = Math.max(ROW_HEADER_W_MIN, Math.floor(scroll.clientWidth * ROW_HEADER_W_MAX_FRACTION))
    const applyMove = (ev: PointerEvent): void => {
      setHeaderDrag(Math.min(maxW, Math.max(ROW_HEADER_W_MIN, startW + ev.clientX - startX)))
    }
    const move = rafThrottle(applyMove)
    const onUp = (): void => {
      move.flush() // apply the last move now, so the saved width isn't a frame stale
      window.removeEventListener('pointermove', move.run)
      window.removeEventListener('pointerup', onUp)
      setHeaderDrag((w) => {
        if (w != null && w !== startW) void saveBoard({ ...board, rowHeaderWidth: w })
        return null
      })
    }
    window.addEventListener('pointermove', move.run)
    window.addEventListener('pointerup', onUp)
  }

  const resetHeaderWidth = (): void => {
    if ((board.rowHeaderWidth ?? ROW_HEADER_W_DEFAULT) !== ROW_HEADER_W_DEFAULT) {
      void saveBoard({ ...board, rowHeaderWidth: ROW_HEADER_W_DEFAULT })
    }
  }

  const empty = cols.slots.length === 0 || rows.lines.length === 0

  const renderCard = (pc: PlacedCard, gridRow: number, lineDepth: number, readOnly: boolean): JSX.Element => {
    const note = pc.note
    // A hidden card keeps its hint to itself too — it would give the answer
    // away just as opening it would (#67).
    const masked = revising && !isRevealed(pc.card.id)
    const status = findCardStatus(statuses, note?.status)
    // Where it happens (StoryLine#256): an icon before the title, its name in the
    // hover tip. Manuscript cards are about the text, so they have no place.
    const place = masked || isManuscriptCard(pc.card) ? null : placeOf(note, places)
    // Dates (Zyx Plot #59): a line under the title in the chosen calendars, every
    // calendar in the hover tip, and ⚠ when a date can't be read. A bar in the
    // timeline band (#71) has no room for a date line: its dates are in the tip.
    const band = isBandAt(pc.lineIndex)
    const span = masked || !note ? null : cardSpan(note, calendars)
    const dateLine = span && !band ? cardDateLine(span, calendars, shownCalendars) : ''
    const problems = masked || !note ? [] : storedDateProblems(note, calendars).map((p) => p.message)
    const dateTip = span ? spanLines(span, calendars).map((l) => `${l.name}: ${l.text}`).join('\n') : ''
    const title = note?.title ?? '(missing note)'
    // Zyx Plot #75: what the card depends on; ⚠ where its bar starts before the other ends.
    const depsTip = masked || !note ? '' : dependsTip(pc.card.id, note)
    const hoverText = masked
      ? undefined
      : [
          band ? title : '',
          note?.hover,
          place ? `${place.icon} ${place.name}` : '',
          dateTip,
          band ? problems.map((p) => `⚠️ ${p}`).join('\n') : '',
          depsTip
        ]
          .filter(Boolean)
          .join('\n\n') || undefined
    const image = note?.image ? resolveAsset(board.id, note.image) : undefined
    const colors = cardColors(note?.color, theme)
    return (
      <BoardCard
        // A lone card can show in more than one collapsed run (#161).
        key={readOnly ? `lone-${pc.card.id}-${pc.startSlot}` : pc.card.id}
        pc={pc}
        gridRow={gridRow}
        cardH={band ? slotHOf(pc.lineIndex) : image ? imageCardH : cardH}
        slotH={slotHOf(pc.lineIndex)}
        lineDepth={lineDepth}
        image={band ? undefined : image}
        imageTitle={imageTitle}
        masked={masked}
        isExp={!readOnly && !band && isExpanded(pc.card.id)}
        // Board cards show the title only; expand reveals a long title in full.
        expandable={!band && (note?.title?.length ?? 0) > 36}
        hoverText={hoverText}
        hasHoverNote={!masked && !band && !!note?.hover}
        statusIcon={status?.icon}
        placeIcon={place?.icon}
        statusLabel={status?.label}
        // Hidden with the title in revision mode, like the status icon.
        progress={masked || band ? undefined : note?.progress}
        cardBg={band ? undefined : colors?.background}
        cardText={band ? undefined : (colors?.text ?? undefined)}
        noteId={note?.id}
        title={title}
        hasBody={!!note?.hasBody}
        hasLinks={!!note?.related && note.related.length > 0}
        dateLine={dateLine}
        stackGap={gapOf(pc.lineIndex)}
        band={
          band
            ? {
                ...bandColors(note?.color, pc.colour),
                insetLeft: pc.startFrac > 0 ? pc.startFrac * colW : 0,
                insetRight: pc.endFrac < 1 ? (1 - pc.endFrac) * colW : 0
              }
            : undefined
        }
        dateProblem={band || problems.length === 0 ? '' : `${problems.join('\n')}\nFix it in Zyx Plot, with Date… in the card menu.`}
        readOnly={readOnly}
        fixed={isManuscriptCard(pc.card)}
        onOpenNote={openNote}
        onToggleReveal={toggleRevealed}
        onToggleExpand={toggleExpand}
        onBeginResize={beginResize}
        onCardDragStart={onCardDragStart}
        onOpenMenu={openCardMenu}
      />
    )
  }

  // Cards alone in a collapsed cell sit on its stripes instead of a "1" (#161).
  // They are centred in the cell whatever the row's stack depth.
  const lineLoneCards = (lineIndex: number, gridRow: number): JSX.Element[] =>
    loneCards
      .filter((pc) => pc.lineIndex === lineIndex && inWindow(pc.startSlot, pc.endSlot))
      .map((pc) => renderCard(pc, gridRow, 1, true))

  return (
    <div className="board-scroll" ref={scrollRef} onWheel={onWheel} onScroll={onBoardScroll}>
      {empty ? (
        <p className="muted placeholder">
          Add at least one column (timeline unit) and one row (character) to start plotting.
        </p>
      ) : (
        <div
          className="board-grid"
          style={gridStyle}
          onClick={onGridClick}
          onDragOver={onGridDragOver}
          onDrop={onGridDrop}
        >
          {/* corner */}
          <div className="grid-corner" style={{ gridColumn: 1, gridRow: `1 / ${headerRows + 1}` }} />

          {/* Zyx Plot #75: depends-on lines between the bars of the timeline band. */}
          {depLines.length > 0 && (
            <DependsLines
              lines={depLines}
              headerW={headerW}
              colW={colW}
              lineTops={lineTops}
              stackDepth={stackDepth}
              slotHOf={slotHOf}
              gapOf={gapOf}
            />
          )}

          {/* Grab rail for the header column's width (#80). It spans the whole
              boundary rather than sitting in the corner: the edge is as tall as
              the board, and a strip only as tall as one header cell is a target
              you have to already know about to find. The rail itself ignores the
              pointer so the row headers under it stay clickable. */}
          <div
            className="header-resize-rail"
            style={{ gridColumn: 1, gridRow: `1 / ${dataRowBase + rows.lines.length}` }}
          >
            <span
              className="header-resize"
              title="Drag to resize the row headers · double-click to reset"
              onPointerDown={beginHeaderResize}
              onDoubleClick={resetHeaderWidth}
            />
          </div>

          {/* column group headers: one row per level in use (Issue #104). The
              chevron collapses; the label opens the group's note — on a board
              that is the plotting surface, a group's note is read from here. */}
          {cols.headersByDepth.flatMap((row, depth) =>
            row
              .filter((h) => inWindow(h.startIndex, h.startIndex + h.span - 1))
              .map((h) => (
              <div
                key={`gh-${h.node.id}`}
                className={`col-group-head depth-${Math.min(depth, 2)}`}
                style={{
                  gridColumn: `${h.startIndex + 2} / ${h.startIndex + 2 + h.span}`,
                  gridRow: depth + 1,
                  // Each row sticks below the ones above it, not on top of them.
                  top: depth * GROUP_H
                }}
              >
                <button
                  className="chevron"
                  title={h.collapsed ? 'Expand' : 'Collapse'}
                  aria-label={`${h.collapsed ? 'Expand' : 'Collapse'} ${h.node.label}`}
                  onClick={() => toggleColGroup(h.node.id)}
                >
                  {h.collapsed ? '▸' : '▾'}
                </button>
                <button
                  className="col-group-label"
                  title={`Open the note for ${h.node.label}`}
                  onClick={() => openPanel({ kind: 'colgroup', id: h.node.id })}
                >
                  {h.node.label}
                  {h.node.hasNote && (
                    <span className="row-note-icon" aria-hidden="true">
                      {' '}
                      📝
                    </span>
                  )}
                </button>
              </div>
            ))
          )}

          {/* column headers (row colHeadRow) */}
          {visibleSlots.map((slot) =>
            slot.kind === 'col' ? (
              <div
                key={slot.unit.id}
                className="col-head"
                style={{ gridColumn: slot.index + 2, gridRow: colHeadRow, top: cols.depth * GROUP_H }}
                title={
                  revising
                    ? `Reveal or re-hide every card in ${slot.unit.label}`
                    : slot.unit.summary
                }
                onClick={() => {
                  if (!revising) return
                  revealColumn(slot.index)
                }}
                onContextMenu={(e) => {
                  e.preventDefault()
                  hideCol(slot.unit.id)
                }}
              >
                {/* A column with a note says so, and the label opens it — as a
                    character's name does on the row axis (#41). Not in revision
                    mode, where the click is the reveal and a note would give the
                    answer away (#67). */}
                {slot.unit.hasNote && !revising ? (
                  <button
                    className="col-name col-note"
                    title={`Read the note for ${slot.unit.label}`}
                    onClick={(e) => {
                      e.stopPropagation()
                      openPanel({ kind: 'timeline', id: slot.unit.id })
                    }}
                  >
                    {slot.unit.label}
                    <span className="row-note-icon" aria-hidden="true">
                      {' '}
                      📝
                    </span>
                  </button>
                ) : (
                  slot.unit.label
                )}
              </div>
            ) : (
              <div
                key={`cg-${slot.node.id}`}
                className="col-head collapsed"
                style={{ gridColumn: slot.index + 2, gridRow: colHeadRow, top: cols.depth * GROUP_H }}
                onClick={() => toggleColGroup(slot.node.id)}
                title={`Expand ${slot.node.label}`}
              >
                {slot.members.length} cols
              </div>
            )
          )}

          {/* rows (only the lines in the vertical window, #157) */}
          {visibleLines.map((line) => {
            const gridRow = dataRowBase + line.index

            if (line.kind === 'groupHeader') {
              return (
                <div
                  key={`rgh-${line.group}`}
                  className="row-group-head draggable"
                  style={{ gridColumn: `1 / ${cols.slots.length + 2}`, gridRow }}
                  draggable
                  onDragStart={(e) => e.dataTransfer.setData(MIME_BLOCK, line.group)}
                  onDragOver={allowDrop}
                  onDrop={(e) => onBlockDrop(e, line.group)}
                  onClick={() => toggleRowGroup(line.group)}
                  title="Click to collapse · drag to reorder group"
                >
                  <span className="row-group-label">
                    <span className="chevron">▾</span> {line.group}
                  </span>
                </div>
              )
            }

            if (line.kind === 'groupRow') {
              return (
                <Fragment key={`rgr-${line.group}`}>
                  <div
                    className={`row-head collapsed draggable${isBandLine(line) ? ' band-head' : ''}`}
                    style={{ gridColumn: 1, gridRow }}
                    draggable
                    onDragStart={(e) => e.dataTransfer.setData(MIME_BLOCK, line.group)}
                    onDragOver={allowDrop}
                    onDrop={(e) => onBlockDrop(e, line.group)}
                    onClick={() => toggleRowGroup(line.group)}
                    title="Click to expand · drag to reorder group"
                  >
                    <span className="chevron">▸</span>
                    <span className="row-name">
                      {/* Clamped like a character name, so a long group label
                          reads over two lines instead of one (#80). */}
                      <span className="row-name-text">
                        {line.group} ({line.members.length})
                      </span>
                    </span>
                  </div>
                  {visibleSlots.map((slot) => {
                    const count = markers.get(markerKey(line.index, slot.index))
                    return (
                      <div
                        key={`gr-${line.group}-${slot.index}`}
                        className="cell collapsed-cell"
                        style={{ gridColumn: slot.index + 2, gridRow }}
                        onClick={() => toggleRowGroup(line.group)}
                      >
                        {count && count > 1 ? <span className="marker">{count}</span> : null}
                      </div>
                    )
                  })}
                  {lineLoneCards(line.index, gridRow)}
                </Fragment>
              )
            }

            if (line.kind === 'manuscript') {
              if (!manuscript) return null
              return (
                <Fragment key={MANUSCRIPT_ROW_ID}>
                  <div
                    className="row-head manuscript-head"
                    data-rowid={MANUSCRIPT_ROW_ID}
                    style={{ gridColumn: 1, gridRow }}
                    title="The novel's prose, one cell per column at the level chosen in Settings"
                  >
                    <span className="row-name">
                      <span className="row-name-text">📖 Manuscript</span>
                    </span>
                  </div>
                  {visibleSlots.map((slot) => {
                    // A collapsed group gets its usual cell unless a wider
                    // manuscript cell is drawn across it.
                    if (slot.kind !== 'colGroup' || manuscript.coveredSlots.has(slot.index)) return null
                    const count = markers.get(markerKey(line.index, slot.index))
                    return (
                      <div
                        key={slot.node.id}
                        className="cell collapsed-cell"
                        style={{ gridColumn: slot.index + 2, gridRow }}
                        onClick={() => toggleColGroup(slot.node.id)}
                      >
                        {count && count > 1 ? <span className="marker">{count}</span> : null}
                      </div>
                    )
                  })}
                  {/* One cell per column at the chosen level; a filled one sits
                      under its card like any cell, but only an empty one starts
                      a note when clicked. */}
                  {manuscript.cells
                    .filter((c) => !c.folded && inWindow(c.startSlot, c.endSlot))
                    .map((c) => {
                      const writable = !c.filled && !readOnly
                      return (
                        <div
                          key={c.key}
                          className={`cell manuscript-cell${writable ? '' : ' read-only'}`}
                          data-cell={writable ? c.key : undefined}
                          style={{ gridColumn: `${c.startSlot + 2} / ${c.endSlot + 3}`, gridRow }}
                          title={writable ? `Start writing ${c.label}` : undefined}
                        />
                      )
                    })}
                  {fullCards
                    .filter((pc) => pc.lineIndex === line.index && inWindow(pc.startSlot, pc.endSlot))
                    .map((pc) => renderCard(pc, gridRow, stackDepth.get(line.index) ?? 1, false))}
                  {lineLoneCards(line.index, gridRow)}
                </Fragment>
              )
            }

            // The Dates row (Zyx Plot #73): each column's dates, atop the timeline band.
            if (line.kind === 'dates') {
              // In the calendars the date line shows; Gregorian when it shows none.
              const shown = shownCalendars.length > 0 ? shownCalendars : [GREGORIAN]
              return (
                <Fragment key="dates-line">
                  <div
                    className="row-head band-head dates-head"
                    style={{ gridColumn: 1, gridRow }}
                    title="When each column happens. Set in Zyx Plot."
                  >
                    <span className="dates-icon" aria-hidden="true">
                      📅
                    </span>
                    <span className="row-name">
                      <span className="row-name-text">Dates</span>
                    </span>
                  </div>
                  {visibleSlots.map((slot) => {
                    const id = slot.kind === 'col' ? slot.unit.id : slot.node.id
                    const label = slot.kind === 'col' ? slot.unit.label : slot.node.label
                    const cs = colSpans.get(id)
                    return (
                      <div
                        key={`dates-${id}`}
                        className={`cell dates-cell${cs?.derived ? ' derived' : ''}`}
                        style={{ gridColumn: slot.index + 2, gridRow }}
                        title={[label, spanTip(cs)].filter(Boolean).join('\n')}
                      >
                        <span className="dates-text">{cs ? cardDateLine(cs.span, calendars, shown) : ''}</span>
                      </div>
                    )
                  })}
                </Fragment>
              )
            }
            if (line.kind !== 'row') return null

            // normal character row
            const char = line.char
            // A calendar row (Zyx Plot #71) is a thin line of the band: it never grows.
            const band = isCalendarRow(char)
            const rowExpanded = !band && isRowExpanded(char.id)
            return (
              <Fragment key={char.id}>
                <div
                  className={`row-head draggable${rowExpanded ? ' expanded' : ''}${band ? ' band-head' : ''}`}
                  data-rowid={char.id}
                  style={{ gridColumn: 1, gridRow }}
                  draggable
                  onDragStart={(e) =>
                    line.group != null
                      ? e.dataTransfer.setData(MIME_MEMBER, char.id)
                      : e.dataTransfer.setData(MIME_BLOCK, char.id)
                  }
                  onDragOver={allowDrop}
                  onDrop={(e) => {
                    if (line.group != null) onMemberDrop(e, char.id)
                    else onBlockDrop(e, char.id)
                  }}
                  onContextMenu={(e) => {
                    e.preventDefault()
                    setRowMenu({ charId: char.id, name: char.name, x: e.clientX, y: e.clientY })
                  }}
                  title={band ? `${char.name}\nDrag to reorder · right-click for row options` : 'Drag to reorder · right-click for row options'}
                >
                  <span
                    className="swatch"
                    style={{ background: char.colour }}
                    title={revising ? `Reveal or re-hide ${char.name}'s cards` : undefined}
                    onClick={() => revising && revealRow(line.index)}
                  />
                  <RowHeadName
                    char={char}
                    expanded={rowExpanded}
                    headerW={headerW}
                    zoom={zoom}
                    onOpenNote={() => openCharacterNote(char.id)}
                    onToggle={() => toggleRow(char.id)}
                  />
                </div>

                <div
                  className="thread"
                  style={{
                    gridColumn: `2 / ${cols.slots.length + 2}`,
                    gridRow,
                    ['--thread' as string]: char.colour
                  }}
                />

                {visibleSlots.map((slot) => {
                  if (slot.kind === 'colGroup') {
                    const count = markers.get(markerKey(line.index, slot.index))
                    return (
                      <div
                        key={slot.node.id}
                        className="cell collapsed-cell"
                        style={{ gridColumn: slot.index + 2, gridRow }}
                        onClick={() => toggleColGroup(slot.node.id)}
                      >
                        {count && count > 1 ? <span className="marker">{count}</span> : null}
                      </div>
                    )
                  }
                  // No per-cell handlers (#133): click/drag are delegated to the
                  // grid container, which reads these data attributes. On a large
                  // board that removes ~3 listeners × thousands of cells.
                  return (
                    <div
                      key={slot.unit.id}
                      className="cell"
                      data-row={char.id}
                      data-col={slot.unit.id}
                      style={{ gridColumn: slot.index + 2, gridRow }}
                    />
                  )
                })}

                {fullCards
                  .filter((pc) => pc.lineIndex === line.index && inWindow(pc.startSlot, pc.endSlot))
                  .map((pc) => renderCard(pc, gridRow, stackDepth.get(line.index) ?? 1, false))}
                {lineLoneCards(line.index, gridRow)}
              </Fragment>
            )
          })}
        </div>
      )}

      <CardHoverTipHost />

      {imageFor && (
        <CardImageDialog
          image={imageFor.image}
          onChange={(image) => void saveFromMenu(imageFor.noteId, { image })}
          onClose={() => setImageFor(null)}
        />
      )}

      {menu && (
        <div className="context-menu" style={{ left: menu.x, top: menu.y }}>
          <button onClick={() => menuNote && openNote(menuNote.id)}>Open note</button>
          {menuNote && (
            <>
              <div className="context-menu-sep" />
              {cardMenuGroups(statuses, menuNote).map((group) => (
                <div
                  key={group.id}
                  className={[
                    'context-submenu',
                    // Near the right or bottom edge the list opens left or upward instead.
                    menu.x > window.innerWidth - 480 ? 'flip' : '',
                    menu.y > window.innerHeight / 2 ? 'up' : ''
                  ].join(' ')}
                >
                  {/* Hovering opens the list; a click on the item itself keeps the menu open. */}
                  <button className="context-submenu-item" onClick={(e) => e.stopPropagation()}>
                    {group.label}
                    <span className="context-submenu-arrow">▸</span>
                  </button>
                  <div className="context-menu">
                    {group.choices.map((c) => (
                      <button key={c.key} onClick={() => void saveFromMenu(menuNote.id, c.patch)}>
                        <span className="context-menu-check">{c.checked ? '✓' : ''}</span>
                        {c.icon && <span className="context-menu-icon">{c.icon}</span>}
                        {c.label}
                      </button>
                    ))}
                  </div>
                </div>
              ))}
              {cardImageActions(menuNote).map((a) => (
                <button
                  key={a.id}
                  onClick={() =>
                    a.patch
                      ? void saveFromMenu(menuNote.id, a.patch)
                      : setImageFor({ noteId: menuNote.id, image: menuNote.image })
                  }
                >
                  {a.label}
                </button>
              ))}
              <div className="context-menu-sep" />
            </>
          )}
          <button
            className="danger"
            onClick={() => {
              if (confirm('Delete this card? The note file is kept.')) deleteCard(board.id, menu.cardId)
            }}
          >
            Delete card
          </button>
        </div>
      )}

      {rowMenu && (
        <div className="context-menu" style={{ left: rowMenu.x, top: rowMenu.y }}>
          <button onClick={() => hideRow(rowMenu.charId)}>Hide row</button>
          <button
            className="danger"
            onClick={() => {
              // Not a delete, so no scary confirmation — but the cards do go, and
              // that is worth saying out loud before it happens.
              const hasCards = board.cards.some((c) => c.rowId === rowMenu.charId)
              if (
                !hasCards ||
                confirm(
                  `Take ${rowMenu.name} off this board? They stay in the project and on the family tree, but their cards on this board are removed.`
                )
              ) {
                removeRow(rowMenu.charId)
              }
            }}
          >
            Remove from this board
          </button>
        </div>
      )}

    </div>
  )
}
