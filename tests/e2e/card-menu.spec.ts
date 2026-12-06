import { test, expect, type ElectronApplication, type Page } from '@playwright/test'
import { promises as fs } from 'fs'
import { join } from 'path'
import { tmpdir } from 'os'
import { launchApp, openProject } from './launch-app'

/**
 * The card's right-click menu sets status and % complete (Issue #234). What it
 * offers is unit-tested in `card-menu.test.ts`; this checks the hover lists open
 * in the real window and a pick is saved to the note without touching its body.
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
      name: 'Card Menu',
      timelineLabel: 'Chapter',
      boards: ['main'],
      created: '2026-12-06',
      lastOpened: '2026-12-06',
      families: {}
    })
  )
  await write(
    'boards/main/board.json',
    JSON.stringify({
      id: 'main',
      name: 'Main',
      cards: [{ id: 'c1', noteUid: 'n_0001', rowId: 'ana', colStart: 'ch1', colEnd: 'ch1' }],
      hiddenRows: [],
      hiddenCols: [],
      presets: [],
      members: ['ana'],
      rowOrder: ['ana'],
      rowGroupOrder: ['ana'],
      colOrder: ['ch1'],
      collapsedRowGroups: [],
      collapsedColGroups: [],
      zoom: 1,
      views: []
    })
  )
  await write('boards/main/characters/ana.md', `---\nid: ana\ntype: character\nname: Ana\ncolour: '#2E86C1'\n---\n`)
  await write('boards/main/timeline/ch1.md', `---\nid: ch1\nlabel: Chapter 1\norder: 1\n---\n`)
  await write(
    'boards/main/notes/opening.md',
    `---\nuid: n_0001\ntitle: Opening\nstatus: idea\nboards:\n  - main\n---\nShe arrives.\n`
  )
}

const card = (): ReturnType<Page['locator']> => window.locator('.board-card', { hasText: 'Opening' })
const note = (): Promise<string> => fs.readFile(join(projectDir, 'boards/main/notes/opening.md'), 'utf8')

/** Right-click the card, hover a menu item, and pick from its list. */
async function pick(item: string, choice: string): Promise<void> {
  await card().click({ button: 'right' })
  const sub = window.locator('.context-submenu', { hasText: item })
  await sub.locator('.context-submenu-item').hover()
  await sub.locator('.context-menu button', { hasText: choice }).click()
  await expect(window.locator('.context-menu')).toHaveCount(0)
}

test.beforeAll(async () => {
  projectDir = join(await fs.mkdtemp(join(tmpdir(), 'zn-cardmenu-e2e-')), 'card-menu')
  await scaffold(projectDir)
  app = await launchApp()
  window = await openProject(app, projectDir)
  await expect(card()).toBeVisible()
})

test.afterAll(async () => {
  await app?.close()
  await fs.rm(join(projectDir, '..'), { recursive: true, force: true }).catch(() => {})
})

test('the menu shows Status and Complete, the current status ticked', async () => {
  await card().click({ button: 'right' })
  const status = window.locator('.context-submenu', { hasText: 'Status' })
  await expect(window.locator('.context-submenu-item')).toHaveText([/Status/, /Complete/])
  // The list stays hidden until the item is hovered.
  await expect(status.locator('.context-menu')).toBeHidden()
  await status.locator('.context-submenu-item').hover()
  await expect(status.locator('.context-menu button', { hasText: 'High-level idea done' }).locator('.context-menu-check')).toHaveText('✓')
  await expect(status.locator('.context-menu button', { hasText: 'Draft done' }).locator('.context-menu-check')).toHaveText('')
  await window.keyboard.press('Escape')
  await window.locator('.board-scroll').click({ position: { x: 5, y: 5 } })
  await expect(window.locator('.context-menu')).toHaveCount(0)
})

test('picking a status saves it to the note and keeps the body', async () => {
  await pick('Status', 'Draft done')
  await expect.poll(note).toContain('status: done')
  expect(await note()).toContain('She arrives.')
  await expect(card().locator('.card-status-icon')).toHaveText('✅')
})

test('picking a % complete saves it, and Not tracked clears it', async () => {
  await pick('Complete', '60%')
  await expect.poll(note).toContain('progress: 60')
  await pick('Complete', 'Not tracked')
  await expect.poll(note).not.toContain('progress:')
})

test('No status clears the status', async () => {
  await pick('Status', 'No status')
  await expect.poll(note).not.toContain('status:')
  expect(await note()).toContain('She arrives.')
})
