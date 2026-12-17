import { describe, it, expect } from 'vitest'
import { parseList } from '../src/parser/list'

describe('parseList', () => {
  it('parses unordered list with dashes', () => {
    const result = parseList('- Item 1\n- Item 2\n- Item 3')
    expect(result).toEqual(['Item 1', 'Item 2', 'Item 3'])
  })

  it('parses unordered list with asterisks', () => {
    const result = parseList('* Alpha\n* Beta')
    expect(result).toEqual(['Alpha', 'Beta'])
  })

  it('parses ordered list', () => {
    const result = parseList('1. First\n2. Second\n3. Third')
    expect(result).toEqual(['First', 'Second', 'Third'])
  })

  it('handles mixed markers', () => {
    const result = parseList('- One\n* Two\n1. Three')
    expect(result).toEqual(['One', 'Two', 'Three'])
  })

  it('returns null for non-list content', () => {
    expect(parseList('Just a paragraph')).toBeNull()
    expect(parseList('')).toBeNull()
  })

  it('handles ordered list with closing paren', () => {
    const result = parseList('1) First\n2) Second')
    expect(result).toEqual(['First', 'Second'])
  })
})
