import { describe, it, expect, beforeEach, afterEach } from 'vitest'
import { promises as fs } from 'fs'
import { join } from 'path'
import { tmpdir } from 'os'
import { ensureBoardDirs, readTimelineUnit, writeTimelineUnit } from '@main/data/repository'
import { parseFrontmatter } from '@main/data/frontmatter'

/** New scenes start with no body, as in Zyx Plot #25 (#246). */

let root: string
const path = (id: string): string => join(root, 'boards', 'main', 'timeline', `${id}.md`)

beforeEach(async () => {
  root = await fs.mkdtemp(join(tmpdir(), 'zn-story-line-scene-'))
  await ensureBoardDirs(root, 'main')
})
afterEach(async () => {
  await fs.rm(root, { recursive: true, force: true })
})

describe('scene body (#246)', () => {
  it('a new scene has frontmatter and no body', async () => {
    await writeTimelineUnit(root, 'main', { id: 'ch1', label: 'Chapter 1', order: 0 })
    const text = await fs.readFile(path('ch1'), 'utf8')
    expect(text).not.toContain('## Notes')
    expect(text).not.toContain('## Research')
    expect(parseFrontmatter(text).body.trim()).toBe('')
    expect((await readTimelineUnit(root, 'main', 'ch1')).value.hasNote).toBeFalsy()
  })

  it('an existing body is kept as written when the scene is saved', async () => {
    await writeTimelineUnit(root, 'main', { id: 'ch1', label: 'Chapter 1', order: 0 })
    await fs.appendFile(path('ch1'), '\nThe storm breaks.\n')
    await writeTimelineUnit(root, 'main', { id: 'ch1', label: 'Renamed', order: 0 })
    expect(parseFrontmatter(await fs.readFile(path('ch1'), 'utf8')).body).toContain('The storm breaks.')
    expect((await readTimelineUnit(root, 'main', 'ch1')).value.hasNote).toBe(true)
  })

  it('an old skeleton-only scene still reads as no note, and is left as it is', async () => {
    const old = '---\nid: ch1\nlabel: Chapter 1\norder: 0\n---\n\n## Notes\n\n\n## Research\n\n'
    await fs.writeFile(path('ch1'), old)
    expect((await readTimelineUnit(root, 'main', 'ch1')).value.hasNote).toBeFalsy()
    expect(await fs.readFile(path('ch1'), 'utf8')).toBe(old)
  })
})
