import { describe, it, expect } from 'vitest'
import { createParser } from '../src/index'

describe('createParser — integration', () => {
  const parser = createParser({
    components: {
      'data-table': {
        propsMap: {
          columns: '$columns',
          rows: '$rows',
        },
      },
      'stat-card': {
        propsMap: {
          label: '$.label',
          value: '$.value',
          trend: '$.trend',
        },
      },
    },
  })

  it('parses the full example from the spec', () => {
    const input = `Here are the cancelled orders this month:

|||data-table
| Order ID | Product | Price | Status |
|----------|---------|-------|--------|
| ORD-101 | Widget A | ₹499 | Cancelled |
| ORD-102 | Widget B | ₹899 | Cancelled |
|||

You lost ₹2,697 in revenue.

|||stat-card {"label": "Cancellation Rate", "value": "12%", "trend": "up"}
|||`

    const skeleton = parser.parse(input)
    expect(skeleton).toHaveLength(4)

    expect(skeleton[0]).toEqual({
      type: 'markdown',
      content: 'Here are the cancelled orders this month:',
    })

    expect(skeleton[1].type).toBe('component')
    expect(skeleton[1]).toMatchObject({
      type: 'component',
      name: 'data-table',
    })
    const table = skeleton[1] as { props: { columns: string[]; rows: Record<string, string>[] } }
    expect(table.props.columns).toEqual(['Order ID', 'Product', 'Price', 'Status'])
    expect(table.props.rows).toHaveLength(2)
    expect(table.props.rows[0]['Order ID']).toBe('ORD-101')
    expect(table.props.rows[1]['Price']).toBe('₹899')

    expect(skeleton[2]).toEqual({
      type: 'markdown',
      content: 'You lost ₹2,697 in revenue.',
    })

    expect(skeleton[3]).toMatchObject({
      type: 'component',
      name: 'stat-card',
      props: { label: 'Cancellation Rate', value: '12%', trend: 'up' },
    })
  })

  it('handles plain markdown with no annotations', () => {
    const skeleton = parser.parse('# Hello\n\nJust plain markdown.')
    expect(skeleton).toHaveLength(1)
    expect(skeleton[0].type).toBe('markdown')
  })

  it('works with no config (zero-config mode)', () => {
    const bare = createParser()
    const skeleton = bare.parse(`Text before

|||custom-widget {"key": "val"}
inner content
|||

Text after`)

    expect(skeleton).toHaveLength(3)
    expect(skeleton[1]).toMatchObject({
      type: 'component',
      name: 'custom-widget',
      props: { key: 'val' },
    })
  })
})
