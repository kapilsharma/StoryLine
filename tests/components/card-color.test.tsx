// @vitest-environment jsdom
import { describe, it, expect, vi } from 'vitest'
import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import type { ProjectSnapshot } from '@shared/ipc'
import type { Theme } from '@shared/config'
import { cardColors, TEXT_ON } from '@shared/cardColor'
import App from '@renderer/App'
import { baseConfig, makeApi, makeSnapshot } from './test-utils'

/**
 * Card colours on the board (#245), as Zyx Plot draws them (Zyx Plot #38). The
 * colour module and the `color:` property are in tests/unit/card-color.test.ts.
 */

const snapshot = (): ProjectSnapshot =>
  makeSnapshot({
    board: {
      rowOrder: ['aeri'],
      rowGroupOrder: ['aeri'],
      colOrder: ['ch1', 'ch2', 'ch3', 'ch4'],
      cards: [
        { id: 'c1', rowId: 'aeri', colStart: 'ch1', colEnd: 'ch1', noteUid: 'n_red' },
        { id: 'c2', rowId: 'aeri', colStart: 'ch2', colEnd: 'ch2', noteUid: 'n_hex' },
        { id: 'c3', rowId: 'aeri', colStart: 'ch3', colEnd: 'ch3', noteUid: 'n_odd' },
        { id: 'c4', rowId: 'aeri', colStart: 'ch4', colEnd: 'ch4', noteUid: 'n_none' }
      ]
    },
    characters: [{ id: 'aeri', type: 'character', name: 'Aeri', colour: '#22c55e' }],
    timeline: [
      { id: 'ch1', label: 'Chapter 1', order: 1 },
      { id: 'ch2', label: 'Chapter 2', order: 2 },
      { id: 'ch3', label: 'Chapter 3', order: 3 },
      { id: 'ch4', label: 'Chapter 4', order: 4 }
    ],
    notes: [
      { id: 'red', uid: 'n_red', title: 'Red Card', color: 'red', body: '' },
      { id: 'hex', uid: 'n_hex', title: 'Navy Card', color: '#1a237e', body: '' },
      { id: 'odd', uid: 'n_odd', title: 'Teal Card', color: 'teal', body: '' },
      { id: 'none', uid: 'n_none', title: 'Plain Card', body: '' }
    ]
  })

async function boot(theme: Theme = 'light'): Promise<void> {
  const snap = snapshot()
  makeApi({
    openProject: vi.fn().mockResolvedValue(snap),
    reloadProject: vi.fn().mockResolvedValue(snap),
    getConfig: vi.fn().mockResolvedValue({ recents: [], settings: { ...baseConfig.settings, theme } })
  })
  render(<App bootRoot={snap.root} />)
  await screen.findByText('My Novel')
}

async function cardFor(title: string): Promise<HTMLElement> {
  const el = (await screen.findByText(title, { exact: false })).closest('.board-card')
  if (!el) throw new Error(`no card for ${title}`)
  return el as HTMLElement
}

const bg = (card: HTMLElement): string => card.style.getPropertyValue('--card-bg')

describe('card colours (#245)', () => {
  it('tints a named colour for the theme, keeping the normal text', async () => {
    await boot('light')
    const card = await cardFor('Red Card')
    expect(bg(card)).toBe(cardColors('red', 'light')!.background)
    // Expanded cards keep it too.
    expect(card.style.getPropertyValue('--card-bg-expanded')).toBe(bg(card))
    expect(card.style.color).toBe('')
    // The outline stays the row's colour.
    expect(card.style.getPropertyValue('--card-border')).toBe('#22c55e')
  })

  it('uses the dark shade in the dark theme', async () => {
    await boot('dark')
    expect(bg(await cardFor('Red Card'))).toBe(cardColors('red', 'dark')!.background)
  })

  it('uses a hex colour as it is, with text that reads on it', async () => {
    await boot()
    const card = await cardFor('Navy Card')
    expect(bg(card)).toBe('#1a237e')
    expect(card.style.color).toBe('rgb(245, 245, 245)') // TEXT_ON.light
    expect(TEXT_ON.light).toBe('#f5f5f5')
  })

  it('shows nothing for a value it does not understand, or none', async () => {
    await boot()
    expect(bg(await cardFor('Teal Card'))).toBe('')
    expect(bg(await cardFor('Plain Card'))).toBe('')
  })

  it('keeps the colour on a masked card in revision mode', async () => {
    await boot()
    await userEvent.click(screen.getByTitle(/revision mode/i))
    // A longer wait: the whole board re-renders masked, slow when the full suite runs in parallel.
    await waitFor(() => expect(document.querySelectorAll('.board-card.masked')).toHaveLength(4), { timeout: 5000 })
    // The stripes are drawn with --card-bg, so they take the colour.
    const [red] = [...document.querySelectorAll<HTMLElement>('.board-card.masked')]
    expect(bg(red)).toBe(cardColors('red', 'light')!.background)
  })
})
