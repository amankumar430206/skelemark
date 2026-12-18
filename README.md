# skelemark

Parse AI markdown responses into structured JSON that your design system can render.

LLMs speak markdown. Your UI speaks components. **skelemark** bridges the gap — it takes markdown with lightweight `|||component-name` annotations and returns a skeleton array your React, Vue, Svelte, or vanilla app can hydrate with its own design system.

## The Problem

You're building an AI-powered product. The LLM returns markdown. Now what?

- **Raw markdown looks generic** — it doesn't match your product's design system
- **Templating doesn't scale** — you can't predefine templates for every possible AI response
- **Structured output (JSON mode) wastes tokens** — forcing the LLM to output JSON for UI layout burns context window on boilerplate
- **Custom parsing is fragile** — regex-based extraction breaks on edge cases

You need a way to let the AI write natural markdown (cheap, flexible, native to LLMs) while still rendering rich UI components where it matters.

## The Solution

The AI writes markdown as usual, but adds minimal annotations where rich components should appear:

```markdown
Here are your cancelled orders:

|||data-table
| Order ID | Product | Price | Status |
|----------|---------|-------|--------|
| ORD-101  | Widget A | $49  | Cancelled |
| ORD-102  | Widget B | $89  | Cancelled |
|||

You lost $138 in revenue.

|||stat-card {"label": "Cancellation Rate", "value": "12%", "trend": "up"}
|||
```

skelemark parses this into a structured skeleton:

```ts
[
  { type: "markdown", content: "Here are your cancelled orders:" },
  {
    type: "component",
    name: "data-table",
    props: {
      columns: ["Order ID", "Product", "Price", "Status"],
      rows: [
        { "Order ID": "ORD-101", "Product": "Widget A", "Price": "$49", "Status": "Cancelled" },
        { "Order ID": "ORD-102", "Product": "Widget B", "Price": "$89", "Status": "Cancelled" }
      ]
    },
    raw: "| Order ID | Product | ..."
  },
  { type: "markdown", content: "You lost $138 in revenue." },
  {
    type: "component",
    name: "stat-card",
    props: { label: "Cancellation Rate", value: "12%", trend: "up" },
    raw: ""
  }
]
```

Your frontend maps `data-table` to your `<DataTable>`, `stat-card` to your `<StatCard>`, and markdown blocks to your markdown renderer. The AI stays in its lane (content), your design system stays in its lane (presentation).

## Install

```bash
npm install skelemark
```

## Quick Start

```ts
import { createParser } from 'skelemark'

const parser = createParser({
  components: {
    'data-table': {
      propsMap: {
        columns: '$columns',   // auto-extracted from table headers
        rows: '$rows'          // auto-extracted from table rows
      }
    },
    'stat-card': {
      propsMap: {
        label: '$.label',      // from inline JSON props
        value: '$.value',
        trend: '$.trend'
      }
    }
  }
})

const skeleton = parser.parse(markdownFromAI)
```

### Rendering in React

```tsx
import { createParser } from 'skelemark'
import ReactMarkdown from 'react-markdown'
import { DataTable, StatCard } from './components'

const components = { 'data-table': DataTable, 'stat-card': StatCard }

function AIResponse({ markdown }) {
  const skeleton = parser.parse(markdown)

  return skeleton.map((block, i) => {
    if (block.type === 'markdown') {
      return <ReactMarkdown key={i}>{block.content}</ReactMarkdown>
    }
    const Component = components[block.name]
    return Component
      ? <Component key={i} {...block.props} />
      : <ReactMarkdown key={i}>{block.raw}</ReactMarkdown>
  })
}
```

### Rendering in Vue

```vue
<template>
  <template v-for="(block, i) in skeleton" :key="i">
    <MarkdownRenderer v-if="block.type === 'markdown'" :content="block.content" />
    <component v-else :is="components[block.name]" v-bind="block.props" />
  </template>
</template>
```

### Rendering in Svelte

```svelte
{#each skeleton as block}
  {#if block.type === 'markdown'}
    <MarkdownRenderer content={block.content} />
  {:else}
    <svelte:component this={components[block.name]} {...block.props} />
  {/if}
{/each}
```

## Annotation Syntax

The annotation syntax is intentionally minimal — three pipes to open, three pipes to close:

```
|||component-name
content (markdown tables, lists, or empty)
|||
```

Inline JSON props on the opening line are optional:

```
|||chart {"type": "bar", "stacked": true}
|||
```

This is designed so LLMs produce it naturally with a one-line system prompt addition. No special tokens, no escaping, no nested syntax to hallucinate.

## Props Mapping

The `propsMap` config controls how content inside a component block gets mapped to props:

| Mapping | Extracts | Example |
|---------|----------|---------|
| `$columns` | Table header names | `["Name", "Price"]` |
| `$rows` | Table rows as objects | `[{ Name: "A", Price: "$10" }]` |
| `$items` | List items as strings | `["Item 1", "Item 2"]` |
| `$raw` | Raw content string | `"anything inside the block"` |
| `$.key` | Value from inline JSON | `$.label` → reads `{"label": "..."}` |

Inline JSON props that aren't explicitly mapped still pass through to the component.

## Zero-Config Mode

Don't want to register components upfront? skelemark works without any config:

```ts
const parser = createParser()
const skeleton = parser.parse(input)
// Components come through with inline JSON as props, raw content preserved
```

## Graceful Degradation

skelemark never throws on bad input:

- **Unclosed `|||` fences** → content degrades to a markdown block
- **Malformed inline JSON** → component still parsed, JSON ignored
- **Unknown component names** → still emitted as component blocks (your renderer decides)
- **No annotations at all** → single markdown block, like a passthrough

## Streaming

For token-by-token AI streaming:

```ts
const stream = parser.createStream()

for await (const chunk of aiStream) {
  const blocks = stream.push(chunk)
  // Render completed blocks incrementally
}

const remaining = stream.end()
```

## Auto-Detect Mode

Don't want to add `|||` annotations to your AI prompt? Enable auto-detect and skelemark will find tables and lists in plain markdown:

```ts
const parser = createParser({
  autoDetect: true,
  components: {
    'data-table': { propsMap: { columns: '$columns', rows: '$rows' } },
    'action-list': { propsMap: { items: '$items' } },
  }
})

// Works with zero annotations — plain AI markdown
const skeleton = parser.parse(`
Here are your Q4 results:

| Metric  | Value |
|---------|-------|
| Revenue | $2.8M |
| Churn   | 2.1%  |

Next steps:

- Increase marketing spend
- Fix onboarding flow
- Hire 2 engineers
`)

// skeleton[0] → markdown: "Here are your Q4 results:"
// skeleton[1] → component: data-table with columns/rows
// skeleton[2] → markdown: "Next steps:"
// skeleton[3] → component: action-list with items
```

Auto-detect also recognizes **stat patterns** — metric lines that LLMs naturally write:

```ts
const parser = createParser({
  autoDetect: true,
  components: {
    'stat-card': { propsMap: { label: '$.label', value: '$.value', trend: '$.trend' } },
  }
})

const skeleton = parser.parse(`
**Revenue:** $2.8M ↑
**Churn Rate:** 5.2% ↓
**Active Users:** 50,000
`)

// skeleton[0] → stat-card { label: "Revenue", value: "$2.8M", trend: "up" }
// skeleton[1] → stat-card { label: "Churn Rate", value: "5.2%", trend: "down" }
// skeleton[2] → stat-card { label: "Active Users", value: "50,000" }
```

Recognized stat patterns:
- `**Label:** $2.8M` — bold label with colon
- `**Label** — $5.2M` — bold label with dash
- `> **Label:** 12.8%` — blockquote stats
- `- **Label:** $2.8M` — list-style stats
- `Revenue: $2.8M` — plain label (requires metric value)
- `📊 Revenue: $2.8M` — emoji-prefixed labels

Recognized metric values: currencies (`$`, `€`, `£`, `¥`, `₹`, `₩`), percentages, suffixed numbers (`50K`, `1.2M`), numbers with units (`150ms`, `3.5x`), comma-separated numbers, and ratios (`3:1`).

Trend detection: `↑`, `↓`, `▲`, `▼`, `(+15%)`, `(-8%)`, and words like "increased", "decreased", "grew", "dropped".

Auto-detect also recognizes **code blocks**, **callouts**, and **headings**:

```ts
const parser = createParser({
  autoDetect: true,
  components: {
    'code-block': { propsMap: { code: '$.code', language: '$.language' } },
    'callout':    { propsMap: { type: '$.type', content: '$.content' } },
    'heading':    { propsMap: { level: '$.level', text: '$.text' } },
  }
})

const skeleton = parser.parse(`
## Getting Started

> **Tip:** Use auto-detect for zero-config parsing.

\`\`\`bash
npm install skelemark
\`\`\`
`)

// skeleton[0] → heading { level: 2, text: "Getting Started" }
// skeleton[1] → callout { type: "tip", content: "Use auto-detect for zero-config parsing." }
// skeleton[2] → code-block { code: "npm install skelemark", language: "bash" }
```

Recognized callout types: `note`, `tip`, `warning`, `caution`, `danger`, `important`, `info`, `success`, `error`, `bug`, `example`, `todo`, `faq`, `question`. Supports both `> **Note:**` and GitHub/Obsidian `> [!NOTE]` syntax.

Auto-detect is **opt-in** and works alongside manual `|||` fences — fenced components always take priority, and auto-detect only runs on the remaining markdown blocks.

Configure which structures to detect:

```ts
// Detect only tables, not lists
createParser({ autoDetect: { table: true, list: false } })

// Stats only, no tables or lists
createParser({ autoDetect: { table: false, list: false, stat: true } })

// Just code blocks and callouts
createParser({ autoDetect: { table: false, list: false, stat: false, code: true, callout: true, heading: false } })

// Detect everything (shorthand)
createParser({ autoDetect: true })
```

## Why Not...

**...JSON mode / structured output?**
JSON mode forces the LLM to generate UI layout as data. That's expensive (tokens spent on braces and keys), fragile (schema drift), and fights the model's strengths. Markdown is native to LLMs — let them write what they're good at.

**...MDX?**
MDX is powerful but heavy. It needs a compiler, has JSX semantics, and the syntax is complex enough that LLMs hallucinate invalid output. skelemark's `|||` syntax is trivially learnable from a one-line prompt.

**...custom regex parsing?**
You'll get it working for your three cases, then edge case #4 breaks it. skelemark handles tables, lists, nested content, malformed input, streaming, and graceful degradation out of the box.

## How It Works

```
AI markdown string
       │
       ▼
┌─────────────┐
│  Segmenter  │  Split by ||| fences into markdown/component segments
└──────┬──────┘
       │
       ▼
┌─────────────┐
│  Component  │  Parse annotation line: name + inline JSON
│   Parser    │
└──────┬──────┘
       │
       ▼
┌─────────────┐
│  Extractors │  Tables → { columns, rows }
│  (table,    │  Lists  → string[]
│   list)     │
└──────┬──────┘
       │
       ▼
┌─────────────┐
│    Props    │  Map extracted data to component props via propsMap
│  Resolver   │
└──────┬──────┘
       │
       ▼
  SkeletonBlock[]    ← Your app renders this
```

## LLM System Prompt

Add this to your system prompt and the AI will produce annotated markdown:

```
When showing structured data, wrap it in |||component-name fences:
- Tables: |||data-table with a markdown table inside
- Stats: |||stat-card {"label": "...", "value": "...", "trend": "up|down"}
- Lists: |||action-list with a markdown list inside
Close every fence with ||| on its own line.
Write normal markdown for everything else.
```

## API Reference

### `createParser(config?)`

Creates a parser instance.

```ts
const parser = createParser({
  components: {
    'component-name': {
      propsMap: { /* prop: mapping */ }
    }
  },
  autoDetect: true // or { table: true, list: false }
})
```

### `parser.parse(input: string): SkeletonBlock[]`

Parse a complete markdown string into skeleton blocks.

### `parser.createStream(): StreamParser`

Create a streaming parser for incremental input.

- `stream.push(chunk: string): SkeletonBlock[]` — feed a chunk, get completed blocks
- `stream.end(): SkeletonBlock[]` — flush remaining content

### `SkeletonBlock`

```ts
type SkeletonBlock = MarkdownBlock | ComponentBlock

interface MarkdownBlock {
  type: 'markdown'
  content: string        // raw markdown text
}

interface ComponentBlock {
  type: 'component'
  name: string           // the component name from |||name
  props: Record<string, unknown>  // resolved props
  raw: string            // raw content inside the fences
}
```

## License

MIT
