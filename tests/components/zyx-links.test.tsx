// @vitest-environment jsdom
import { describe, it, expect, vi } from 'vitest'
import { screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MarkdownPreview } from '@renderer/components/MarkdownPreview'
import { EditorPage } from '@renderer/components/EditorPage'
import { useStore } from '@renderer/store'
import type { BoardData } from '@shared/ipc'
import type { Card } from '@shared/types'
import { makeApi, makeBoardData, makeSnapshot, renderWithProviders } from './test-utils'

/**
 * Following a Zyx Plot link from a note (#244). What the links resolve to is
 * tested in tests/unit/zyx-links.test.ts; this is where a click takes you. The
 * test project's root is `/project`, so its link file is `project.zyxp`.
 */

/** makeBoardData leaves cards out; put them on the board. */
const withCards = (bd: BoardData, cards: Card[]): BoardData => ({ ...bd, board: { ...bd.board, cards } })

const snapshot = makeSnapshot({
  boards: [
    withCards(makeBoardData('b1', {
      name: 'Act One',
      notes: [{ id: 'the-arrival', uid: 'n_1', title: 'The Arrival', body: '' }],
      characters: [{ id: 'ana', type: 'character', name: 'Ana', colour: '#000000' }],
      timeline: [{ id: 'ch1', label: 'Chapter 1', order: 1 }]
    }), [{ id: 'c1', noteUid: 'n_1', rowId: 'ana', colStart: 'ch1', colEnd: 'ch1' }]),
    withCards(makeBoardData('b2', {
      name: 'Act Two',
      notes: [{ id: 'the-war', uid: 'n_2', title: 'The War', body: '' }],
      characters: [{ id: 'ben', type: 'character', name: 'Ben', colour: '#000000' }],
      timeline: [{ id: 'ch9', label: 'Chapter 9', order: 1, parent: 'p2' }],
      colGroups: [{ id: 'p2', type: 'colgroup', label: 'Part Two', order: 1 }]
    }), [{ id: 'c2', noteUid: 'n_2', rowId: 'ben', colStart: 'ch9', colEnd: 'ch9' }])
  ]
})

/** Shows what the store would show, so a test can read where a click went. */
function Probe(): JSX.Element {
  const { activeBoardId, editorTarget, editorBack } = useStore()
  return (
    <div>
      <span data-testid="board">{activeBoardId}</span>
      <span data-testid="editor">{editorTarget ? JSON.stringify({ ...editorTarget, prev: !!editorTarget.prev }) : ''}</span>
      <button onClick={editorBack}>back</button>
    </div>
  )
}

async function setup(markdown: string) {
  const onOpenNote = vi.fn()
  const api = makeApi({ openProject: vi.fn().mockResolvedValue(snapshot) })
  renderWithProviders(
    <>
      <MarkdownPreview markdown={markdown} onOpenNote={onOpenNote} />
      <Probe />
    </>,
    { bootRoot: '/project' }
  )
  await waitFor(() => expect(api.openProject).toHaveBeenCalled())
  await waitFor(() => expect(screen.getByTestId('board').textContent).toBe('b1'))
  return { onOpenNote }
}

const editor = (): Record<string, unknown> | null => {
  const t = screen.getByTestId('editor').textContent
  return t ? (JSON.parse(t) as Record<string, unknown>) : null
}

describe('following a Zyx Plot link (#244)', () => {
  it('shows the label, or the last part, and never the raw link', async () => {
    await setup('[[project.zyxp#Act One#card:The Arrival|arrival]] and [[project.zyxp#Act Two#The War]]')
    expect(screen.getByText('arrival')).toHaveClass('zyx-link')
    expect(screen.getByText('The War')).toHaveClass('zyx-link')
    expect(document.body.textContent).not.toContain('.zyxp')
  })

  it('opens a card on this board as a note link does', async () => {
    const { onOpenNote } = await setup('[[project.zyxp#Act One#The Arrival]]')
    await userEvent.click(screen.getByText('The Arrival'))
    expect(onOpenNote).toHaveBeenCalledWith('the-arrival')
    expect(editor()).toBeNull()
  })

  it('opens a card on another board in the editor, on that board', async () => {
    const { onOpenNote } = await setup('[[project.zyxp#Act Two#The War]]')
    await userEvent.click(screen.getByText('The War'))
    expect(onOpenNote).not.toHaveBeenCalled()
    expect(screen.getByTestId('board').textContent).toBe('b2')
    expect(editor()).toMatchObject({ kind: 'note', boardId: 'b2', id: 'the-war' })
  })

  it('opens a chapter, a group and a character in the editor', async () => {
    await setup(
      '[[project.zyxp#Act One#chapter:Chapter 1|ch]] [[project.zyxp#Act Two#chapter:Part Two|part]] [[project.zyxp#Act One#character:Ana|ana]]'
    )
    await userEvent.click(screen.getByText('ch'))
    expect(editor()).toMatchObject({ kind: 'timeline', boardId: 'b1', id: 'ch1' })
    await userEvent.click(screen.getByText('part'))
    expect(editor()).toMatchObject({ kind: 'colgroup', boardId: 'b2', id: 'p2', prev: true })
    await userEvent.click(screen.getByText('ana'))
    expect(editor()).toMatchObject({ kind: 'character', boardId: 'b1', id: 'ana' })
  })

  it('opens a heading in the editor, even for a card on this board', async () => {
    const { onOpenNote } = await setup('[[project.zyxp#Act One#The Arrival#Aftermath]]')
    await userEvent.click(screen.getByText('Aftermath'))
    expect(onOpenNote).not.toHaveBeenCalled()
    expect(editor()).toMatchObject({ kind: 'note', boardId: 'b1', id: 'the-arrival', heading: 'Aftermath' })
  })

  it('switches board for a link to a board alone', async () => {
    await setup('[[project.zyxp#Act Two]]')
    await userEvent.click(screen.getByText('Act Two'))
    expect(screen.getByTestId('board').textContent).toBe('b2')
    expect(editor()).toBeNull()
  })

  it('Back returns to the earlier board too', async () => {
    await setup('[[project.zyxp#Act One#chapter:Chapter 1|ch]] [[project.zyxp#Act Two#The War]]')
    await userEvent.click(screen.getByText('ch'))
    await userEvent.click(screen.getByText('The War'))
    expect(screen.getByTestId('board').textContent).toBe('b2')
    await userEvent.click(screen.getByText('back'))
    expect(screen.getByTestId('board').textContent).toBe('b1')
    expect(editor()).toMatchObject({ kind: 'timeline', id: 'ch1' })
  })

  it('does nothing for a broken link, or another project’s', async () => {
    const { onOpenNote } = await setup('[[project.zyxp#Act One#Nowhere|gone]] [[other.zyxp#Act Two|other]]')
    expect(screen.getByText('gone')).toHaveClass('broken')
    expect(screen.getByText('other')).toHaveClass('broken')
    await userEvent.click(screen.getByText('gone'))
    await userEvent.click(screen.getByText('other'))
    expect(onOpenNote).not.toHaveBeenCalled()
    expect(screen.getByTestId('board').textContent).toBe('b1')
    expect(editor()).toBeNull()
  })
})

describe('the editor opened at a heading (#244)', () => {
  const body = '# Scene\n\nText\n\n# Aftermath\n\n## Notes\n\nAfter.\n'

  async function openAt(text: string, heading: string): Promise<HTMLTextAreaElement> {
    const api = makeApi({
      openProject: vi.fn().mockResolvedValue(snapshot),
      getNote: vi.fn().mockResolvedValue({ id: 'the-arrival', uid: 'n_1', title: 'The Arrival', body: text })
    })
    // Mounted once a board is active, as in the app: the editor reads through it.
    function Harness(): JSX.Element {
      const { activeBoardId } = useStore()
      return activeBoardId ? <EditorPage target={{ kind: 'note', boardId: 'b1', id: 'the-arrival', heading }} /> : <span>booting</span>
    }
    renderWithProviders(<Harness />, { bootRoot: '/project' })
    await waitFor(() => expect(api.openProject).toHaveBeenCalled())
    const textarea = (await screen.findByPlaceholderText('Write in Markdown…')) as HTMLTextAreaElement
    await waitFor(() => expect(textarea.value).toBe(text.replace(/\r\n/g, '\n')))
    return textarea
  }

  it('puts the caret on the linked heading, nested headings too', async () => {
    const textarea = await openAt(body, 'Aftermath#Notes')
    await waitFor(() => expect(textarea.selectionStart).toBe(body.indexOf('## Notes')))
  })

  it('lands on the heading in a file with Windows line endings', async () => {
    const textarea = await openAt(body.replace(/\n/g, '\r\n'), 'Aftermath#Notes')
    await waitFor(() => expect(textarea.selectionStart).toBe(body.indexOf('## Notes')))
  })
  it('keeps the Windows line endings of a body when only the title changes', async () => {
    const crlf = body.replace(/\n/g, '\r\n')
    const saveNote = vi.fn().mockResolvedValue(snapshot)
    const api = makeApi({
      openProject: vi.fn().mockResolvedValue(snapshot),
      getNote: vi.fn().mockResolvedValue({ id: 'the-arrival', uid: 'n_1', title: 'The Arrival', body: crlf }),
      saveNote
    })
    function Harness(): JSX.Element {
      const { activeBoardId } = useStore()
      return activeBoardId ? <EditorPage target={{ kind: 'note', boardId: 'b1', id: 'the-arrival' }} /> : <span>booting</span>
    }
    renderWithProviders(<Harness />, { bootRoot: '/project' })
    await waitFor(() => expect(api.openProject).toHaveBeenCalled())
    const title = await screen.findByPlaceholderText('Title')
    await waitFor(() => expect((title as HTMLInputElement).value).toBe('The Arrival'))
    await userEvent.type(title, '!')
    await waitFor(() => expect(saveNote).toHaveBeenCalled(), { timeout: 3000 })
    expect(saveNote.mock.calls[0][2]).toMatchObject({ title: 'The Arrival!', body: crlf })
  })
})