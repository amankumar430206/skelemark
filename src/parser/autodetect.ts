import type { SkeletonBlock, AutoDetectConfig } from '../types.js'
import type { NormalizedConfig } from '../config/schema.js'
import { getComponentConfig } from '../config/schema.js'
import { resolveProps } from '../resolver/props.js'

// --- Code block detection ---
const CODE_FENCE_OPEN = /^(`{3,}|~{3,})(\S*)(.*)$/
const HEADING_LINE = /^(#{1,6})\s+(.+)$/

// --- Callout detection ---
const CALLOUT_KEYWORDS = /^>\s*\*?\*?\s*(?:\[!)?(?:note|tip|warning|caution|danger|important|info|success|error|bug|example|quote|abstract|todo|faq|question|failure|check)(?:\])?\s*[:!]?\*?\*?\s*/i
const BLOCKQUOTE_LINE = /^>\s?(.*)$/

// --- Table detection ---
const TABLE_ROW = /^\|.+\|/
const SEPARATOR_ROW = /^\|[\s\-:|]+\|$/

// --- List detection ---
const LIST_ITEM = /^[\s]*[-*+]\s+.+$/
const ORDERED_ITEM = /^[\s]*\d+[.)]\s+.+$/

// --- Stat value patterns ---
// Currency: $2.8M, $1,234.56, €500K, £1.2M, ₹5.2 Cr, ¥100B
const CURRENCY = /[$€£¥₹₩]\s*[\d,]+\.?\d*\s*(?:[KMBTCrkmbt]r?)?/
// Percentage: 12.8%, 99.9%, -5.2%
const PERCENTAGE = /[+-]?\d[\d,.]*\s*%/
// Large numbers with suffix: 50K, 1.2M, 3.5B, 100T
const SUFFIXED_NUM = /\d[\d,.]*\s*[KMBTkmbt]\b/
// Numbers with units: 150ms, 3.5x, 99.9th, 24h, 7d, 30min
const NUM_WITH_UNIT = /\d[\d,.]*\s*(?:ms|s|x|th|nd|rd|st|hr?|d|min|wk|mo|yr)\b/
// Plain large numbers with commas: 1,000  50,000  1,234,567
const COMMA_NUM = /\d{1,3}(?:,\d{3})+/
// Ratios: 3:1, 10:1
const RATIO = /\d+\s*:\s*\d+/

// Combined value pattern
const METRIC_VALUE = new RegExp(
  `(?:${CURRENCY.source}|${PERCENTAGE.source}|${SUFFIXED_NUM.source}|${NUM_WITH_UNIT.source}|${COMMA_NUM.source}|${RATIO.source})`
)

// --- Trend detection ---
const TREND_UP_WORDS = /\b(?:up|increase[ds]?|grew|growth|rise[ns]?|rose|gain(?:ed)?|improv(?:ed|ing)|higher|above)\b/i
const TREND_DOWN_WORDS = /\b(?:down|decrease[ds]?|drop(?:ped)?|decline[ds]?|fell|fall(?:en|ing)?|lower|below|reduc(?:ed|tion))\b/i
const TREND_UP_SYMBOLS = /[↑▲△⬆]/
const TREND_DOWN_SYMBOLS = /[↓▼▽⬇]/
const TREND_POSITIVE_DELTA = /\(\s*\+[\d,.]+\s*%?\s*\)/
const TREND_NEGATIVE_DELTA = /\(\s*-[\d,.]+\s*%?\s*\)/

// --- Stat line patterns ---
// Note: in markdown, **Label:** has the colon INSIDE bold markers.
// All bold patterns handle both: **Label:** val and **Label**: val

// Pattern 1: **Label:** value  or  **Label**: value
//   e.g., **Revenue:** $2.8M  |  **Churn Rate:** 12.8%
const BOLD_LABEL_COLON = /^\*\*(.+?[:：])\*\*\s*(.+)$|^\*\*(.+?)\*\*\s*[:：]\s*(.+)$/

// Pattern 2: **Label** — value  or  **Label** - value  or **Label** | value
//   e.g., **Total Revenue** — $5.2M
const BOLD_LABEL_DASH = /^\*\*(.+?)\*\*\s*[—–\-|]\s*(.+)$/

// Pattern 3: > **Label:** value  (blockquote stat)
//   e.g., > **Key Metric:** 12.8% Dispatch Failure Rate
const BLOCKQUOTE_STAT = /^>\s*\*\*(.+?[:：])\*\*\s*(.+)$|^>\s*\*\*(.+?)\*\*\s*[:：]\s*(.+)$/

// Pattern 4: Label: value (no bold, but value must be a metric)
//   e.g., Revenue: $2.8M  |  Total users: 50,000
const PLAIN_LABEL_COLON = /^([A-Z][A-Za-z\s&/]+?)\s*[:：]\s*(.+)$/

// Pattern 5: Emoji + Label: value
//   e.g., 📊 Revenue: $2.8M  |  🔥 Growth Rate: 15%
const EMOJI_LABEL = /^(?![*#0-9])[\p{Emoji_Presentation}\p{Extended_Pictographic}\u200d\ufe0f]+\s+\*?\*?(.+?)\*?\*?\s*[:：]\s*(.+)$/u

// Pattern 6: - **Label:** value (list-style stat)
//   e.g., - **Revenue:** $2.8M
const LIST_STAT = /^[-*+]\s+\*\*(.+?[:：])\*\*\s*(.+)$|^[-*+]\s+\*\*(.+?)\*\*\s*[:：]\s*(.+)$/

export interface StatMatch {
  label: string
  value: string
  trend?: 'up' | 'down'
  raw: string
}

function extractMetricValue(text: string): string | null {
  const match = text.match(METRIC_VALUE)
  return match ? match[0].trim() : null
}

function detectTrend(text: string): 'up' | 'down' | undefined {
  if (TREND_UP_SYMBOLS.test(text) || TREND_POSITIVE_DELTA.test(text)) return 'up'
  if (TREND_DOWN_SYMBOLS.test(text) || TREND_NEGATIVE_DELTA.test(text)) return 'down'
  if (TREND_UP_WORDS.test(text)) return 'up'
  if (TREND_DOWN_WORDS.test(text)) return 'down'
  return undefined
}

function tryMatchStat(line: string): StatMatch | null {
  const trimmed = line.trim()
  if (!trimmed) return null

  // Try each pattern in priority order
  // requiresMetric: value part must contain a recognizable metric
  // requiresColon: the label must have had a colon (strips trailing colon from label)
  const patterns: [RegExp, boolean][] = [
    [BLOCKQUOTE_STAT, false],
    [LIST_STAT, false],
    [BOLD_LABEL_COLON, false],
    [BOLD_LABEL_DASH, false],
    [EMOJI_LABEL, false],
    [PLAIN_LABEL_COLON, true],  // requires metric value validation
  ]

  for (const [pattern, requiresMetric] of patterns) {
    const match = trimmed.match(pattern)
    if (!match) continue

    // Patterns with alternation have groups 1,2 or 3,4
    const hasAlt = pattern === BOLD_LABEL_COLON || pattern === BLOCKQUOTE_STAT || pattern === LIST_STAT
    let rawLabel: string
    let rawValue: string
    if (hasAlt) {
      rawLabel = (match[1] || match[3] || '').trim()
      rawValue = (match[2] || match[4] || '').trim()
    } else {
      rawLabel = match[1].trim()
      rawValue = match[2].trim()
    }

    let label = rawLabel.replace(/\*\*/g, '').replace(/[:：]+$/, '').trim()
    const valuePart = rawValue.replace(/\*\*/g, '')

    // Skip blockquote lines where the label is a callout keyword
    if (pattern === BLOCKQUOTE_STAT && /^(?:note|tip|warning|caution|danger|important|info|success|error|bug|example|quote|abstract|todo|faq|question|failure|check)$/i.test(label)) continue

    if (requiresMetric && !extractMetricValue(valuePart)) continue

    // Skip if label looks like a regular sentence (too long)
    if (label.split(/\s+/).length > 6) continue

    const metricVal = extractMetricValue(valuePart)
    const value = metricVal || valuePart
    const trend = detectTrend(valuePart) || detectTrend(trimmed)

    return { label, value, trend, raw: trimmed }
  }

  return null
}

function isTableLine(line: string): boolean {
  return TABLE_ROW.test(line.trim())
}

function isSeparator(line: string): boolean {
  return SEPARATOR_ROW.test(line.trim())
}

function isListLine(line: string): boolean {
  return LIST_ITEM.test(line) || ORDERED_ITEM.test(line)
}

interface DetectedRegion {
  type: 'table' | 'list' | 'stat' | 'code' | 'callout' | 'heading'
  startLine: number
  endLine: number
  stats?: StatMatch[]
  language?: string
  calloutType?: string
  headingLevel?: number
  headingText?: string
}

function detectRegions(lines: string[], autoDetect: AutoDetectConfig): DetectedRegion[] {
  const regions: DetectedRegion[] = []
  let i = 0

  while (i < lines.length) {
    const trimmed = lines[i].trim()

    // Skip empty lines
    if (!trimmed) { i++; continue }

    // Detect code blocks first — they can contain anything inside
    if (autoDetect.code) {
      const codeMatch = trimmed.match(CODE_FENCE_OPEN)
      if (codeMatch) {
        const fence = codeMatch[1]
        const lang = codeMatch[2] || ''
        const start = i
        i++
        while (i < lines.length) {
          if (lines[i].trim().startsWith(fence) && lines[i].trim().length <= fence.length + 1) {
            i++
            break
          }
          i++
        }
        regions.push({ type: 'code', startLine: start, endLine: i, language: lang })
        continue
      }
    }

    // Detect callouts: blockquote lines starting with a keyword
    if (autoDetect.callout && CALLOUT_KEYWORDS.test(trimmed)) {
      const start = i
      const firstLine = trimmed
      // Extract callout type from the first line
      const typeMatch = firstLine.match(/(?:\[!)?(?:note|tip|warning|caution|danger|important|info|success|error|bug|example|quote|abstract|todo|faq|question|failure|check)/i)
      const calloutType = typeMatch ? typeMatch[0].replace('[!', '').toLowerCase() : 'note'
      i++
      // Gather continuation lines (blockquote lines or empty blockquote)
      while (i < lines.length && BLOCKQUOTE_LINE.test(lines[i])) {
        i++
      }
      regions.push({ type: 'callout', startLine: start, endLine: i, calloutType })
      continue
    }

    // Detect headings: # through ######
    if (autoDetect.heading) {
      const headingMatch = trimmed.match(HEADING_LINE)
      if (headingMatch) {
        const level = headingMatch[1].length
        const text = headingMatch[2].trim()
        regions.push({ type: 'heading', startLine: i, endLine: i + 1, headingLevel: level, headingText: text })
        i++
        continue
      }
    }

    // Detect tables: header row + separator + data rows
    if (autoDetect.table && isTableLine(lines[i])) {
      const start = i
      i++
      if (i < lines.length && isSeparator(lines[i])) {
        i++
        while (i < lines.length && isTableLine(lines[i])) {
          i++
        }
        if (i - start >= 3) {
          regions.push({ type: 'table', startLine: start, endLine: i })
          continue
        }
      }
      // Not a proper table, fall through to other detectors
      i = start
    }

    // Detect stats BEFORE lists — list-style stats (- **Label:** $val)
    // and blockquote stats should be caught as stats, not plain lists
    if (autoDetect.stat) {
      const stat = tryMatchStat(lines[i])
      if (stat) {
        const start = i
        const stats: StatMatch[] = [stat]
        i++
        // Gather consecutive stat lines (allow one empty line between)
        while (i < lines.length) {
          if (lines[i].trim() === '') {
            // Allow one blank line between stats
            if (i + 1 < lines.length) {
              const next = tryMatchStat(lines[i + 1])
              if (next) { i++; stats.push(next); i++; continue }
            }
            break
          }
          const nextStat = tryMatchStat(lines[i])
          if (nextStat) { stats.push(nextStat); i++; continue }
          break
        }
        regions.push({ type: 'stat', startLine: start, endLine: i, stats })
        continue
      }
    }

    // Detect lists: consecutive list items (min 2)
    if (autoDetect.list && isListLine(lines[i])) {
      const start = i
      while (i < lines.length && isListLine(lines[i])) {
        i++
      }
      if (i - start >= 2) {
        regions.push({ type: 'list', startLine: start, endLine: i })
        continue
      }
      i = start
    }

    i++
  }

  return regions
}

export function autoDetectBlocks(
  content: string,
  config: NormalizedConfig,
  autoDetect: AutoDetectConfig
): SkeletonBlock[] {
  const lines = content.split('\n')
  const regions = detectRegions(lines, autoDetect)

  if (regions.length === 0) {
    return [{ type: 'markdown', content }]
  }

  const blocks: SkeletonBlock[] = []
  let cursor = 0

  for (const region of regions) {
    // Flush markdown before this region
    if (cursor < region.startLine) {
      const mdContent = lines.slice(cursor, region.startLine).join('\n').trim()
      if (mdContent) {
        blocks.push({ type: 'markdown', content: mdContent })
      }
    }

    const regionContent = lines.slice(region.startLine, region.endLine).join('\n')

    if (region.type === 'stat' && region.stats) {
      for (const stat of region.stats) {
        const inlineProps: Record<string, unknown> = {
          label: stat.label,
          value: stat.value,
        }
        if (stat.trend) inlineProps.trend = stat.trend

        const compConfig = getComponentConfig(config, 'stat-card')
        const props = resolveProps(
          compConfig?.propsMap,
          inlineProps,
          stat.raw
        )

        blocks.push({
          type: 'component',
          name: 'stat-card',
          props,
          raw: stat.raw,
        })
      }
    } else if (region.type === 'code') {
      // Extract content between fences (strip opening and closing fence lines)
      const codeLines = lines.slice(region.startLine + 1, region.endLine - 1)
      const code = codeLines.join('\n')
      const inlineProps: Record<string, unknown> = { code }
      if (region.language) inlineProps.language = region.language

      const compConfig = getComponentConfig(config, 'code-block')
      const props = resolveProps(compConfig?.propsMap, inlineProps, regionContent)
      blocks.push({ type: 'component', name: 'code-block', props, raw: regionContent })

    } else if (region.type === 'callout') {
      // Strip leading > from each line to get clean content
      const bodyLines = lines.slice(region.startLine, region.endLine)
        .map(l => l.replace(/^>\s?/, ''))
      // Remove the keyword line prefix (e.g., **Note:** or [!note])
      let body = bodyLines.join('\n')
      body = body.replace(/^\*?\*?\s*(?:\[!)?(?:note|tip|warning|caution|danger|important|info|success|error|bug|example|quote|abstract|todo|faq|question|failure|check)(?:\])?\s*[:!]?\*?\*?\s*/i, '').trim()

      const inlineProps: Record<string, unknown> = {
        type: region.calloutType || 'note',
        content: body,
      }

      const compConfig = getComponentConfig(config, 'callout')
      const props = resolveProps(compConfig?.propsMap, inlineProps, regionContent)
      blocks.push({ type: 'component', name: 'callout', props, raw: regionContent })

    } else if (region.type === 'heading') {
      const inlineProps: Record<string, unknown> = {
        level: region.headingLevel,
        text: region.headingText,
      }

      const compConfig = getComponentConfig(config, 'heading')
      const props = resolveProps(compConfig?.propsMap, inlineProps, regionContent)
      blocks.push({ type: 'component', name: 'heading', props, raw: regionContent })

    } else {
      const componentName = region.type === 'table' ? 'data-table' : 'action-list'

      const compConfig = getComponentConfig(config, componentName)
      const props = resolveProps(
        compConfig?.propsMap,
        {},
        regionContent
      )

      blocks.push({
        type: 'component',
        name: componentName,
        props,
        raw: regionContent,
      })
    }

    cursor = region.endLine
  }

  // Flush remaining markdown
  if (cursor < lines.length) {
    const mdContent = lines.slice(cursor).join('\n').trim()
    if (mdContent) {
      blocks.push({ type: 'markdown', content: mdContent })
    }
  }

  return blocks
}
