import { describe, it, expect } from 'vitest'
import { resolveProps } from '../src/resolver/props'

describe('resolveProps', () => {
  it('extracts table columns and rows via $columns/$rows', () => {
    const raw = `| A | B |
|---|---|
| 1 | 2 |`

    const result = resolveProps(
      { cols: '$columns', data: '$rows' },
      {},
      raw
    )

    expect(result.cols).toEqual(['A', 'B'])
    expect(result.data).toEqual([{ A: '1', B: '2' }])
  })

  it('extracts inline props via $.key', () => {
    const result = resolveProps(
      { title: '$.label', pct: '$.value' },
      { label: 'Revenue', value: '42%', extra: 'bonus' },
      ''
    )

    expect(result.title).toBe('Revenue')
    expect(result.pct).toBe('42%')
    expect(result.extra).toBe('bonus')
  })

  it('extracts list items via $items', () => {
    const raw = '- Apple\n- Banana\n- Cherry'
    const result = resolveProps({ fruits: '$items' }, {}, raw)
    expect(result.fruits).toEqual(['Apple', 'Banana', 'Cherry'])
  })

  it('provides $raw mapping', () => {
    const result = resolveProps({ content: '$raw' }, {}, 'raw content here')
    expect(result.content).toBe('raw content here')
  })

  it('passes through inline props when no propsMap', () => {
    const result = resolveProps(undefined, { a: 1, b: 'two' }, '')
    expect(result).toEqual({ a: 1, b: 'two' })
  })

  it('inline props not in propsMap still come through', () => {
    const result = resolveProps(
      { mapped: '$.x' },
      { x: 10, y: 20 },
      ''
    )
    expect(result.mapped).toBe(10)
    expect(result.y).toBe(20)
  })
})
