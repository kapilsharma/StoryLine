// @vitest-environment jsdom
import { describe, it, expect, vi } from 'vitest'
import { useEffect, useState } from 'react'
import { fireEvent, screen, waitFor, within } from '@testing-library/react'
import type { Note } from '@shared/types'
import { EditorPage } from '@renderer/components/EditorPage'
import { LiveMarkdownEditor } from '@renderer/components/LiveMarkdownEditor'
import { useStore } from '@renderer/store'
import { makeApi, makeSnapshot, renderWithProviders, wholeReply } from './test-utils'

/**
 * Card-to-card links (Issue #219): `[[` autocomplete in both editors, and
 * following a link inside the fullscreen editor, with Back. The matching rules
 * are covered in `tests/unit/wiki-link-complete.test.ts`; this is the wiring.
 */

const seed: Note[] = [
  { id: 'note-1', uid: 'n_1', title: 'The ferry', body: 'Board the boat. See [[arrival]].' },
  { id: 'arrival', uid: 'n_2', title: 'Arrival at dawn', body: 'Land ho.' }
]
const snapshot = makeSnapshot({
  board: { id: 'main' },
  notes: seed.map((n) => ({ ...n, body: '' }))
})

/** An api whose notes live in a map, so a save is what the next load reads. */
function installApi() {
  const files = new Map(seed.map((n) => [n.id, { ...n }]))
  const api = makeApi()
  Object.assign(api, {
    openProject: vi.fn().mockResolvedValue(wholeReply(snapshot)),
    getNote: vi.fn(async (_root: string, _board: string, id: string) => ({ ...files.get(id)! })),
    saveNote: vi.fn(async (_root: string, _board: string, n: Note) => {
      files.set(n.id, { ...n })
      return wholeReply(snapshot)
    })
  })
  ;(window as unknown as { api: typeof api }).api = api
  return api
}

/** The editor as App mounts it: keyed on the target, opened from the board. */
function EditorHarness(): JSX.Element {
  const { activeBoard, editorTarget, openEditor } = useStore()
  const [opened, setOpened] = useState(false)
  useEffect(() => {
    if (activeBoard && !opened) {
      openEditor('note', 'note-1')
      setOpened(true)
    }
  }, [activeBoard, opened, openEditor])
  if (!editorTarget) return <span>board</span>
  return <EditorPage key={`${editorTarget.kind}:${editorTarget.id}`} target={editorTarget} />
}

async function openEditorOn(): Promise<HTMLTextAreaElement> {
  renderWithProviders(<EditorHarness />, { bootRoot: '/project' })
  const textarea = (await screen.findByPlaceholderText('Write in Markdown…')) as HTMLTextAreaElement
  await waitFor(() => expect(textarea.value).toBe(seed[0].body))
  return textarea
}

/** Replace the text, caret at the end, as typing would leave it. */
function typeAll(textarea: HTMLTextAreaElement, value: string): void {
  fireEvent.change(textarea, { target: { value } })
}

describe('[[ autocomplete in the fullscreen editor', () => {
  it('lists the other cards by title and writes the picked one as a link', async () => {
    installApi()
    const textarea = await openEditorOn()

    typeAll(textarea, 'Next: [[arr')
    const list = await screen.findByRole('listbox', { name: 'Link to a card' })
    expect(within(list).getByRole('option', { name: /Arrival at dawn/ })).toBeInTheDocument()

    fireEvent.keyDown(textarea, { key: 'Enter' })

    await waitFor(() => expect(textarea.value).toBe('Next: [[arrival|Arrival at dawn]]'))
    expect(screen.queryByRole('listbox')).not.toBeInTheDocument()
  })

  it('leaves the card being edited out of its own list', async () => {
    installApi()
    const textarea = await openEditorOn()

    typeAll(textarea, '[[')
    const list = await screen.findByRole('listbox')
    expect(within(list).queryByText('The ferry')).not.toBeInTheDocument()
    expect(within(list).getByText('Arrival at dawn')).toBeInTheDocument()
  })

  it('hides on Escape without leaving the editor', async () => {
    installApi()
    const textarea = await openEditorOn()

    typeAll(textarea, '[[a')
    await screen.findByRole('listbox')
    fireEvent.keyDown(textarea, { key: 'Escape' })

    expect(screen.queryByRole('listbox')).not.toBeInTheDocument()
    expect(textarea.value).toBe('[[a')
  })
})

describe('following a link in the fullscreen editor', () => {
  it('saves the current card, opens the linked one, and Back returns', async () => {
    const api = installApi()
    const textarea = await openEditorOn()
    expect(screen.queryByRole('button', { name: /Back/ })).not.toBeInTheDocument()

    // An edit still inside the auto-save debounce must not be lost.
    typeAll(textarea, 'Board the boat, quickly. See [[arrival]].')
    const link = await waitFor(() => {
      const a = document.querySelector<HTMLAnchorElement>('a.wikilink[data-note-id="arrival"]')
      expect(a).not.toBeNull()
      return a!
    })
    fireEvent.click(link)

    await waitFor(() =>
      expect(
        (screen.getByPlaceholderText('Write in Markdown…') as HTMLTextAreaElement).value
      ).toBe('Land ho.')
    )
    expect(api.saveNote).toHaveBeenCalledWith(
      '/project',
      'main',
      expect.objectContaining({ id: 'note-1', body: 'Board the boat, quickly. See [[arrival]].' })
    )

    fireEvent.click(screen.getByRole('button', { name: /Back/ }))

    await waitFor(() =>
      expect(
        (screen.getByPlaceholderText('Write in Markdown…') as HTMLTextAreaElement).value
      ).toBe('Board the boat, quickly. See [[arrival]].')
    )
    expect(screen.queryByRole('button', { name: /Back/ })).not.toBeInTheDocument()
  })

  it('saves on Close too, inside the debounce', async () => {
    const api = installApi()
    const textarea = await openEditorOn()

    typeAll(textarea, 'Changed.')
    fireEvent.click(screen.getByRole('button', { name: /Close/ }))

    await screen.findByText('board')
    expect(api.saveNote).toHaveBeenCalledWith(
      '/project',
      'main',
      expect.objectContaining({ id: 'note-1', body: 'Changed.' })
    )
  })
})

describe('[[ autocomplete in the side panel editor', () => {
  function PanelHarness(): JSX.Element {
    const { snapshot: snap } = useStore()
    const [value, setValue] = useState('')
    if (!snap) return <span>booting</span>
    return (
      <>
        <LiveMarkdownEditor value={value} onChange={setValue} noteId="note-1" />
        <output data-testid="source">{value}</output>
      </>
    )
  }

  it('completes inside the open block', async () => {
    installApi()
    renderWithProviders(<PanelHarness />, { bootRoot: '/project' })
    fireEvent.click(await screen.findByText('Click here to start writing…'))
    const block = screen.getByLabelText('Block source') as HTMLTextAreaElement

    typeAll(block, 'Then [[dawn')
    const list = await screen.findByRole('listbox')
    fireEvent.click(within(list).getByRole('option', { name: /Arrival at dawn/ }))

    await waitFor(() =>
      expect(screen.getByTestId('source').textContent).toBe('Then [[arrival|Arrival at dawn]]')
    )
  })
})
