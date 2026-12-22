// @vitest-environment jsdom
import { describe, it, expect, vi } from 'vitest'
import { fireEvent, render, screen } from '@testing-library/react'
import type { ProjectSnapshot } from '@shared/ipc'
import type { Calendar } from '@shared/calendar/calendars'
import { cardDateLine, cardSpan, spanLines } from '@shared/calendar/dates'
import App from '@renderer/App'
import { baseConfig, makeApi, makeSnapshot } from './test-utils'

/**
 * StoryLine#257, step 2 (Zyx Plot #59): a card's dates on the board. A line
 * under the title in the calendars chosen at export, every calendar in the
 * hover tip, and ⚠ for a date that can't be read.
 */

const CR: Calendar = { name: 'Council Reckoning', short: 'CR', start: '6000 BC', yearLength: 1 }

const snapshot = (): ProjectSnapshot => ({
  ...makeSnapshot({
    board: {
      rowOrder: ['era', 'aeri'],
      rowGroupOrder: ['era', 'aeri'],
      colOrder: ['ch1', 'ch2'],
      members: ['era', 'aeri'],
      cards: [
        { id: 'c1', rowId: 'aeri', colStart: 'ch1', colEnd: 'ch1', noteUid: 'n_war' },
        { id: 'c2', rowId: 'aeri', colStart: 'ch2', colEnd: 'ch2', noteUid: 'n_odd' },
        { id: 'c3', rowId: 'aeri', colStart: 'ch2', colEnd: 'ch2', noteUid: 'n_none' },
        { id: 'c4', rowId: 'era', colStart: 'ch1', colEnd: 'ch2', noteUid: 'n_age' }
      ]
    },
    characters: [
      { id: 'era', type: 'character', name: 'Eras', colour: '#888888', rowKind: 'plot', calendarRow: true },
      { id: 'aeri', type: 'character', name: 'Aeri', colour: '#22c55e' }
    ],
    timeline: [
      { id: 'ch1', label: 'Chapter 1', order: 1 },
      { id: 'ch2', label: 'Chapter 2', order: 2 }
    ],
    notes: [
      { id: 'war', uid: 'n_war', title: 'The war', body: '', date: '1875-06', end: '1876' },
      { id: 'odd', uid: 'n_odd', title: 'Odd one', body: '', date: 'soon' },
      { id: 'none', uid: 'n_none', title: 'Undated', body: '' },
      { id: 'age', uid: 'n_age', title: 'The long age', body: '', date: '1800', end: '1900' }
    ]
  }),
  calendars: [CR]
})

async function boot(dateCalendars?: string[]): Promise<void> {
  const snap = snapshot()
  makeApi({
    openProject: vi.fn().mockResolvedValue(snap),
    reloadProject: vi.fn().mockResolvedValue(snap),
    getConfig: vi.fn().mockResolvedValue({
      recents: [],
      settings: { ...baseConfig.settings, ...(dateCalendars ? { cardDateCalendars: dateCalendars } : {}) }
    })
  })
  render(<App readOnly bootRoot={snap.root} />)
  await screen.findByText('The war', { exact: false })
}

function cardFor(title: string): HTMLElement {
  const el = screen.getByText(title, { exact: false }).closest('.board-card')
  if (!el) throw new Error(`no card for ${title}`)
  return el as HTMLElement
}
const dateLine = (title: string): string | null => cardFor(title).querySelector('.card-date')?.textContent ?? null

async function tipOf(title: string): Promise<string | null> {
  // Found once: a bar's tip holds its title too.
  const card = cardFor(title)
  fireEvent.mouseEnter(card)
  const text = (await screen.findByRole('tooltip')).textContent
  fireEvent.mouseLeave(card)
  return text
}

const war = cardSpan({ date: '1875-06', end: '1876' }, [CR])!

describe('dates on cards', () => {
  it('shows a date line in the chosen calendars, and none on an undated card', async () => {
    await boot(['Gregorian', 'Council Reckoning'])
    expect(dateLine('The war')).toBe(cardDateLine(war, [CR], ['Gregorian', 'Council Reckoning']))
    expect(dateLine('The war')).toContain('1875')
    expect(dateLine('Undated')).toBeNull()
  })

  it('shows no date line when the export chose none, as in Zyx Plot', async () => {
    await boot()
    expect(dateLine('The war')).toBeNull()
  })

  it('gives every calendar in the hover tip, whatever the date line shows', async () => {
    await boot()
    const expected = spanLines(war, [CR]).map((l) => `${l.name}: ${l.text}`).join('\n')
    expect(await tipOf('The war')).toBe(expected)
    expect(expected).toMatch(/^Gregorian: .*\nCouncil Reckoning: /)
  })

  it('marks a date it can’t read with ⚠️, and still shows the card', async () => {
    await boot(['Gregorian'])
    const icon = cardFor('Odd one').querySelector('.card-date-problem')
    expect(icon).not.toBeNull()
    expect(icon!.getAttribute('title')).toContain('Fix it in Zyx Plot')
    expect(cardFor('The war').querySelector('.card-date-problem')).toBeNull()
  })

  it('puts a calendar-row bar’s title and dates in its tip, with no date line', async () => {
    await boot(['Gregorian'])
    expect(dateLine('The long age')).toBeNull()
    expect(await tipOf('The long age')).toMatch(/^The long age\n\nGregorian: /)
  })
})
