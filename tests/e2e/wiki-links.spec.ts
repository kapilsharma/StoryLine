import { test, expect, type ElectronApplication, type Page } from '@playwright/test'
import { promises as fs } from 'fs'
import { join } from 'path'
import { tmpdir } from 'os'
import { launchApp, openProject } from './launch-app'

/**
 * Card-to-card links (Issue #219) in the real app: `[[` autocomplete with real
 * typing, the list placed at the caret, the link saved to disk, and following
 * it inside the fullscreen editor with Back.
 *
 * jsdom has no layout, so it cannot show the list lands under the caret, and its
 * events are not the browser's — the stale `onSelect` that reopened the list
 * after a pick was only ever going to show up here.
 */

let app: ElectronApplication
let window: Page
let projectDir: string

async function scaffold(dir: string): Promise<void> {
  const write = async (path: string, body: string): Promise<void> => {
    await fs.mkdir(join(dir, ...path.split('/').slice(0, -1)), { recursive: true })
    await fs.writeFile(join(dir, path), body)
  }
  await write(
    'project.json',
    JSON.stringify({
      schemaVersion: 4,
      name: 'Links',
      timelineLabel: 'Chapter',
      boards: ['main'],
      created: '2026-11-03',
      lastOpened: '2026-11-03',
      families: {}
    })
  )
  await write(
    'boards/main/board.json',
    JSON.stringify({
      id: 'main',
      name: 'Main',
      cards: [
        { id: 'k1', noteUid: 'n_0001', rowId: 'ana', colStart: 'ch1', colEnd: 'ch1' },
        { id: 'k2', noteUid: 'n_0002', rowId: 'ana', colStart: 'ch2', colEnd: 'ch2' }
      ],
      hiddenRows: [],
      hiddenCols: [],
      presets: [],
      members: ['ana'],
      rowOrder: ['ana'],
      rowGroupOrder: ['ana'],
      colOrder: [],
      collapsedRowGroups: [],
      collapsedColGroups: [],
      zoom: 1,
      views: []
    })
  )
  await write('boards/main/characters/ana.md', `---\nid: ana\ntype: character\nname: Ana\ncolour: '#2E86C1'\n---\n`)
  await write('boards/main/timeline/ch1.md', `---\nid: ch1\nlabel: Chapter 1\norder: 1\n---\n`)
  await write('boards/main/timeline/ch2.md', `---\nid: ch2\nlabel: Chapter 2\norder: 2\n---\n`)
  await write('boards/main/notes/ferry.md', `---\nuid: n_0001\ntitle: The ferry\nboards:\n  - main\n---\nShe boards.\n`)
  await write('boards/main/notes/arrival.md', `---\nuid: n_0002\ntitle: Arrival at dawn\nboards:\n  - main\n---\nLand ho.\n`)
}

const textarea = () => window.locator('.editor-textarea')
const menu = () => window.getByRole('listbox', { name: 'Link to a card' })
const ferryFile = (): Promise<string> => fs.readFile(join(projectDir, 'boards/main/notes/ferry.md'), 'utf8')

test.describe.configure({ mode: 'serial' })

test.beforeAll(async () => {
  projectDir = join(await fs.mkdtemp(join(tmpdir(), 'zn-links-e2e-')), 'links')
  await scaffold(projectDir)
  app = await launchApp()
  window = await openProject(app, projectDir)
  await expect(window.locator('.project-title')).toHaveText('Links')

  await window.locator('.board-card', { hasText: 'The ferry' }).click()
  await window.locator('.note-popup').getByRole('button', { name: 'Edit', exact: true }).click()
  await expect(textarea()).toHaveValue(/^She boards\.\s*$/)
})

test.afterAll(async () => {
  await app?.close()
  await fs.rm(join(projectDir, '..'), { recursive: true, force: true }).catch(() => {})
})

test('typing [[ offers the other cards under the caret, and Enter writes the link', async () => {
  await textarea().fill('She boards.\n')
  await window.keyboard.press('ControlOrMeta+End')
  await window.keyboard.type('Next: [[arr')

  await expect(menu()).toBeVisible()
  await expect(menu().getByRole('option')).toHaveCount(1)
  await expect(menu().getByRole('option')).toContainText('Arrival at dawn')
  await expect(menu()).not.toContainText('The ferry')

  // Under the second line of text, inside the textarea — not at some corner.
  const box = (await menu().boundingBox())!
  const text = (await textarea().boundingBox())!
  expect(box.x).toBeGreaterThan(text.x)
  expect(box.y).toBeGreaterThan(text.y + 20)
  expect(box.y).toBeLessThan(text.y + 120)

  await window.keyboard.press('Enter')
  await expect(textarea()).toHaveValue('She boards.\nNext: [[arrival|Arrival at dawn]]')
  await expect(menu()).toHaveCount(0)
  await expect.poll(ferryFile).toContain('Next: [[arrival|Arrival at dawn]]')
})

test('clicking the link in the preview opens that card, and Back returns', async () => {
  await window.locator('.editor-preview a.wikilink', { hasText: 'Arrival at dawn' }).click()
  await expect(window.locator('.editor-title-input')).toHaveValue('Arrival at dawn')
  await expect(textarea()).toHaveValue(/^Land ho\.\s*$/)

  await window.getByRole('button', { name: '← Back' }).click()
  await expect(window.locator('.editor-title-input')).toHaveValue('The ferry')
  // Reloaded from disk, so with the file's trailing newline.
  await expect(textarea()).toHaveValue(/^She boards\.\nNext: \[\[arrival\|Arrival at dawn\]\]\s*$/)
  await expect(window.getByRole('button', { name: '← Back' })).toHaveCount(0)
})

test('an edit made just before following a link is saved', async () => {
  await textarea().press('ControlOrMeta+End')
  await window.keyboard.type('Quick.')
  // No pause for the 900ms auto-save: following the link must save first.
  await window.locator('.editor-preview a.wikilink').click()
  await expect(window.locator('.editor-title-input')).toHaveValue('Arrival at dawn')
  await expect.poll(ferryFile).toMatch(/\[\[arrival\|Arrival at dawn\]\]\s*Quick\./)
})
