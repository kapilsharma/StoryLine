/**
 * Which calendars a card's date line shows (StoryLine#257, as Zyx Plot #59).
 *
 * Zyx Plot keeps this choice per board in its own plugin settings, so it never
 * reaches the project folder. StoryLine keeps it as an appearance setting,
 * `cardDateCalendars`, and a static export sets it with `--date-calendars`.
 * Empty = no date line, as in Zyx Plot; the hover tip shows every calendar
 * either way. Pure, no filesystem.
 */
import type { Calendar } from './calendar/calendars'
import { GREGORIAN } from './calendar/dates'

/** Every calendar a date line can show: Gregorian, then the project's own, in file order. */
export function dateCalendarNames(calendars: readonly Calendar[]): string[] {
  return [GREGORIAN, ...calendars.map((c) => c.name)]
}

/** The setting as the board uses it: known names only, in calendar order. */
export function shownDateCalendars(setting: readonly string[] | undefined, calendars: readonly Calendar[]): string[] {
  if (!setting?.length) return []
  return dateCalendarNames(calendars).filter((name) => setting.includes(name))
}

export type DateCalendarsResult = { ok: true; names: string[] } | { ok: false; error: string }

/**
 * Read `--date-calendars`: calendar names or short names (`CR`), any case,
 * separated by commas. Gregorian may also be written `AD`. Kept in calendar
 * order, whatever order they were typed in. An unknown one is an error that
 * lists the ones the project has, so a typo doesn't publish a site without dates.
 */
export function parseDateCalendars(text: string, calendars: readonly Calendar[]): DateCalendarsResult {
  const asked = text
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean)
  const key = (s: string): string => s.toLowerCase()
  const byKey = new Map<string, string>([
    [key(GREGORIAN), GREGORIAN],
    ['ad', GREGORIAN]
  ])
  for (const c of calendars) {
    byKey.set(key(c.name), c.name)
    if (c.short) byKey.set(key(c.short), c.name)
  }
  const unknown = asked.filter((s) => !byKey.has(key(s)))
  if (unknown.length > 0) {
    const known = [GREGORIAN, ...calendars.map((c) => (c.short ? `${c.name} (${c.short})` : c.name))]
    return {
      ok: false,
      error: `--date-calendars: no calendar called ${unknown.map((s) => `"${s}"`).join(', ')}. This project has: ${known.join(', ')}.`
    }
  }
  const picked = new Set(asked.map((s) => byKey.get(key(s))!))
  return { ok: true, names: dateCalendarNames(calendars).filter((n) => picked.has(n)) }
}
