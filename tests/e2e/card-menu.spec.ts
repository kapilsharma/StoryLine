import { test, expect, type ElectronApplication, type Page } from '@playwright/test'
import { promises as fs } from 'fs'
import { join } from 'path'
import { tmpdir } from 'os'
import { launchApp, openProject } from './launch-app'

/**
 * The card's right-click menu sets status and % complete (Issue #234) and the
 * card's image (#235). What it offers is unit-tested in `card-menu.test.ts`;
 * this checks the hover lists and the image dialog work in the real window and
 * a pick is saved to the note without touching its body.
 */

let app: ElectronApplication
let window: Page
let projectDir: string

const svg = (fill: string): string =>
  `<svg xmlns="http://www.w3.org/2000/svg" width="40" height="30" viewBox="0 0 40 30"><rect width="40" height="30" fill="${fill}"/></svg>`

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
  await write('boards/main/assets/map.svg', svg('#2E86C1'))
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

test.describe('image (#235)', () => {
  const assets = (): string => join(projectDir, 'assets') // the project's since schema 5 (Zyx Plot #87)
  const menuButton = (label: string): ReturnType<Page['locator']> =>
    window.locator('.context-menu > button', { hasText: label })

  test('a text card offers Choose image only', async () => {
    await card().click({ button: 'right' })
    await expect(menuButton('Choose image…')).toBeVisible()
    await expect(menuButton('Remove image')).toHaveCount(0)
    await window.keyboard.press('Escape')
    await window.locator('.board-scroll').click({ position: { x: 5, y: 5 } })
  })

  test('Choose image picks a picture already on the board', async () => {
    await card().click({ button: 'right' })
    await menuButton('Choose image…').click()
    const chooser = window.getByRole('group', { name: 'Choose an image' })
    await chooser.getByRole('button', { name: 'map.svg' }).click()
    await expect(chooser).toHaveCount(0)
    await expect.poll(note).toContain('image: assets/map.svg')
    expect(await note()).toContain('She arrives.')
    await expect(card().locator('img.card-image')).toHaveAttribute('src', 'zn-asset://main/map.svg')
  })

  test('Change image can upload a new picture into the board assets', async () => {
    const outside = join(projectDir, '..', 'Castle Gate.svg')
    await fs.writeFile(outside, svg('#E67E22'))
    await app.evaluate(({ dialog }, file) => {
      dialog.showOpenDialog = async () => ({ canceled: false, filePaths: [file] })
    }, outside)
    await card().click({ button: 'right' })
    await menuButton('Change image…').click()
    await window.getByRole('button', { name: 'Upload new image…' }).click()
    await expect(window.getByRole('group', { name: 'Choose an image' })).toHaveCount(0)
    await expect.poll(note).not.toContain('image: assets/map.svg')
    const copied = (await fs.readdir(assets())).filter((f) => f !== 'map.svg')
    expect(copied).toHaveLength(1)
    expect(await note()).toContain(`image: assets/${copied[0]}`)
  })

  test('Cancel closes the dialog and changes nothing', async () => {
    const before = await note()
    await card().click({ button: 'right' })
    await menuButton('Change image…').click()
    await window.getByRole('button', { name: 'Cancel' }).click()
    await expect(window.getByRole('group', { name: 'Choose an image' })).toHaveCount(0)
    expect(await note()).toBe(before)
  })

  test('Remove image clears the reference but keeps the file', async () => {
    const files = await fs.readdir(assets())
    await card().click({ button: 'right' })
    await menuButton('Remove image').click()
    await expect.poll(note).not.toContain('image:')
    expect(await note()).toContain('She arrives.')
    await expect(card().locator('img.card-image')).toHaveCount(0)
    expect(await fs.readdir(assets())).toEqual(files)
  })
})
