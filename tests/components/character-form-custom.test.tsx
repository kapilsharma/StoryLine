// @vitest-environment jsdom
import { describe, it, expect, vi } from 'vitest'
import { screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import type { Character } from '@shared/types'
import { CharacterForm } from '@renderer/components/CharacterForm'
import { makeApi, makeSnapshot, renderWithProviders } from './test-utils'

/**
 * Custom fields keep their type through the form (#250). Zyx Plot marks a
 * calendar row with `calendarRow: true`; written back as the string 'true', the
 * row would stop being one in Zyx Plot.
 */

const eras: Character = {
  id: 'eras',
  type: 'character',
  name: 'Eras',
  colour: '#888888',
  rowKind: 'plot',
  custom: { calendarRow: true, aliases: ['Ages', 'Periods'], note: 'kept' }
}

async function renderForm(initial: Character) {
  const api = makeApi({ openProject: vi.fn().mockResolvedValue(makeSnapshot({ characters: [initial] })) })
  renderWithProviders(<CharacterForm initial={initial} onSaved={vi.fn()} />, { bootRoot: '/project' })
  await waitFor(() => expect(api.openProject).toHaveBeenCalled())
  return api
}

const saved = (api: ReturnType<typeof makeApi>): Character =>
  (api.saveCharacter as ReturnType<typeof vi.fn>).mock.calls[0][2] as Character

describe('CharacterForm custom fields (#250)', () => {
  it('writes untouched values back as they were read, with their types', async () => {
    const api = await renderForm(eras)
    await userEvent.click(screen.getByRole('button', { name: 'Save' }))
    await waitFor(() => expect(api.saveCharacter).toHaveBeenCalled())
    expect(saved(api).custom).toEqual({ calendarRow: true, aliases: ['Ages', 'Periods'], note: 'kept' })
    expect(saved(api).rowKind).toBe('plot')
  })

  it('writes an edited value as the text typed', async () => {
    const api = await renderForm(eras)
    const input = screen.getByDisplayValue('true')
    await userEvent.clear(input)
    await userEvent.type(input, 'no')
    await userEvent.click(screen.getByRole('button', { name: 'Save' }))
    await waitFor(() => expect(api.saveCharacter).toHaveBeenCalled())
    expect(saved(api).custom).toMatchObject({ calendarRow: 'no', aliases: ['Ages', 'Periods'] })
  })
})
