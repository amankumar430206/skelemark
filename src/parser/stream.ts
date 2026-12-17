import type { SkeletonBlock } from '../types.js'
import type { NormalizedConfig } from '../config/schema.js'
import { segment } from './segmenter.js'
import { parseAnnotation } from './component.js'
import { resolveProps } from '../resolver/props.js'
import { getComponentConfig } from '../config/schema.js'

export function createStreamParser(config: NormalizedConfig) {
  let buffer = ''

  function processBuffer(final: boolean): SkeletonBlock[] {
    const input = buffer
    const segments = segment(input)
    const blocks: SkeletonBlock[] = []

    // If not final and the last segment is a component, it might be incomplete
    if (!final && segments.length > 0) {
      const last = segments[segments.length - 1]
      if (last.type === 'component') {
        // Check if the original input ends with a close fence
        const trimmed = input.trimEnd()
        if (!trimmed.endsWith('|||') || trimmed.endsWith('|||' + (last.annotation?.replace('|||', '') ?? ''))) {
          // Possibly incomplete — keep buffer, return nothing new
          return []
        }
      }
    }

    for (const seg of segments) {
      if (seg.type === 'markdown') {
        blocks.push({ type: 'markdown', content: seg.content })
      } else {
        const parsed = seg.annotation ? parseAnnotation(seg.annotation) : null
        if (!parsed) {
          blocks.push({ type: 'markdown', content: seg.content })
          continue
        }

        const compConfig = getComponentConfig(config, parsed.name)
        if (!compConfig) {
          const props = { ...parsed.inlineProps }
          blocks.push({
            type: 'component',
            name: parsed.name,
            props,
            raw: seg.content,
          })
        } else {
          blocks.push({
            type: 'component',
            name: parsed.name,
            props: resolveProps(compConfig.propsMap, parsed.inlineProps, seg.content),
            raw: seg.content,
          })
        }
      }
    }

    if (blocks.length > 0) {
      buffer = ''
    }

    return blocks
  }

  return {
    push(chunk: string): SkeletonBlock[] {
      buffer += chunk
      return processBuffer(false)
    },
    end(): SkeletonBlock[] {
      return processBuffer(true)
    },
  }
}
