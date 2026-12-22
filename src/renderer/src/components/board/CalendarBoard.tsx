import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import type { BoardData } from '@shared/ipc'
import type { Board, Place } from '@shared/types'
import type { Calendar } from '@shared/calendar/calendars'
import { fromOf, lifeOf, spanLines, type DatePoint } from '@shared/calendar/dates'
import { DEFAULT_BREAKS, foldLabel, rulerTicks } from '@shared/calendar/timeScale'
import { cardStatuses } from '@shared/cardStatus'
import { cardColors } from '@shared/cardColor'
import { placeOf } from '@shared/places'
import {
  ageAt,
  calendarLayout,
  lineCharacter,
  type CalItem,
  type CalLine
} from '@renderer/lib/calendar/calendarLayout'
import { useStore } from '../../store'
import { useBoardUi } from './BoardUiContext'
import { CardHoverTipHost, hideCardHoverTip, showCardHoverTip } from './CardHoverTip'
import { withCardFilters, withFilters, withPlaceFilter } from './grid-utils'

/**
 * A board drawn as a calendar (StoryLine#257, Zyx Plot #60): the same rows and
 * cards as the grid, with time to scale like a Gantt chart. Read-only: in Zyx
 * Plot the dates are set and dragged (#61); here a click opens the card's note.
 *
 * The layout is Zyx Plot's own (`lib/calendar/calendarLayout.ts`). What Zyx
 * Plot keeps per board in its plugin settings (folded stretches, which rulers,
 * the zoom) never reaches the project folder, so this view uses Zyx Plot's
 * defaults: automatic folds, every calendar's ruler, and fit to the window.
 */

/** Sizes, px, as Zyx Plot's: a row's name, one ruler, one lane. */
const HEAD = 170
const RULER = 24
const LANE = 28
const PAD = 4
const PPY_MIN = 1e-5
const PPY_MAX = 400
/** A day about 40 px wide, for boards with month or day dates (Zyx Plot #105). */
const PPY_MAX_FINE = 15000
const NO_PLACES: Place[] = []
const NO_CALENDARS: Calendar[] = []

/** True when a card on the board has a date: then the Calendar view is offered. */
export function boardHasDates(data: Pick<BoardData, 'board' | 'notes'>): boolean {
  const dated = new Set(data.notes.filter((n) => n.date?.trim()).map((n) => n.uid))
  return data.board.cards.some((c) => dated.has(c.noteUid))
}

export function CalendarBoard({ data }: { data: BoardData }): JSX.Element {
  const { snapshot, config, readOnly, saveBoard } = useStore()
  const { rowFilter, colFilter, statusFilter, progressFilter, placeFilter, openPanel } = useBoardUi()
  const calendars = snapshot?.calendars ?? NO_CALENDARS
  const places = snapshot?.places ?? NO_PLACES
  const theme = config?.settings.theme ?? 'light'
  const scrollRef = useRef<HTMLDivElement>(null)
  // The zoom: pixels per year, null = fit the dates to the window. Not saved.
  const [ppy, setPpy] = useState<number | null>(null)
  const [trayOpen, setTrayOpen] = useState(false)
  const [viewW, setViewW] = useState(0)
  // After a zoom: keep this year this far into the window.
  const anchor = useRef<{ year: number; offset: number } | null>(null)

  // A new board starts fitted, as the grid starts at its own zoom.
  useEffect(() => setPpy(null), [data.board.id])
  useEffect(() => () => hideCardHoverTip(), [])

  useLayoutEffect(() => {
    const el = scrollRef.current
    if (!el) return
    const measure = (): void => setViewW(el.clientWidth)
    measure()
    if (typeof ResizeObserver === 'undefined') return
    const ro = new ResizeObserver(measure)
    ro.observe(el)
    return () => ro.disconnect()
  }, [])

  // The same filters as the grid (#140, #182, #256).
  const statusIdsKey = (snapshot ? cardStatuses(snapshot.project) : []).map((s) => s.id).join('\n')
  const board = useMemo<Board>(() => {
    const byCard = withCardFilters(
      withFilters(data.board, rowFilter, colFilter),
      data.notes,
      new Set(statusIdsKey.split('\n')),
      statusFilter,
      progressFilter
    )
    return withPlaceFilter(byCard, data.notes, places, places.length > 0 ? placeFilter : new Set())
  }, [data.board, data.notes, rowFilter, colFilter, statusIdsKey, statusFilter, progressFilter, places, placeFilter])

  const layout = useMemo(
    () =>
      calendarLayout(data, board, calendars, {
        ppy,
        breaks: DEFAULT_BREAKS,
        // jsdom measures 0: lay out as for a usual window.
        fitWidth: (viewW || 1000) - HEAD - 24,
        swapped: false
      }),
    [data, board, calendars, ppy, viewW]
  )
  const { scale, lines, undated } = layout

  useLayoutEffect(() => {
    const el = scrollRef.current
    const a = anchor.current
    if (!el || !a || !scale) return
    anchor.current = null
    el.scrollLeft = Math.max(0, scale.x(a.year) + HEAD - a.offset)
  }, [scale])

  /** Zoom to `next` px per year, keeping the year `offset` px into the window where it is. */
  const zoomAround = (next: number, offset: number): void => {
    const el = scrollRef.current
    if (!scale || !el) return
    anchor.current = { year: scale.yearAt(el.scrollLeft + offset - HEAD), offset }
    setPpy(Math.max(PPY_MIN, Math.min(scale.fine ? PPY_MAX_FINE : PPY_MAX, next)))
  }
  const zoomBy = (factor: number): void => {
    if (scale) zoomAround(scale.ppy * factor, (scrollRef.current?.clientWidth ?? 0) / 2)
  }

  // Ctrl/Cmd + scroll zooms around the pointer, as on the grid. Not passive, so it can stop the page zooming.
  const wheel = useRef<(e: WheelEvent) => void>(() => {})
  wheel.current = (e: WheelEvent): void => {
    if (!(e.ctrlKey || e.metaKey) || !scale) return
    e.preventDefault()
    const box = scrollRef.current!.getBoundingClientRect()
    zoomAround(scale.ppy * (e.deltaY < 0 ? 1.25 : 0.8), e.clientX - box.left)
  }
  useEffect(() => {
    const el = scrollRef.current
    if (!el) return
    const on = (e: WheelEvent): void => wheel.current(e)
    el.addEventListener('wheel', on, { passive: false })
    return () => el.removeEventListener('wheel', on)
  }, [])

  const openNote = (noteId: string): void => openPanel({ kind: 'note', id: noteId })
  const toggleGroup = (group: string): void => {
    if (readOnly) return
    const b = data.board
    const collapsed = b.collapsedRowGroups.includes(group)
    void saveBoard({
      ...b,
      collapsedRowGroups: collapsed ? b.collapsedRowGroups.filter((g) => g !== group) : [...b.collapsedRowGroups, group]
    })
  }

  // Gregorian, then every calendar of the project: Zyx Plot's default rulers.
  const rulers: (Calendar | null)[] = [null, ...calendars]
  const timeLen = scale ? scale.width + 24 : 0
  const folds = scale ? scale.pieces.filter((p) => p.folded) : []

  const drawItem = (item: CalItem, born: DatePoint | null): JSX.Element => {
    const len = item.point ? 14 : Math.max(4, item.len)
    const colors = cardColors(item.noteColor, theme)
    const lines = spanLines(item.span, calendars).map((s) => `${s.name}: ${s.text}`)
    const age = ageAt(born, fromOf(item.span))
    const place = placeOf(
      data.notes.find((n) => n.id === item.noteId),
      places
    )
    const tip = [
      item.title,
      ...(place ? [`${place.icon} ${place.name}`] : []),
      ...lines,
      ...(age !== null && age >= 0 ? [`Age then: ${age}`] : [])
    ].join('\n')
    return (
      <div
        key={item.cardId}
        className={`cal-item ${item.point ? 'is-point' : 'is-bar'}${item.span.approx ? ' is-approx' : ''}`}
        data-card={item.cardId}
        style={{
          left: item.point ? item.t - 7 : item.t,
          width: len,
          top: PAD + item.lane * LANE,
          height: LANE - 4,
          ['--cal-colour' as string]: item.colour,
          ...(colors ? { ['--cal-bg' as string]: colors.background, ...(colors.text ? { color: colors.text } : {}) } : {})
        }}
        onMouseEnter={(e) => showCardHoverTip(e.currentTarget, tip)}
        onMouseLeave={hideCardHoverTip}
        onPointerDown={hideCardHoverTip}
        onClick={() => openNote(item.noteId)}
      >
        <span className="cal-title">{item.title}</span>
      </div>
    )
  }

  const drawLine = (line: CalLine): JSX.Element => {
    const l = line.line
    const across = line.lanes * LANE + PAD * 2
    const isGroup = l.kind === 'groupHeader'
    const h = isGroup ? LANE : across
    const key = l.kind === 'row' ? l.char.id : l.kind === 'groupHeader' || l.kind === 'groupRow' ? `g-${l.kind}-${l.group}` : `l-${l.index}`
    const person = lineCharacter(l)
    const born = person ? lifeOf(person, calendars).born : null
    return (
      <div key={key} className={`cal-line${line.pinned ? ' is-calendar-row' : ''}${isGroup ? ' is-group' : ''}`}>
        <div className="cal-head" style={{ width: HEAD, height: h }}>
          {l.kind === 'row' && (
            <>
              <span className="cal-swatch" style={{ ['--swatch' as string]: l.char.colour }} />
              <span className="cal-name" title={l.char.name}>
                {l.char.name}
              </span>
            </>
          )}
          {(l.kind === 'groupHeader' || l.kind === 'groupRow') && (
            <button
              className="cal-group"
              disabled={readOnly}
              title={`${l.kind === 'groupRow' ? 'Expand' : 'Collapse'} ${l.group}`}
              onClick={() => toggleGroup(l.group)}
            >
              {l.kind === 'groupRow' ? '▸' : '▾'} {l.group}
              {l.kind === 'groupRow' ? ` (${l.members.length})` : ''}
            </button>
          )}
        </div>
        <div className="cal-track" style={{ width: timeLen, height: h }}>
          {!isGroup && scale && (
            <>
              {/* Folded stretches cross every row; a person's life sits behind their cards. */}
              {folds.map((p) => (
                <div key={`f-${p.x}`} className="cal-fold" style={{ left: p.x, width: scale.x(p.to) - p.x, top: 0, height: across }} />
              ))}
              {line.life && (
                <div
                  className="cal-life"
                  title="Lifespan"
                  style={{ left: line.life.t, width: line.life.len, top: PAD, height: across - PAD * 2 }}
                />
              )}
              {line.items.map((item) => drawItem(item, born))}
            </>
          )}
        </div>
      </div>
    )
  }

  const pinned = lines.filter((l) => l.pinned)
  return (
    <div className="cal">
      <div className="cal-controls">
        <button className="toolbar-btn" disabled={!scale} title="Zoom out" onClick={() => zoomBy(0.5)}>
          −
        </button>
        <button
          className={`toolbar-btn${ppy === null ? ' active' : ''}`}
          disabled={!scale}
          title="Fit the dates to the window"
          onClick={() => setPpy(null)}
        >
          Fit
        </button>
        <button className="toolbar-btn" disabled={!scale} title="Zoom in (Ctrl + scroll also zooms)" onClick={() => zoomBy(2)}>
          +
        </button>
      </div>
      <div className="cal-scroll" ref={scrollRef} onScroll={hideCardHoverTip}>
        {!scale ? (
          <div className="cal-empty muted">No dated cards on this board{lines.length ? ' match the filters' : ''}.</div>
        ) : (
          <div className="cal-canvas">
            {/* Rulers, stuck to the top as the board scrolls. */}
            <div className="cal-rulers" style={{ width: timeLen + HEAD, height: rulers.length * RULER }}>
              <div className="cal-head cal-corner" style={{ width: HEAD, height: rulers.length * RULER }}>
                {rulers.map((cal) => (
                  <div key={cal ? cal.name : 'Gregorian'} className="cal-ruler-name" title={cal ? cal.name : 'Gregorian'}>
                    {cal ? cal.short : 'Gregorian'}
                  </div>
                ))}
              </div>
              <div className="cal-track" style={{ width: timeLen, height: rulers.length * RULER }}>
                {rulers.flatMap((cal, i) =>
                  rulerTicks(scale, cal, 90).map((tick) => (
                    <div
                      key={`${i}-${tick.x}`}
                      className="cal-tick"
                      style={{ left: tick.x, top: i * RULER, height: RULER }}
                    >
                      {tick.label}
                    </div>
                  ))
                )}
                {folds.map((p) => (
                  <div
                    key={`fl-${p.x}`}
                    className="cal-fold-label"
                    title={`Empty stretch folded: ${foldLabel(p)}`}
                    style={{ left: p.x, width: scale.x(p.to) - p.x, top: 0, height: rulers.length * RULER }}
                  >
                    {foldLabel(p)}
                  </div>
                ))}
              </div>
            </div>
            {/* Calendar rows (periods) pinned under the rulers, then every other row. */}
            {pinned.length > 0 && (
              <div className="cal-pinned" style={{ top: rulers.length * RULER }}>
                {pinned.map(drawLine)}
              </div>
            )}
            {lines.filter((l) => !l.pinned).map(drawLine)}
          </div>
        )}
      </div>
      {/* Cards with no date: nothing goes missing. One line until opened. */}
      {undated.length > 0 && (
        <div className={`cal-tray${trayOpen ? ' is-open' : ''}`}>
          <button
            className="cal-tray-toggle"
            aria-label={trayOpen ? 'Fold the list' : 'Show them all'}
            onClick={() => setTrayOpen((o) => !o)}
          >
            {trayOpen ? '▾' : '▸'}
          </button>
          <span className="cal-tray-label">Not dated ({undated.length})</span>
          {undated.map((u) => (
            <button key={u.cardId} className="chip cal-chip" data-card={u.cardId} onClick={() => openNote(u.noteId)}>
              {u.title}
            </button>
          ))}
        </div>
      )}
      <CardHoverTipHost />
    </div>
  )
}
