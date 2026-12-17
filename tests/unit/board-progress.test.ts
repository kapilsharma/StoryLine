import { describe, it, expect, beforeEach, afterEach } from 'vitest'
import { promises as fs } from 'fs'
import { join } from 'path'
import { tmpdir } from 'os'
import { ensureBoardDirs, readBoard, writeBoard } from '@main/data/repository'
import { defaultBoard } from '@main/projectService'

/** A board's % complete, set by hand in Zyx Plot (#63), is kept here (#248). */

let root: string
const file = (): string => join(root, 'boards', 'main', 'board.json')
const writeRaw = async (extra: Record<string, unknown>): Promise<void> =>
  fs.writeFile(file(), JSON.stringify({ ...defaultBoard(), ...extra }, null, 2))
const saved = async (): Promise<Record<string, unknown>> =>
  JSON.parse(await fs.readFile(file(), 'utf8')) as Record<string, unknown>

beforeEach(async () => {
  root = await fs.mkdtemp(join(tmpdir(), 'zn-story-line-progress-'))
  await ensureBoardDirs(root, 'main')
})
afterEach(async () => {
  await fs.rm(root, { recursive: true, force: true })
})

describe('board progress in board.json (#248)', () => {
  it('survives a save by StoryLine', async () => {
    await writeRaw({ progress: 40 })
    const { value } = await readBoard(root, 'main')
    expect(value.progress).toBe(40)
    await writeBoard(root, { ...value, name: 'Renamed' })
    expect((await saved()).progress).toBe(40)
  })

  it('keeps 0, which is a choice, not "not tracked"', async () => {
    await writeRaw({ progress: 0 })
    expect((await readBoard(root, 'main')).value.progress).toBe(0)
  })

  it('reads a hand-typed value leniently, as a card\'s % complete', async () => {
    await writeRaw({ progress: '35%' })
    expect((await readBoard(root, 'main')).value.progress).toBe(35)
    await writeRaw({ progress: 140 })
    expect((await readBoard(root, 'main')).value.progress).toBe(100)
  })

  it('is absent when missing or not a %, so such a board is written back as before', async () => {
    for (const extra of [{}, { progress: 'lots' }, { progress: null }]) {
      await writeRaw(extra)
      const { value } = await readBoard(root, 'main')
      expect(value).not.toHaveProperty('progress')
      await writeBoard(root, value)
      expect(await saved()).not.toHaveProperty('progress')
    }
  })

  it('sits after the description, where Zyx Plot writes it', async () => {
    await writeRaw({ description: 'Draft 2', progress: 60 })
    await writeBoard(root, (await readBoard(root, 'main')).value)
    expect(Object.keys(await saved()).slice(0, 4)).toEqual(['id', 'name', 'description', 'progress'])
  })
})
