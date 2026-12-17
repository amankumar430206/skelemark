import { describe, it, expect } from 'vitest'
import { segment } from '../src/parser/segmenter'

describe('segmenter', () => {
  it('returns a single markdown block for plain text', () => {
    const result = segment('Hello world')
    expect(result).toEqual([{ type: 'markdown', content: 'Hello world' }])
  })

  it('splits markdown and component blocks', () => {
    const input = `Some text

|||data-table
| A | B |
|---|---|
| 1 | 2 |
|||

More text`

    const result = segment(input)
    expect(result).toHaveLength(3)
    expect(result[0]).toEqual({ type: 'markdown', content: 'Some text' })
    expect(result[1].type).toBe('component')
    expect(result[1].annotation).toBe('|||data-table')
    expect(result[1].content).toContain('| A | B |')
    expect(result[2]).toEqual({ type: 'markdown', content: 'More text' })
  })

  it('handles multiple consecutive component blocks', () => {
    const input = `|||comp-a
content a
|||
|||comp-b
content b
|||`

    const result = segment(input)
    expect(result).toHaveLength(2)
    expect(result[0].type).toBe('component')
    expect(result[1].type).toBe('component')
  })

  it('degrades unclosed fence to markdown', () => {
    const input = `Before

|||unclosed-comp
some content inside`

    const result = segment(input)
    expect(result).toHaveLength(2)
    expect(result[0]).toEqual({ type: 'markdown', content: 'Before' })
    expect(result[1].type).toBe('markdown')
    expect(result[1].content).toContain('|||unclosed-comp')
    expect(result[1].content).toContain('some content inside')
  })

  it('handles empty component blocks', () => {
    const input = `|||stat-card {"label": "Test"}
|||`

    const result = segment(input)
    expect(result).toHaveLength(1)
    expect(result[0].type).toBe('component')
    expect(result[0].content).toBe('')
  })

  it('handles empty input', () => {
    expect(segment('')).toEqual([])
  })
})
