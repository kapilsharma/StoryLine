import { describe, it, expect } from 'vitest'
import type { Calendar } from '@shared/calendar/calendars'
import { parseDateCalendars, shownDateCalendars } from '@shared/dateCalendars'
import { normalizeDateCalendars } from '@shared/config'

// StoryLine#257: which calendars a card's date line shows, chosen at export.

const CR: Calendar = { name: 'Council Reckoning', short: 'CR', start: '6000 BC', yearLength: 1 }
const ST: Calendar = { name: 'Secundus Turns', short: 'ST', start: '60000 BC', yearLength: 40 }

describe('--date-calendars', () => {
  it('takes names or short names in any case, and keeps the calendars’ order', () => {
    expect(parseDateCalendars('st, gregorian', [CR, ST])).toEqual({ ok: true, names: ['Gregorian', 'Secundus Turns'] })
    expect(parseDateCalendars('Council Reckoning,AD,CR', [CR, ST])).toEqual({ ok: true, names: ['Gregorian', 'Council Reckoning'] })
  })

  it('means no date line when empty', () => {
    expect(parseDateCalendars('', [CR])).toEqual({ ok: true, names: [] })
    expect(parseDateCalendars(' , ', [CR])).toEqual({ ok: true, names: [] })
  })

  it('refuses a calendar the project doesn’t have, and lists the ones it has', () => {
    const r = parseDateCalendars('Gregorian,Visok', [CR])
    expect(r.ok).toBe(false)
    expect(!r.ok && r.error).toBe('--date-calendars: no calendar called "Visok". This project has: Gregorian, Council Reckoning (CR).')
  })
})

describe('the date line setting', () => {
  it('shows only calendars the project has, in their order', () => {
    expect(shownDateCalendars(['Secundus Turns', 'Gone', 'Gregorian'], [CR, ST])).toEqual(['Gregorian', 'Secundus Turns'])
    expect(shownDateCalendars(undefined, [CR])).toEqual([])
  })

  it('reads only a list of names from the config file', () => {
    expect(normalizeDateCalendars(['Gregorian', 3, ''])).toEqual(['Gregorian'])
    expect(normalizeDateCalendars('Gregorian')).toBeUndefined()
    expect(normalizeDateCalendars([])).toBeUndefined()
  })
})
