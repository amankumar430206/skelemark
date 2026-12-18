import type { SkeletonBlock } from '../types.js'
import type { NormalizedConfig } from '../config/schema.js'
import { parseAnnotation } from './component.js'
import { resolveProps } from '../resolver/props.js'
import { getComponentConfig } from '../config/schema.js'
import { autoDetectBlocks } from './autodetect.js'

const FENCE_OPEN = /^\|\|\|(\S+)(.*)$/
const FENCE_CLOSE = /^\|\|\|\s*$/

type State = 'markdown' | 'component'

export function createStreamParser(config: NormalizedConfig) {
  let state: State = 'markdown'
  let carry = ''
  let markdownLines: string[] = []
  let componentLines: string[] = []
  let annotationLine = ''
  let emittedBlocks: SkeletonBlock[] = []

  function flushMarkdown() {
    const content = markdownLines.join('\n').trim()
    if (content) {
      if (config.autoDetect.enabled) {
        emittedBlocks.push(
          ...autoDetectBlocks(content, config, {
            table: config.autoDetect.table,
            list: config.autoDetect.list,
            stat: config.autoDetect.stat,
          })
        )
      } else {
        emittedBlocks.push({ type: 'markdown', content })
      }
    }
    markdownLines = []
  }

  function flushComponent() {
    const parsed = parseAnnotation(annotationLine)
    if (!parsed) {
      const content = [annotationLine, ...componentLines].join('\n').trim()
      if (content) {
        emittedBlocks.push({ type: 'markdown', content })
      }
    } else {
      const raw = componentLines.join('\n')
      const compConfig = getComponentConfig(config, parsed.name)
      const props = resolveProps(
        compConfig?.propsMap,
        parsed.inlineProps,
        raw
      )
      emittedBlocks.push({
        type: 'component',
        name: parsed.name,
        props,
        raw,
      })
    }
    componentLines = []
    annotationLine = ''
  }

  function processLine(line: string) {
    if (state === 'markdown') {
      const match = line.match(FENCE_OPEN)
      if (match) {
        flushMarkdown()
        annotationLine = line
        state = 'component'
      } else {
        markdownLines.push(line)
      }
    } else {
      if (FENCE_CLOSE.test(line)) {
        flushComponent()
        state = 'markdown'
      } else {
        componentLines.push(line)
      }
    }
  }

  function feedChunk(chunk: string): SkeletonBlock[] {
    emittedBlocks = []
    const text = carry + chunk
    carry = ''

    // Split into lines, keeping the last partial line in carry
    const parts = text.split('\n')

    // Last element is either empty (text ended with \n) or a partial line
    const lastPart = parts.pop()!
    if (lastPart !== '') {
      carry = lastPart
    }

    for (const line of parts) {
      processLine(line)
    }

    return emittedBlocks
  }

  function finish(): SkeletonBlock[] {
    emittedBlocks = []

    // Process any remaining partial line in carry
    if (carry) {
      processLine(carry)
      carry = ''
    }

    // Flush whatever state we're in
    if (state === 'component') {
      // Unclosed fence — degrade annotation + content to markdown
      markdownLines.push(annotationLine)
      markdownLines.push(...componentLines)
      componentLines = []
      annotationLine = ''
      state = 'markdown'
    }

    flushMarkdown()
    return emittedBlocks
  }

  return {
    push(chunk: string): SkeletonBlock[] {
      return feedChunk(chunk)
    },
    end(): SkeletonBlock[] {
      return finish()
    },
  }
}
