import type { Parser, ParserConfig, SkeletonBlock } from './types.js'
import { normalizeConfig, getComponentConfig } from './config/schema.js'
import { segment } from './parser/segmenter.js'
import { parseAnnotation } from './parser/component.js'
import { resolveProps } from './resolver/props.js'
import { createStreamParser } from './parser/stream.js'
import { autoDetectBlocks } from './parser/autodetect.js'

export type {
  Parser,
  ParserConfig,
  SkeletonBlock,
  MarkdownBlock,
  ComponentBlock,
  ComponentConfig,
  PropsMap,
  StreamParser,
  AutoDetectConfig,
} from './types.js'

export function createParser(config?: ParserConfig): Parser {
  const normalized = normalizeConfig(config)

  function parse(input: string): SkeletonBlock[] {
    const segments = segment(input)
    const blocks: SkeletonBlock[] = []

    for (const seg of segments) {
      if (seg.type === 'markdown') {
        if (normalized.autoDetect.enabled) {
          blocks.push(
            ...autoDetectBlocks(seg.content, normalized, {
              table: normalized.autoDetect.table,
              list: normalized.autoDetect.list,
              stat: normalized.autoDetect.stat,
            })
          )
        } else {
          blocks.push({ type: 'markdown', content: seg.content })
        }
        continue
      }

      const parsed = seg.annotation ? parseAnnotation(seg.annotation) : null
      if (!parsed) {
        if (seg.content.trim()) {
          if (normalized.autoDetect.enabled) {
            blocks.push(
              ...autoDetectBlocks(seg.content, normalized, {
                table: normalized.autoDetect.table,
                list: normalized.autoDetect.list,
                stat: normalized.autoDetect.stat,
              })
            )
          } else {
            blocks.push({ type: 'markdown', content: seg.content })
          }
        }
        continue
      }

      const compConfig = getComponentConfig(normalized, parsed.name)
      const props = resolveProps(
        compConfig?.propsMap,
        parsed.inlineProps,
        seg.content
      )

      blocks.push({
        type: 'component',
        name: parsed.name,
        props,
        raw: seg.content,
      })
    }

    return blocks
  }

  function createStream() {
    return createStreamParser(normalized)
  }

  return { parse, createStream }
}
