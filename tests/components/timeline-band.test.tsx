// @vitest-environment jsdom
import { describe, it, expect, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import type { ProjectSnapshot } from '@shared/ipc'
import { solidColors } from '@shared/cardColor'
import App from '@renderer/App'
import { baseConfig, makeApi, makeSnapshot } from './test-utils'

/**
 * StoryLine#257, step 3: the timeline band (Zyx Plot #71–#75). Calendar rows
 * are thin solid bars above the other rows, a Dates row gives each column's
 * dates, bars can start and end inside a column, and depends-on lines join them.
 */

const snapshot = (over: { columnDates?: boolean } = {}): ProjectSnapshot =>
  makeSnapshot({
    board: {
      rowOrder: ['aeri', 'era'],
      rowGroupOrder: ['aeri', 'era'],
      colOrder: ['ch1', 'ch2', 'ch3'],
      members: ['aeri', 'era'],
      cards: [
        { id: 'c-war', rowId: 'era', colStart: 'ch1', colEnd: 'ch2', noteUid: 'n_war', endAt: 50 },
        { id: 'c-peace', rowId: 'era', colStart: 'ch2', colEnd: 'ch3', noteUid: 'n_peace', startAt: 30 },
        { id: 'c-scene', rowId: 'aeri', colStart: 'ch1', colEnd: 'ch1', noteUid: 'n_scene' }
      ]
    },
    characters: [
      { id: 'aeri', type: 'character', name: 'Aeri', colour: '#22c55e' },
      { id: 'era', type: 'character', name: 'Eras', colour: '#3366cc', rowKind: 'plot', calendarRow: true }
    ],
    timeline: [
      { id: 'ch1', label: 'Chapter 1', order: 1, ...(over.columnDates !== false ? { custom: { date: '1875', end: '1880' } } : {}) },
      { id: 'ch2', label: 'Chapter 2', order: 2 },
      { id: 'ch3', label: 'Chapter 3', order: 3 }
    ],
    notes: [
      { id: 'the-war', uid: 'n_war', title: 'The war', body: '', color: '#aa0000' },
      // Starts inside chapter 2, before the war ends: a late line.
      { id: 'the-peace', uid: 'n_peace', title: 'The peace', body: '', extra: { dependsOn: ['[[the-war]]'] } },
      { id: 'a-scene', uid: 'n_scene', title: 'A scene', body: '' }
    ]
  })

async function boot(snap = snapshot()): Promise<void> {
  makeApi({
    openProject: vi.fn().mockResolvedValue(snap),
    reloadProject: vi.fn().mockResolvedValue(snap),
    getConfig: vi.fn().mockResolvedValue({ recents: [], settings: { ...baseConfig.settings, theme: 'light' } })
  })
  render(<App readOnly bootRoot={snap.root} />)
  await screen.findByText('The war', { exact: false })
}

function cardFor(title: string): HTMLElement {
  const el = screen.getAllByText(title, { exact: false }).map((e) => e.closest('.board-card')).find(Boolean)
  if (!el) throw new Error(`no card for ${title}`)
  return el as HTMLElement
}

const headNames = (): string[] =>
  [...document.querySelectorAll('.row-head')].map((h) => h.textContent?.replace(/\s+/g, ' ').trim() ?? '')

describe('the timeline band', () => {
  it('puts the Dates row first, then calendar rows, then the rest', async () => {
    await boot()
    const names = headNames()
    expect(names.findIndex((n) => n.includes('Dates'))).toBe(0)
    expect(names.findIndex((n) => n.includes('Eras'))).toBeLessThan(names.findIndex((n) => n.includes('Aeri')))
    expect(document.querySelector('.row-head.band-head.dates-head')).not.toBeNull()
  })

  it('draws a calendar row’s cards as thin solid bars, title only', async () => {
    await boot()
    const war = cardFor('The war')
    expect(war).toHaveClass('band-card')
    const { fill, text } = solidColors('#aa0000', '#3366cc', 'light')
    expect(war.style.getPropertyValue('--card-bg')).toBe(fill)
    expect(war.style.getPropertyValue('--card-border')).toBe(fill)
    expect(war.style.color).not.toBe('')
    expect(text).toBeTruthy()
    // An ordinary card is unchanged.
    expect(cardFor('A scene')).not.toHaveClass('band-card')
  })

  it('starts and ends a bar inside its columns', async () => {
    await boot()
    expect(cardFor('The war').style.marginRight).not.toBe('')
    expect(cardFor('The war').style.marginLeft).toBe('')
    expect(cardFor('The peace').style.marginLeft).not.toBe('')
  })

  it('shows each column’s dates in the Dates row', async () => {
    await boot()
    const cells = [...document.querySelectorAll('.dates-cell')]
    expect(cells).toHaveLength(3)
    expect(cells[0].textContent).toContain('1875')
    expect(cells[1].textContent).toBe('')
  })

  it('has no Dates row when no column has dates', async () => {
    await boot(snapshot({ columnDates: false }))
    expect(document.querySelector('.dates-head')).toBeNull()
  })

  it('joins a bar to the one it depends on, red when it starts first', async () => {
    await boot()
    const line = document.querySelector('svg.board-depends path.dep-line')
    expect(line).not.toBeNull()
    expect(line).toHaveClass('late')
    expect(line!.getAttribute('data-from')).toBe('c-war')
    expect(line!.getAttribute('data-to')).toBe('c-peace')
  })
})
