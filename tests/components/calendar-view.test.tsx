// @vitest-environment jsdom
import { describe, it, expect, vi } from 'vitest'
import { fireEvent, render, screen } from '@testing-library/react'
import type { ProjectSnapshot } from '@shared/ipc'
import type { Calendar } from '@shared/calendar/calendars'
import App from '@renderer/App'
import { makeApi, makeSnapshot } from './test-utils'

/**
 * StoryLine#257, step 4 (Zyx Plot #60): the Calendar view, read-only. The
 * board's cards by their dates, time to scale, with a ruler per calendar.
 */

const CR: Calendar = { name: 'Council Reckoning', short: 'CR', start: '6000 BC', yearLength: 1 }

const snapshot = (dated = true): ProjectSnapshot => ({
  ...makeSnapshot({
    board: {
      rowOrder: ['aeri', 'era'],
      rowGroupOrder: ['aeri', 'era'],
      colOrder: ['ch1', 'ch2'],
      members: ['aeri', 'era'],
      cards: [
        { id: 'c-war', rowId: 'era', colStart: 'ch1', colEnd: 'ch2', noteUid: 'n_war' },
        { id: 'c-birth', rowId: 'aeri', colStart: 'ch1', colEnd: 'ch1', noteUid: 'n_birth' },
        { id: 'c-later', rowId: 'aeri', colStart: 'ch2', colEnd: 'ch2', noteUid: 'n_later' }
      ]
    },
    characters: [
      { id: 'aeri', type: 'character', name: 'Aeri', colour: '#22c55e' },
      { id: 'era', type: 'character', name: 'Eras', colour: '#3366cc', rowKind: 'plot', calendarRow: true }
    ],
    timeline: [
      { id: 'ch1', label: 'Chapter 1', order: 1 },
      { id: 'ch2', label: 'Chapter 2', order: 2 }
    ],
    notes: [
      { id: 'the-war', uid: 'n_war', title: 'The war', body: '', ...(dated ? { date: '1870', end: '1880' } : {}) },
      { id: 'birth', uid: 'n_birth', title: 'A birth', body: '', ...(dated ? { date: '1875' } : {}) },
      { id: 'later', uid: 'n_later', title: 'Some day', body: '' }
    ]
  }),
  calendars: [CR]
})

async function boot(snap = snapshot()): Promise<void> {
  makeApi({ openProject: vi.fn().mockResolvedValue(snap), reloadProject: vi.fn().mockResolvedValue(snap) })
  render(<App readOnly bootRoot={snap.root} />)
  await screen.findByText('The war', { exact: false })
}

const calendarButton = (): HTMLElement | null => screen.queryByTitle(/Calendar view/)

describe('the Calendar view', () => {
  it('is offered only on a board with a dated card', async () => {
    await boot(snapshot(false))
    expect(calendarButton()).toBeNull()
  })

  it('draws the cards by their dates, with a ruler per calendar', async () => {
    await boot()
    fireEvent.click(calendarButton()!)
    expect(document.querySelector('.board-grid')).toBeNull()
    const items = [...document.querySelectorAll('.cal-item')]
    expect(items.map((i) => i.getAttribute('data-card')).sort()).toEqual(['c-birth', 'c-war'])
    expect(document.querySelector('[data-card="c-war"]')).toHaveClass('is-bar')
    expect(document.querySelector('[data-card="c-birth"]')).toHaveClass('is-point')
    expect([...document.querySelectorAll('.cal-ruler-name')].map((r) => r.textContent)).toEqual(['Gregorian', 'CR'])
    expect(document.querySelectorAll('.cal-tick').length).toBeGreaterThan(0)
  })

  it('pins calendar rows under the rulers', async () => {
    await boot()
    fireEvent.click(calendarButton()!)
    const pinned = document.querySelector('.cal-pinned')!
    expect(pinned.textContent).toContain('Eras')
    expect(pinned.textContent).not.toContain('Aeri')
  })

  it('lists the cards with no date, so none goes missing', async () => {
    await boot()
    fireEvent.click(calendarButton()!)
    expect(screen.getByText('Not dated (1)')).toBeInTheDocument()
    expect(document.querySelector('.cal-chip[data-card="c-later"]')).not.toBeNull()
  })

  it('gives a card’s dates in every calendar in its tip', async () => {
    await boot()
    fireEvent.click(calendarButton()!)
    fireEvent.mouseEnter(document.querySelector('[data-card="c-war"]')!)
    const tip = (await screen.findByRole('tooltip')).textContent ?? ''
    expect(tip).toMatch(/^The war\nGregorian: .*\nCouncil Reckoning: /)
  })

  it('goes back to the grid', async () => {
    await boot()
    fireEvent.click(calendarButton()!)
    fireEvent.click(screen.getByTitle('Back to the grid'))
    expect(document.querySelector('.board-grid')).not.toBeNull()
    expect(document.querySelector('.cal')).toBeNull()
  })
})
