import { describe, it, expect } from 'vitest'
import { parseAnnotation } from '../src/parser/component'

describe('parseAnnotation', () => {
  it('parses component name without props', () => {
    const result = parseAnnotation('|||data-table')
    expect(result).toEqual({ name: 'data-table', inlineProps: {} })
  })

  it('parses component name with inline JSON props', () => {
    const result = parseAnnotation('|||stat-card {"label": "Revenue", "value": "12%"}')
    expect(result).toEqual({
      name: 'stat-card',
      inlineProps: { label: 'Revenue', value: '12%' },
    })
  })

  it('handles malformed JSON gracefully', () => {
    const result = parseAnnotation('|||stat-card {bad json}')
    expect(result).toEqual({ name: 'stat-card', inlineProps: {} })
  })

  it('returns null for non-annotation lines', () => {
    expect(parseAnnotation('regular text')).toBeNull()
    expect(parseAnnotation('|||')).toBeNull()
    expect(parseAnnotation('||| spaced')).toBeNull()
  })

  it('handles complex nested JSON props', () => {
    const result = parseAnnotation('|||chart {"type": "bar", "config": {"stacked": true}}')
    expect(result).toEqual({
      name: 'chart',
      inlineProps: { type: 'bar', config: { stacked: true } },
    })
  })
})
