import { describe, it, expect, beforeEach, afterEach } from 'vitest'
import { promises as fs } from 'fs'
import { join } from 'path'
import { tmpdir } from 'os'
import { ensureBoardDirs, readBoard, writeBoard } from '@main/data/repository'
import { defaultBoard } from '@main/projectService'
import { BOARD_TAB_HINT, boardTabTitle } from '../../src/renderer/src/components/board/boardTab'

/** Board descriptions written by Zyx Plot (#34) are read and shown here (#242). */

let root: string
const file = (): string => join(root, 'boards', 'main', 'board.json')
const writeRaw = async (extra: Record<string, unknown>): Promise<void> =>
  fs.writeFile(file(), JSON.stringify({ ...defaultBoard(), ...extra }, null, 2))

beforeEach(async () => {
  root = await fs.mkdtemp(join(tmpdir(), 'zn-story-line-desc-'))
  await ensureBoardDirs(root, 'main')
})
afterEach(async () => {
  await fs.rm(root, { recursive: true, force: true })
})

describe('board description in board.json (#242)', () => {
  it('is read as written, line breaks kept', async () => {
    await writeRaw({ description: 'Act one\nAct two' })
    expect((await readBoard(root, 'main')).value.description).toBe('Act one\nAct two')
  })

  it('survives a save by StoryLine, right after the name', async () => {
    await writeRaw({ description: 'Keep me' })
    const { value } = await readBoard(root, 'main')
    await writeBoard(root, { ...value, name: 'Renamed' })
    const saved = JSON.parse(await fs.readFile(file(), 'utf8')) as Record<string, unknown>
    expect(saved.description).toBe('Keep me')
    expect(Object.keys(saved).slice(0, 3)).toEqual(['id', 'name', 'description'])
  })

  it('is absent when missing, empty or not a string', async () => {
    for (const extra of [{}, { description: '  ' }, { description: 42 }]) {
      await writeRaw(extra)
      expect((await readBoard(root, 'main')).value).not.toHaveProperty('description')
    }
  })
})

describe('boardTabTitle (#242)', () => {
  it('in the app: the hint, then --- and the description', () => {
    expect(boardTabTitle({})).toBe(BOARD_TAB_HINT)
    expect(boardTabTitle({ description: ' Line one\nLine two ' })).toBe(`${BOARD_TAB_HINT}\n---\nLine one\nLine two`)
  })

  it('on the published site: only the description, or no tooltip', () => {
    expect(boardTabTitle({ description: '**Plain** text' }, true)).toBe('**Plain** text')
    expect(boardTabTitle({}, true)).toBeUndefined()
    expect(boardTabTitle({ description: ' ' }, true)).toBeUndefined()
  })
})
