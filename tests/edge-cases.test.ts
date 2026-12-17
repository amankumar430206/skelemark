import { describe, it, expect } from 'vitest'
import { createParser } from '../src/index'

describe('edge cases', () => {
  const parser = createParser({
    components: {
      'data-table': {
        propsMap: { columns: '$columns', rows: '$rows' },
      },
    },
  })

  it('unclosed fence degrades to markdown', () => {
    const skeleton = parser.parse(`Before

|||data-table
| A | B |
|---|---|
| 1 | 2 |`)

    expect(skeleton).toHaveLength(2)
    expect(skeleton[0]).toMatchObject({ type: 'markdown', content: 'Before' })
    expect(skeleton[1].type).toBe('markdown')
    const md = skeleton[1] as { content: string }
    expect(md.content).toContain('|||data-table')
  })

  it('empty component block', () => {
    const skeleton = parser.parse(`|||stat-card {"value": "100"}
|||`)

    expect(skeleton).toHaveLength(1)
    expect(skeleton[0]).toMatchObject({
      type: 'component',
      name: 'stat-card',
      props: { value: '100' },
      raw: '',
    })
  })

  it('component with malformed JSON still works', () => {
    const skeleton = parser.parse(`|||widget {not json}
content
|||`)

    expect(skeleton).toHaveLength(1)
    expect(skeleton[0]).toMatchObject({
      type: 'component',
      name: 'widget',
      props: {},
    })
  })

  it('multiple markdown blocks separated by components', () => {
    const skeleton = parser.parse(`First paragraph

|||comp-a
|||

Second paragraph

|||comp-b
|||

Third paragraph`)

    expect(skeleton).toHaveLength(5)
    expect(skeleton[0]).toMatchObject({ type: 'markdown', content: 'First paragraph' })
    expect(skeleton[1]).toMatchObject({ type: 'component', name: 'comp-a' })
    expect(skeleton[2]).toMatchObject({ type: 'markdown', content: 'Second paragraph' })
    expect(skeleton[3]).toMatchObject({ type: 'component', name: 'comp-b' })
    expect(skeleton[4]).toMatchObject({ type: 'markdown', content: 'Third paragraph' })
  })

  it('handles whitespace-only input', () => {
    const skeleton = parser.parse('   \n\n   ')
    expect(skeleton).toHaveLength(0)
  })

  it('component immediately at start of input', () => {
    const skeleton = parser.parse(`|||data-table
| X |
|---|
| 1 |
|||`)

    expect(skeleton).toHaveLength(1)
    expect(skeleton[0].type).toBe('component')
  })

  it('back-to-back components with no gap', () => {
    const skeleton = parser.parse(`|||comp-a
a-content
|||
|||comp-b
b-content
|||`)

    expect(skeleton).toHaveLength(2)
    expect(skeleton[0]).toMatchObject({ type: 'component', name: 'comp-a' })
    expect(skeleton[1]).toMatchObject({ type: 'component', name: 'comp-b' })
  })
})
