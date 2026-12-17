import { describe, it, expect } from 'vitest'
import { parseTable } from '../src/parser/table'

describe('parseTable', () => {
  it('parses a standard markdown table', () => {
    const input = `| Name | Age |
|------|-----|
| Alice | 30 |
| Bob | 25 |`

    const result = parseTable(input)
    expect(result).toEqual({
      columns: ['Name', 'Age'],
      rows: [
        { Name: 'Alice', Age: '30' },
        { Name: 'Bob', Age: '25' },
      ],
    })
  })

  it('handles tables without separator row', () => {
    const input = `| A | B |
| 1 | 2 |`

    const result = parseTable(input)
    expect(result).toEqual({
      columns: ['A', 'B'],
      rows: [{ A: '1', B: '2' }],
    })
  })

  it('handles missing cells gracefully', () => {
    const input = `| A | B | C |
|---|---|---|
| 1 |`

    const result = parseTable(input)
    expect(result).not.toBeNull()
    expect(result!.rows[0]).toEqual({ A: '1', B: '', C: '' })
  })

  it('returns null for non-table content', () => {
    expect(parseTable('just some text')).toBeNull()
    expect(parseTable('')).toBeNull()
  })

  it('handles tables with currency and special chars', () => {
    const input = `| Product | Price |
|---------|-------|
| Widget A | ₹499 |`

    const result = parseTable(input)
    expect(result!.rows[0]).toEqual({ Product: 'Widget A', Price: '₹499' })
  })
})
