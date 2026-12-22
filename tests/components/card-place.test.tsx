// @vitest-environment jsdom
import { describe, it, expect, vi } from 'vitest'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import type { ProjectSnapshot } from '@shared/ipc'
import type { Place } from '@shared/types'
import { MANUSCRIPT_ROW_ID } from '@shared/manuscript'
import App from '@renderer/App'
import { makeApi, makeSnapshot } from './test-utils'

/**
 * StoryLine#256 (Zyx Plot #115): a card's place on the board. Its icon before
 * the title, after the status icon; its name in the hover tip; and a Place
 * filter. The same board is what a published site shows.
 */

const places: Place[] = [
  { id: 'library', type: 'place', name: 'Library', icon: '📚' },
  { id: 'park', type: 'place', name: 'Park' }
]

const snapshot = (withPlaces = places): ProjectSnapshot => ({
  ...makeSnapshot({
    board: {
      rowOrder: ['aeri'],
      rowGroupOrder: ['aeri'],
      colOrder: ['ch1', 'ch2'],
      cards: [
        { id: 'c1', rowId: 'aeri', colStart: 'ch1', colEnd: 'ch1', noteUid: 'n_read' },
        { id: 'c2', rowId: 'aeri', colStart: 'ch2', colEnd: 'ch2', noteUid: 'n_walk' },
        { id: 'c3', rowId: 'aeri', colStart: 'ch2', colEnd: 'ch2', noteUid: 'n_lost' },
        { id: 'c4', rowId: 'aeri', colStart: 'ch1', colEnd: 'ch1', noteUid: 'n_none' }
      ]
    },
    characters: [{ id: 'aeri', type: 'character', name: 'Aeri', colour: '#22c55e' }],
    timeline: [
      { id: 'ch1', label: 'Chapter 1', order: 1 },
      { id: 'ch2', label: 'Chapter 2', order: 2 }
    ],
    notes: [
      { id: 'read', uid: 'n_read', title: 'Reading', body: '', places: ['library'], status: 'done' },
      { id: 'walk', uid: 'n_walk', title: 'Walking', body: '', places: ['park'], hover: 'Rain.' },
      { id: 'lost', uid: 'n_lost', title: 'Somewhere', body: '', places: ['gone'] },
      { id: 'none', uid: 'n_none', title: 'Nowhere', body: '' }
    ]
  }),
  places: withPlaces
})

async function boot(snap = snapshot()): Promise<void> {
  makeApi({ openProject: vi.fn().mockResolvedValue(snap), reloadProject: vi.fn().mockResolvedValue(snap) })
  render(<App readOnly bootRoot={snap.root} />)
  await screen.findByText('Reading', { exact: false })
}

function cardFor(title: string): HTMLElement {
  const el = screen.getByText(title, { exact: false }).closest('.board-card')
  if (!el) throw new Error(`no card for ${title}`)
  return el as HTMLElement
}

const placeIcon = (title: string): string | null =>
  cardFor(title).querySelector('.card-place-icon')?.textContent?.trim() ?? null

async function tipOf(title: string): Promise<string | null> {
  fireEvent.mouseEnter(cardFor(title))
  const tip = await screen.findByRole('tooltip')
  const text = tip.textContent
  fireEvent.mouseLeave(cardFor(title))
  return text
}

describe('a card’s place', () => {
  it('shows the place’s icon after the status icon, 📍 when it has none', async () => {
    await boot()
    expect(placeIcon('Reading')).toBe('📚')
    expect(placeIcon('Walking')).toBe('📍')
    const reading = cardFor('Reading').querySelector('.card-title')!
    const icons = [...reading.querySelectorAll('span')].map((s) => s.className)
    expect(icons.indexOf('card-status-icon')).toBeLessThan(icons.indexOf('card-place-icon'))
    expect(placeIcon('Nowhere')).toBeNull()
  })

  it('names the place in the hover tip, after the author’s own hover text', async () => {
    await boot()
    expect(await tipOf('Reading')).toBe('📚 Library')
    expect(await tipOf('Walking')).toBe('Rain.\n\n📍 Park')
    expect(await tipOf('Somewhere')).toBe('📍 gone (not found)')
  })

  it('shows ℹ️ only for the author’s own hover text, not for a place', async () => {
    await boot()
    expect(cardFor('Reading').querySelector('.card-hover-icon')).toBeNull()
    expect(cardFor('Walking').querySelector('.card-hover-icon')).not.toBeNull()
  })

  it('gives a Manuscript card no place', async () => {
    const snap = snapshot()
    snap.project = { ...snap.project, manuscriptLevel: 0 }
    snap.boards[0].board.cards = [
      { id: 'm1', rowId: MANUSCRIPT_ROW_ID, colStart: 'ch1', colEnd: 'ch1', noteUid: 'n_read', cell: { kind: 'unit', id: 'ch1' } }
    ]
    makeApi({ openProject: vi.fn().mockResolvedValue(snap), reloadProject: vi.fn().mockResolvedValue(snap) })
    render(<App readOnly bootRoot={snap.root} />)
    await screen.findByText('Reading', { exact: false })
    expect(placeIcon('Reading')).toBeNull()
  })
})

describe('the Place filter', () => {
  const openFilters = (): void => {
    fireEvent.click(screen.getByTitle('Filters'))
  }

  it('hides the cards of an unticked place, and counts a place not found as No place', async () => {
    await boot()
    openFilters()
    fireEvent.click(await screen.findByRole('button', { name: /Place/ }))
    fireEvent.click(screen.getByLabelText('📚 Library'))
    await waitFor(() => expect(screen.queryByText('Reading', { exact: false })).toBeNull())
    expect(screen.getByText('Walking', { exact: false })).toBeInTheDocument()

    fireEvent.click(screen.getByLabelText('No place'))
    await waitFor(() => expect(screen.queryByText('Nowhere', { exact: false })).toBeNull())
    expect(screen.queryByText('Somewhere', { exact: false })).toBeNull()
    expect(screen.getByText('Walking', { exact: false })).toBeInTheDocument()
  })

  it('lists places by name, then No place', async () => {
    await boot()
    openFilters()
    fireEvent.click(await screen.findByRole('button', { name: /Place/ }))
    const labels = [...document.querySelectorAll('.filter-popover .filter-check span')].map((s) => s.textContent)
    expect(labels).toEqual(['📚 Library', '📍 Park', 'No place'])
  })

  it('is not offered when the project has no places', async () => {
    await boot(snapshot([]))
    openFilters()
    await screen.findByRole('button', { name: /% complete/ })
    expect(screen.queryByRole('button', { name: /^Place/ })).toBeNull()
  })
})
