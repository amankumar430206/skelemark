import { describe, it, expect } from 'vitest'
import { createParser, SkeletonBlock } from '../src/index'

function collectStream(
  chunks: string[],
  config?: Parameters<typeof createParser>[0]
): { perChunk: SkeletonBlock[][]; all: SkeletonBlock[] } {
  const parser = createParser(config)
  const stream = parser.createStream()
  const perChunk: SkeletonBlock[][] = []
  const all: SkeletonBlock[] = []

  for (const chunk of chunks) {
    const blocks = stream.push(chunk)
    perChunk.push(blocks)
    all.push(...blocks)
  }
  const final = stream.end()
  perChunk.push(final)
  all.push(...final)

  return { perChunk, all }
}

describe('streaming parser', () => {
  describe('basic streaming', () => {
    it('single chunk produces same result as parse()', () => {
      const input = `Hello world

|||stat-card {"label": "Test", "value": "42"}
|||

Goodbye`

      const parser = createParser()
      const expected = parser.parse(input)
      const { all } = collectStream([input + '\n'])
      // end() may also produce blocks, so collect everything
      expect(all).toEqual(expected)
    })

    it('character-by-character streaming produces correct output', () => {
      const input = `Hello\n|||comp\ncontent\n|||\nBye\n`
      const chars = input.split('').map((c) => c)
      const { all } = collectStream(chars)

      expect(all).toHaveLength(3)
      expect(all[0]).toMatchObject({ type: 'markdown', content: 'Hello' })
      expect(all[1]).toMatchObject({ type: 'component', name: 'comp', raw: 'content' })
      expect(all[2]).toMatchObject({ type: 'markdown', content: 'Bye' })
    })

    it('line-by-line streaming', () => {
      const lines = [
        'Some text\n',
        '\n',
        '|||data-table\n',
        '| A | B |\n',
        '|---|---|\n',
        '| 1 | 2 |\n',
        '|||\n',
        '\n',
        'More text\n',
      ]

      const config = {
        components: {
          'data-table': { propsMap: { columns: '$columns', rows: '$rows' } },
        },
      }

      const { all } = collectStream(lines, config)
      expect(all).toHaveLength(3)
      expect(all[0]).toMatchObject({ type: 'markdown', content: 'Some text' })
      expect(all[1]).toMatchObject({
        type: 'component',
        name: 'data-table',
      })
      const table = all[1] as { props: { columns: string[]; rows: Record<string, string>[] } }
      expect(table.props.columns).toEqual(['A', 'B'])
      expect(table.props.rows).toEqual([{ A: '1', B: '2' }])
      expect(all[2]).toMatchObject({ type: 'markdown', content: 'More text' })
    })
  })

  describe('incremental emission', () => {
    it('emits markdown block as soon as a fence opens', () => {
      const { perChunk } = collectStream([
        'Hello world\n',
        '|||comp\n',
      ])

      // After "Hello world\n" — no emission yet, could still be more markdown
      expect(perChunk[0]).toHaveLength(0)
      // After "|||comp\n" — markdown before the fence is flushed
      expect(perChunk[1]).toHaveLength(1)
      expect(perChunk[1][0]).toMatchObject({ type: 'markdown', content: 'Hello world' })
    })

    it('emits component block as soon as the closing fence arrives', () => {
      const { perChunk } = collectStream([
        '|||stat-card {"value": "99"}\n',
        '|||\n',
        'After\n',
      ])

      // After opening fence — nothing emitted yet
      expect(perChunk[0]).toHaveLength(0)
      // After closing fence — component is emitted
      expect(perChunk[1]).toHaveLength(1)
      expect(perChunk[1][0]).toMatchObject({
        type: 'component',
        name: 'stat-card',
        props: { value: '99' },
      })
    })

    it('emits multiple blocks from a single chunk', () => {
      const { all } = collectStream([
        'Text\n|||comp\ncontent\n|||\nMore\n',
      ])

      expect(all).toHaveLength(3)
      expect(all[0]).toMatchObject({ type: 'markdown', content: 'Text' })
      expect(all[1]).toMatchObject({ type: 'component', name: 'comp' })
      expect(all[2]).toMatchObject({ type: 'markdown', content: 'More' })
    })
  })

  describe('chunk boundary edge cases', () => {
    it('fence split across chunks: || then |comp', () => {
      const { all } = collectStream([
        'Text\n||',
        '|comp\ncontent\n|||\n',
      ])

      expect(all).toHaveLength(2)
      expect(all[0]).toMatchObject({ type: 'markdown', content: 'Text' })
      expect(all[1]).toMatchObject({ type: 'component', name: 'comp' })
    })

    it('fence split: ||| then comp on same partial line', () => {
      const { all } = collectStream([
        'Before\n|||',
        'widget\ninside\n|||\nAfter\n',
      ])

      expect(all).toHaveLength(3)
      expect(all[0]).toMatchObject({ type: 'markdown', content: 'Before' })
      expect(all[1]).toMatchObject({ type: 'component', name: 'widget' })
      expect(all[2]).toMatchObject({ type: 'markdown', content: 'After' })
    })

    it('closing fence split across chunks', () => {
      const { all } = collectStream([
        '|||comp\ncontent\n',
        '|',
        '|',
        '|\n',
        'After\n',
      ])

      expect(all).toHaveLength(2)
      expect(all[0]).toMatchObject({ type: 'component', name: 'comp' })
      expect(all[1]).toMatchObject({ type: 'markdown', content: 'After' })
    })

    it('newline arrives in separate chunk', () => {
      const { all } = collectStream([
        '|||comp',
        '\n',
        'content',
        '\n',
        '|||',
        '\n',
      ])

      expect(all).toHaveLength(1)
      expect(all[0]).toMatchObject({ type: 'component', name: 'comp', raw: 'content' })
    })

    it('inline JSON split across chunks', () => {
      const { all } = collectStream([
        '|||stat-card {"lab',
        'el": "Revenue", "val',
        'ue": "42%"}\n|||\n',
      ])

      expect(all).toHaveLength(1)
      expect(all[0]).toMatchObject({
        type: 'component',
        name: 'stat-card',
        props: { label: 'Revenue', value: '42%' },
      })
    })

    it('table row split across chunks', () => {
      const config = {
        components: {
          'data-table': { propsMap: { columns: '$columns', rows: '$rows' } },
        },
      }

      const { all } = collectStream(
        [
          '|||data-table\n| Name |',
          ' Age |\n|---',
          '|---|\n| Alice',
          ' | 30 |\n|||\n',
        ],
        config
      )

      expect(all).toHaveLength(1)
      const table = all[0] as { props: { columns: string[]; rows: Record<string, string>[] } }
      expect(table.props.columns).toEqual(['Name', 'Age'])
      expect(table.props.rows).toEqual([{ Name: 'Alice', Age: '30' }])
    })
  })

  describe('unclosed fences in streaming', () => {
    it('unclosed fence degrades to markdown on end()', () => {
      const { all } = collectStream([
        'Before\n|||comp\nstuff inside\n',
      ])

      expect(all).toHaveLength(2)
      expect(all[0]).toMatchObject({ type: 'markdown', content: 'Before' })
      expect(all[1]).toMatchObject({ type: 'markdown' })
      const md = all[1] as { content: string }
      expect(md.content).toContain('|||comp')
      expect(md.content).toContain('stuff inside')
    })

    it('unclosed fence with no prior content', () => {
      const { all } = collectStream(['|||orphan\ndata\n'])

      expect(all).toHaveLength(1)
      expect(all[0].type).toBe('markdown')
      const md = all[0] as { content: string }
      expect(md.content).toContain('|||orphan')
    })
  })

  describe('multiple components in sequence', () => {
    it('back-to-back components stream correctly', () => {
      const { all } = collectStream([
        '|||comp-a\na-content\n|||\n|||comp-b\nb-content\n|||\n',
      ])

      expect(all).toHaveLength(2)
      expect(all[0]).toMatchObject({ type: 'component', name: 'comp-a', raw: 'a-content' })
      expect(all[1]).toMatchObject({ type: 'component', name: 'comp-b', raw: 'b-content' })
    })

    it('alternating markdown and components across many chunks', () => {
      const { all } = collectStream([
        'Intro\n',
        '|||card-1\n',
        '|||\n',
        'Middle\n',
        '|||card-2\n',
        '|||\n',
        'End\n',
      ])

      expect(all).toHaveLength(5)
      expect(all[0]).toMatchObject({ type: 'markdown', content: 'Intro' })
      expect(all[1]).toMatchObject({ type: 'component', name: 'card-1' })
      expect(all[2]).toMatchObject({ type: 'markdown', content: 'Middle' })
      expect(all[3]).toMatchObject({ type: 'component', name: 'card-2' })
      expect(all[4]).toMatchObject({ type: 'markdown', content: 'End' })
    })
  })

  describe('empty and whitespace', () => {
    it('empty chunks produce no blocks', () => {
      const { perChunk, all } = collectStream(['', '', '', ''])
      for (const chunk of perChunk) {
        expect(chunk).toHaveLength(0)
      }
      expect(all).toHaveLength(0)
    })

    it('whitespace-only stream produces no blocks', () => {
      const { all } = collectStream(['  ', '\n', '  \n', '\n'])
      expect(all).toHaveLength(0)
    })

    it('empty component block streams correctly', () => {
      const { all } = collectStream([
        '|||empty\n',
        '|||\n',
      ])

      expect(all).toHaveLength(1)
      expect(all[0]).toMatchObject({ type: 'component', name: 'empty', raw: '' })
    })
  })

  describe('consistency with parse()', () => {
    const inputs = [
      'Plain markdown only',
      '|||comp\ncontent\n|||',
      'Before\n|||comp\ncontent\n|||\nAfter',
      '|||a\n|||\n|||b\n|||',
      '|||comp {"key": "value"}\n|||',
      'Text\n|||unclosed\nstuff',
      '',
      '   \n\n   ',
    ]

    for (const input of inputs) {
      it(`matches parse() for: "${input.slice(0, 40)}..."`, () => {
        const parser = createParser()
        const expected = parser.parse(input)

        // Stream the whole input as one chunk + end
        const stream = parser.createStream()
        const blocks = [...stream.push(input + '\n'), ...stream.end()]

        expect(blocks).toEqual(expected)
      })
    }
  })
})
