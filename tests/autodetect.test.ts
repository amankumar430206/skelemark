import { describe, it, expect } from 'vitest'
import { createParser } from '../src/index'

describe('auto-detect', () => {
  describe('disabled by default', () => {
    it('does not auto-detect tables without autoDetect config', () => {
      const parser = createParser()
      const result = parser.parse(`Here are results:

| Name | Score |
|------|-------|
| Alice | 95 |
| Bob | 87 |

Good job!`)

      expect(result).toHaveLength(1)
      expect(result[0].type).toBe('markdown')
    })
  })

  describe('table auto-detection', () => {
    it('detects a markdown table as data-table component', () => {
      const parser = createParser({
        autoDetect: true,
        components: {
          'data-table': { propsMap: { columns: '$columns', rows: '$rows' } },
        },
      })

      const result = parser.parse(`Here are results:

| Name | Score |
|------|-------|
| Alice | 95 |
| Bob | 87 |

Good job!`)

      expect(result).toHaveLength(3)
      expect(result[0]).toMatchObject({ type: 'markdown', content: 'Here are results:' })
      expect(result[1]).toMatchObject({ type: 'component', name: 'data-table' })
      const table = result[1] as { props: { columns: string[]; rows: Record<string, string>[] } }
      expect(table.props.columns).toEqual(['Name', 'Score'])
      expect(table.props.rows).toEqual([
        { Name: 'Alice', Score: '95' },
        { Name: 'Bob', Score: '87' },
      ])
      expect(result[2]).toMatchObject({ type: 'markdown', content: 'Good job!' })
    })

    it('detects multiple tables in one block', () => {
      const parser = createParser({
        autoDetect: true,
        components: {
          'data-table': { propsMap: { columns: '$columns', rows: '$rows' } },
        },
      })

      const result = parser.parse(`First table:

| A | B |
|---|---|
| 1 | 2 |

Second table:

| X | Y |
|---|---|
| 3 | 4 |`)

      expect(result).toHaveLength(4)
      expect(result[0]).toMatchObject({ type: 'markdown', content: 'First table:' })
      expect(result[1]).toMatchObject({ type: 'component', name: 'data-table' })
      expect(result[2]).toMatchObject({ type: 'markdown', content: 'Second table:' })
      expect(result[3]).toMatchObject({ type: 'component', name: 'data-table' })
    })

    it('requires header + separator + at least one data row', () => {
      const parser = createParser({ autoDetect: true })
      const result = parser.parse(`Just a header:

| A | B |
|---|---|`)

      // Only 2 lines (header + separator), not enough for a table
      expect(result).toHaveLength(1)
      expect(result[0].type).toBe('markdown')
    })

    it('can be disabled selectively', () => {
      const parser = createParser({
        autoDetect: { table: false, list: true },
      })

      const result = parser.parse(`| A | B |
|---|---|
| 1 | 2 |`)

      expect(result).toHaveLength(1)
      expect(result[0].type).toBe('markdown')
    })
  })

  describe('list auto-detection', () => {
    it('detects a markdown list as action-list component', () => {
      const parser = createParser({
        autoDetect: true,
        components: {
          'action-list': { propsMap: { items: '$items' } },
        },
      })

      const result = parser.parse(`Things to do:

- Fix the bug
- Write tests
- Deploy to prod

That's it.`)

      expect(result).toHaveLength(3)
      expect(result[0]).toMatchObject({ type: 'markdown', content: 'Things to do:' })
      expect(result[1]).toMatchObject({ type: 'component', name: 'action-list' })
      const list = result[1] as { props: { items: string[] } }
      expect(list.props.items).toEqual(['Fix the bug', 'Write tests', 'Deploy to prod'])
      expect(result[2]).toMatchObject({ type: 'markdown', content: "That's it." })
    })

    it('detects ordered lists', () => {
      const parser = createParser({
        autoDetect: true,
        components: {
          'action-list': { propsMap: { items: '$items' } },
        },
      })

      const result = parser.parse(`Steps:

1. First step
2. Second step
3. Third step`)

      expect(result).toHaveLength(2)
      expect(result[0]).toMatchObject({ type: 'markdown', content: 'Steps:' })
      expect(result[1]).toMatchObject({ type: 'component', name: 'action-list' })
      const list = result[1] as { props: { items: string[] } }
      expect(list.props.items).toEqual(['First step', 'Second step', 'Third step'])
    })

    it('requires at least 2 items for a list', () => {
      const parser = createParser({ autoDetect: true })
      const result = parser.parse(`Just one:

- Single item`)

      expect(result).toHaveLength(1)
      expect(result[0].type).toBe('markdown')
    })
  })

  describe('mixed content', () => {
    it('detects tables and lists in the same response', () => {
      const parser = createParser({
        autoDetect: true,
        components: {
          'data-table': { propsMap: { columns: '$columns', rows: '$rows' } },
          'action-list': { propsMap: { items: '$items' } },
        },
      })

      const result = parser.parse(`Here are your orders:

| Order | Status |
|-------|--------|
| A-001 | Shipped |
| A-002 | Pending |

Recommended actions:

- Follow up on A-002
- Check shipping for A-001

Done.`)

      expect(result).toHaveLength(5)
      expect(result[0]).toMatchObject({ type: 'markdown', content: 'Here are your orders:' })
      expect(result[1]).toMatchObject({ type: 'component', name: 'data-table' })
      expect(result[2]).toMatchObject({ type: 'markdown', content: 'Recommended actions:' })
      expect(result[3]).toMatchObject({ type: 'component', name: 'action-list' })
      expect(result[4]).toMatchObject({ type: 'markdown', content: 'Done.' })
    })
  })

  describe('coexistence with ||| fences', () => {
    it('manual fences take priority, auto-detect runs on remaining markdown', () => {
      const parser = createParser({
        autoDetect: true,
        components: {
          'data-table': { propsMap: { columns: '$columns', rows: '$rows' } },
          'stat-card': { propsMap: { label: '$.label', value: '$.value' } },
        },
      })

      const result = parser.parse(`Summary:

|||stat-card {"label": "Revenue", "value": "$2.8M"}
|||

Details:

| Product | Sales |
|---------|-------|
| Widget  | 150   |

End.`)

      expect(result).toHaveLength(5)
      expect(result[0]).toMatchObject({ type: 'markdown', content: 'Summary:' })
      expect(result[1]).toMatchObject({
        type: 'component',
        name: 'stat-card',
        props: { label: 'Revenue', value: '$2.8M' },
      })
      // "Details:" + table + "End." come from auto-detect on the remaining markdown
      expect(result[2]).toMatchObject({ type: 'markdown', content: 'Details:' })
      expect(result[3]).toMatchObject({ type: 'component', name: 'data-table' })
      expect(result[4]).toMatchObject({ type: 'markdown', content: 'End.' })
    })
  })

  describe('stat auto-detection', () => {
    it('detects **Label:** $value pattern as stat-card', () => {
      const parser = createParser({
        autoDetect: true,
        components: {
          'stat-card': { propsMap: { label: '$.label', value: '$.value' } },
        },
      })

      const result = parser.parse(`Here are the numbers:

**Revenue:** $2.8M
**Users:** 50,000
**Churn Rate:** 12.8%

Looking good!`)

      expect(result).toHaveLength(5)
      expect(result[0]).toMatchObject({ type: 'markdown', content: 'Here are the numbers:' })
      expect(result[1]).toMatchObject({
        type: 'component',
        name: 'stat-card',
        props: { label: 'Revenue', value: '$2.8M' },
      })
      expect(result[2]).toMatchObject({
        type: 'component',
        name: 'stat-card',
        props: { label: 'Users', value: '50,000' },
      })
      expect(result[3]).toMatchObject({
        type: 'component',
        name: 'stat-card',
        props: { label: 'Churn Rate', value: '12.8%' },
      })
      expect(result[4]).toMatchObject({ type: 'markdown', content: 'Looking good!' })
    })

    it('detects **Label** — value (dash separator)', () => {
      const parser = createParser({
        autoDetect: true,
        components: {
          'stat-card': { propsMap: { label: '$.label', value: '$.value' } },
        },
      })

      const result = parser.parse(`**Total Revenue** — $5.2M
**Active Users** — 1.2M`)

      expect(result).toHaveLength(2)
      expect(result[0]).toMatchObject({
        type: 'component',
        name: 'stat-card',
        props: { label: 'Total Revenue', value: '$5.2M' },
      })
      expect(result[1]).toMatchObject({
        type: 'component',
        name: 'stat-card',
        props: { label: 'Active Users', value: '1.2M' },
      })
    })

    it('detects blockquote stat pattern', () => {
      const parser = createParser({
        autoDetect: true,
        components: {
          'stat-card': { propsMap: { label: '$.label', value: '$.value' } },
        },
      })

      const result = parser.parse(`> **Key Metric:** 12.8%
> **Dispatch Rate:** 95.2%`)

      expect(result).toHaveLength(2)
      expect(result[0]).toMatchObject({
        type: 'component',
        name: 'stat-card',
        props: { label: 'Key Metric', value: '12.8%' },
      })
      expect(result[1]).toMatchObject({
        type: 'component',
        name: 'stat-card',
        props: { label: 'Dispatch Rate', value: '95.2%' },
      })
    })

    it('detects plain Label: value when value is a metric', () => {
      const parser = createParser({
        autoDetect: true,
        components: {
          'stat-card': { propsMap: { label: '$.label', value: '$.value' } },
        },
      })

      const result = parser.parse(`Revenue: $2.8M
Total Users: 50,000`)

      expect(result).toHaveLength(2)
      expect(result[0]).toMatchObject({
        type: 'component',
        name: 'stat-card',
        props: { label: 'Revenue', value: '$2.8M' },
      })
      expect(result[1]).toMatchObject({
        type: 'component',
        name: 'stat-card',
        props: { label: 'Total Users', value: '50,000' },
      })
    })

    it('does not detect plain Label: value when value has no metric', () => {
      const parser = createParser({ autoDetect: true })

      const result = parser.parse(`Name: Alice
Status: Active`)

      expect(result).toHaveLength(1)
      expect(result[0].type).toBe('markdown')
    })

    it('detects list-style stats (- **Label:** value)', () => {
      const parser = createParser({
        autoDetect: true,
        components: {
          'stat-card': { propsMap: { label: '$.label', value: '$.value' } },
        },
      })

      const result = parser.parse(`Key metrics:

- **Revenue:** $2.8M
- **Growth:** 15%
- **MRR:** $233K`)

      expect(result).toHaveLength(4)
      expect(result[0]).toMatchObject({ type: 'markdown', content: 'Key metrics:' })
      expect(result[1]).toMatchObject({
        type: 'component',
        name: 'stat-card',
        props: { label: 'Revenue', value: '$2.8M' },
      })
      expect(result[2]).toMatchObject({
        type: 'component',
        name: 'stat-card',
        props: { label: 'Growth', value: '15%' },
      })
      expect(result[3]).toMatchObject({
        type: 'component',
        name: 'stat-card',
        props: { label: 'MRR', value: '$233K' },
      })
    })

    it('detects trend up from symbols and words', () => {
      const parser = createParser({
        autoDetect: true,
        components: {
          'stat-card': { propsMap: { label: '$.label', value: '$.value', trend: '$.trend' } },
        },
      })

      const result = parser.parse(`**Revenue:** $2.8M ↑
**Users:** 50K increased from 40K
**Growth:** 15% (+3%)`)

      expect(result).toHaveLength(3)
      expect((result[0] as any).props.trend).toBe('up')
      expect((result[1] as any).props.trend).toBe('up')
      expect((result[2] as any).props.trend).toBe('up')
    })

    it('detects trend down from symbols and words', () => {
      const parser = createParser({
        autoDetect: true,
        components: {
          'stat-card': { propsMap: { label: '$.label', value: '$.value', trend: '$.trend' } },
        },
      })

      const result = parser.parse(`**Churn:** 5.2% ↓
**Errors:** 150 decreased from 300
**Cost:** $1.2M (-8%)`)

      expect(result).toHaveLength(3)
      expect((result[0] as any).props.trend).toBe('down')
      expect((result[1] as any).props.trend).toBe('down')
      expect((result[2] as any).props.trend).toBe('down')
    })

    it('detects various currency formats', () => {
      const parser = createParser({
        autoDetect: true,
        components: {
          'stat-card': { propsMap: { label: '$.label', value: '$.value' } },
        },
      })

      const result = parser.parse(`**USD:** $2.8M
**EUR:** €500K
**GBP:** £1.2M
**JPY:** ¥100B
**INR:** ₹5.2 Cr`)

      expect(result).toHaveLength(5)
      expect(result.every(b => b.type === 'component' && (b as any).name === 'stat-card')).toBe(true)
    })

    it('detects numbers with units (ms, x, h, d)', () => {
      const parser = createParser({
        autoDetect: true,
        components: {
          'stat-card': { propsMap: { label: '$.label', value: '$.value' } },
        },
      })

      const result = parser.parse(`**Latency:** 150ms
**Improvement:** 3.5x
**Uptime:** 24h`)

      expect(result).toHaveLength(3)
      expect(result.every(b => b.type === 'component')).toBe(true)
    })

    it('detects ratios as metric values', () => {
      const parser = createParser({
        autoDetect: true,
        components: {
          'stat-card': { propsMap: { label: '$.label', value: '$.value' } },
        },
      })

      const result = parser.parse(`**Win Rate:** 3:1`)

      expect(result).toHaveLength(1)
      expect(result[0]).toMatchObject({
        type: 'component',
        name: 'stat-card',
        props: { label: 'Win Rate', value: '3:1' },
      })
    })

    it('allows one blank line between stat lines', () => {
      const parser = createParser({
        autoDetect: true,
        components: {
          'stat-card': { propsMap: { label: '$.label', value: '$.value' } },
        },
      })

      const result = parser.parse(`**Revenue:** $2.8M

**Users:** 50K`)

      expect(result).toHaveLength(2)
      expect(result[0]).toMatchObject({ type: 'component', name: 'stat-card' })
      expect(result[1]).toMatchObject({ type: 'component', name: 'stat-card' })
    })

    it('can be disabled selectively', () => {
      const parser = createParser({
        autoDetect: { table: true, list: true, stat: false },
      })

      const result = parser.parse(`**Revenue:** $2.8M
**Users:** 50K`)

      expect(result).toHaveLength(1)
      expect(result[0].type).toBe('markdown')
    })

    it('coexists with tables and lists', () => {
      const parser = createParser({
        autoDetect: true,
        components: {
          'data-table': { propsMap: { columns: '$columns', rows: '$rows' } },
          'action-list': { propsMap: { items: '$items' } },
          'stat-card': { propsMap: { label: '$.label', value: '$.value' } },
        },
      })

      const result = parser.parse(`Overview:

**Revenue:** $2.8M
**Users:** 50K

Details:

| Product | Sales |
|---------|-------|
| Widget  | 150   |

Next steps:

- Scale marketing
- Fix onboarding`)

      expect(result).toHaveLength(7)
      expect(result[0]).toMatchObject({ type: 'markdown', content: 'Overview:' })
      expect(result[1]).toMatchObject({ type: 'component', name: 'stat-card' })
      expect(result[2]).toMatchObject({ type: 'component', name: 'stat-card' })
      expect(result[3]).toMatchObject({ type: 'markdown', content: 'Details:' })
      expect(result[4]).toMatchObject({ type: 'component', name: 'data-table' })
      expect(result[5]).toMatchObject({ type: 'markdown', content: 'Next steps:' })
      expect(result[6]).toMatchObject({ type: 'component', name: 'action-list' })
    })

    it('emits stat-card without propsMap config', () => {
      const parser = createParser({ autoDetect: true })

      const result = parser.parse(`**Revenue:** $2.8M`)

      expect(result).toHaveLength(1)
      expect(result[0]).toMatchObject({
        type: 'component',
        name: 'stat-card',
      })
      expect((result[0] as any).raw).toBe('**Revenue:** $2.8M')
    })

    it('works with streaming', () => {
      const config = {
        autoDetect: true as const,
        components: {
          'stat-card': { propsMap: { label: '$.label', value: '$.value', trend: '$.trend' } },
        },
      }

      const input = `KPIs:

**Revenue:** $2.8M ↑
**Churn:** 5.2% ↓

Summary done.
`

      const parser = createParser(config)
      const expected = parser.parse(input)

      const stream = parser.createStream()
      const all = [...stream.push(input), ...stream.end()]

      expect(all).toEqual(expected)
    })

    it('single stat line is detected (no minimum count)', () => {
      const parser = createParser({
        autoDetect: true,
        components: {
          'stat-card': { propsMap: { label: '$.label', value: '$.value' } },
        },
      })

      const result = parser.parse(`The key number:

**Revenue:** $2.8M

That's it.`)

      expect(result).toHaveLength(3)
      expect(result[0]).toMatchObject({ type: 'markdown' })
      expect(result[1]).toMatchObject({ type: 'component', name: 'stat-card' })
      expect(result[2]).toMatchObject({ type: 'markdown' })
    })

    it('does not false-positive on regular bold text', () => {
      const parser = createParser({ autoDetect: true })

      const result = parser.parse(`**This is a heading**

This is a paragraph with **bold** words in it.

**Another heading here**`)

      expect(result).toHaveLength(1)
      expect(result[0].type).toBe('markdown')
    })
  })

  describe('without propsMap config', () => {
    it('still emits component blocks with empty props and raw content', () => {
      const parser = createParser({ autoDetect: true })

      const result = parser.parse(`| A | B |
|---|---|
| 1 | 2 |`)

      expect(result).toHaveLength(1)
      expect(result[0]).toMatchObject({
        type: 'component',
        name: 'data-table',
      })
      expect((result[0] as any).raw).toContain('| A | B |')
    })
  })

  describe('streaming with auto-detect', () => {
    it('auto-detects tables in streamed content', () => {
      const parser = createParser({
        autoDetect: true,
        components: {
          'data-table': { propsMap: { columns: '$columns', rows: '$rows' } },
        },
      })

      const stream = parser.createStream()
      const all: any[] = []

      all.push(...stream.push('Here are results:\n'))
      all.push(...stream.push('\n'))
      all.push(...stream.push('| Name | Score |\n'))
      all.push(...stream.push('|------|-------|\n'))
      all.push(...stream.push('| Alice | 95 |\n'))
      all.push(...stream.push('\n'))
      all.push(...stream.push('|||stat-card {"value": "95"}\n'))
      // At this point, the markdown before the fence should be flushed
      // and auto-detect should find the table
      all.push(...stream.push('|||\n'))
      all.push(...stream.push('Done\n'))
      all.push(...stream.end())

      const components = all.filter(b => b.type === 'component')
      expect(components.length).toBeGreaterThanOrEqual(2)
      expect(components.some((c: any) => c.name === 'data-table')).toBe(true)
      expect(components.some((c: any) => c.name === 'stat-card')).toBe(true)
    })

    it('streaming produces same result as parse() with auto-detect', () => {
      const config = {
        autoDetect: true as const,
        components: {
          'data-table': { propsMap: { columns: '$columns', rows: '$rows' } },
          'action-list': { propsMap: { items: '$items' } },
        },
      }

      const input = `Report:

| Metric | Value |
|--------|-------|
| Revenue | $1M |
| Users | 500 |

Actions:

- Increase marketing
- Fix onboarding
`

      const parser = createParser(config)
      const expected = parser.parse(input)

      const stream = parser.createStream()
      const all = [...stream.push(input), ...stream.end()]

      expect(all).toEqual(expected)
    })
  })
})
