import type { SkeletonBlock, AutoDetectConfig } from '../types.js'
import type { NormalizedConfig } from '../config/schema.js'
import { getComponentConfig } from '../config/schema.js'
import { resolveProps } from '../resolver/props.js'

const TABLE_ROW = /^\|.+\|/
const SEPARATOR_ROW = /^\|[\s\-:|]+\|$/
const LIST_ITEM = /^[\s]*[-*+]\s+.+$/
const ORDERED_ITEM = /^[\s]*\d+[.)]\s+.+$/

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
  type: 'table' | 'list'
  startLine: number
  endLine: number
}

function detectRegions(lines: string[]): DetectedRegion[] {
  const regions: DetectedRegion[] = []
  let i = 0

  while (i < lines.length) {
    // Detect tables: header row + separator + data rows
    if (isTableLine(lines[i])) {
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
      } else {
        // Not a proper table (no separator), skip
        continue
      }
    }

    // Detect lists: consecutive list items (min 2)
    if (isListLine(lines[i])) {
      const start = i
      while (i < lines.length && isListLine(lines[i])) {
        i++
      }
      if (i - start >= 2) {
        regions.push({ type: 'list', startLine: start, endLine: i })
        continue
      }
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
  const regions = detectRegions(lines)

  if (regions.length === 0) {
    return [{ type: 'markdown', content }]
  }

  const blocks: SkeletonBlock[] = []
  let cursor = 0

  for (const region of regions) {
    // Skip disabled detections
    if (region.type === 'table' && !autoDetect.table) continue
    if (region.type === 'list' && !autoDetect.list) continue

    // Flush markdown before this region
    if (cursor < region.startLine) {
      const mdContent = lines.slice(cursor, region.startLine).join('\n').trim()
      if (mdContent) {
        blocks.push({ type: 'markdown', content: mdContent })
      }
    }

    const regionContent = lines.slice(region.startLine, region.endLine).join('\n')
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
