import { describe, expect, it } from 'vitest'
import {
  birthYear,
  compareDates,
  formatPartialDate,
  isPartialDate,
  lifespan,
  sortYear,
  toPartialDate
} from '@shared/dates'
import { birthOrder } from '@shared/graph'
import type { Character } from '@shared/types'
import { characterToFrontmatter, frontmatterToCharacter } from '../../src/main/data/mappers'
import { parseFrontmatter, serializeFrontmatter } from '../../src/main/data/frontmatter'

/** BC years in `birthday` / `died`, as Zyx Plot writes them (Zyx Plot #59, #247). */

describe('reading a year with its era (#247)', () => {
  it('reads it the way Zyx Plot does', () => {
    expect(toPartialDate('85000 BC')).toBe('85000 BC')
    expect(toPartialDate(' ~85,000 bc ')).toBe('~85000 BC')
    expect(toPartialDate('1875 CE')).toBe('1875 AD')
    expect(toPartialDate('78157 BCE')).toBe('78157 BC')
    expect(toPartialDate('0 BC')).toBeUndefined()
    expect(toPartialDate('8325 VC')).toBeUndefined()
    expect(toPartialDate('1984-06-12')).toBe('1984-06-12')
  })

  it('accepts it in the form, and shows it with separators', () => {
    expect(isPartialDate('85000 BC')).toBe(true)
    expect(isPartialDate('~78157 BC')).toBe(true)
    expect(isPartialDate('8325 VC')).toBe(false)
    expect(formatPartialDate('85000 BC')).toBe('85,000 BC')
    expect(formatPartialDate('~1875 AD')).toBe('~1875 AD')
    expect(formatPartialDate('9000 BC')).toBe('9000 BC')
    expect(lifespan('85000 BC', '84900 BC')).toBe('85,000 BC – 84,900 BC')
    expect(lifespan('~78157 BC')).toBe('b. ~78,157 BC')
  })

  it('leaves BC birthdays off the family tree timeline', () => {
    expect(birthYear('85000 BC')).toBeNull()
    expect(birthYear('1875 AD')).toBeNull()
    expect(birthYear('1984-06-12')).toBe(1984)
  })
})

describe('a character saved by StoryLine keeps it (#247)', () => {
  it('round-trips birthday and died unchanged', () => {
    const file = '---\nid: elder\nname: Elder\nbirthday: 85000 BC\ndied: ~84900 BC\n---\n'
    const char = frontmatterToCharacter(parseFrontmatter(file).data, 'elder')
    expect(char.birthday).toBe('85000 BC')
    expect(char.died).toBe('~84900 BC')
    const again = parseFrontmatter(serializeFrontmatter(characterToFrontmatter(char), '')).data
    expect(again.birthday).toBe('85000 BC')
    expect(again.died).toBe('~84900 BC')
  })
})

describe('ordering by date (#247)', () => {
  it('uses astronomical years: 1 BC is 0', () => {
    expect(sortYear('1 BC')).toBe(0)
    expect(sortYear('85000 BC')).toBe(-84999)
    expect(sortYear('1875 AD')).toBe(1875)
    expect(sortYear('1984-06')).toBe(1984)
    expect(sortYear('someday')).toBeNull()
  })

  it('puts BC before AD and ISO dates, and keeps ISO order', () => {
    const dates = ['1984-06-12', '85000 BC', '1875 AD', '300 BC', '1984-01']
    expect([...dates].sort(compareDates)).toEqual(['85000 BC', '300 BC', '1875 AD', '1984-01', '1984-06-12'])
  })

  it('orders siblings by it', () => {
    const c = (id: string, birthday: string): Character => ({ id, name: id, birthday }) as Character
    const kids = [c('a', '1984'), c('b', '85000 BC'), c('c', '300 BC')]
    expect(kids.sort(birthOrder).map((k) => k.id)).toEqual(['b', 'c', 'a'])
  })
})
