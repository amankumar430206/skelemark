export interface MarkdownBlock {
  type: 'markdown'
  content: string
}

export interface ComponentBlock {
  type: 'component'
  name: string
  props: Record<string, unknown>
  raw: string
}

export type SkeletonBlock = MarkdownBlock | ComponentBlock

export interface PropsMap {
  [key: string]: string
}

export interface ComponentConfig {
  propsMap?: PropsMap
}

export interface ParserConfig {
  components?: Record<string, ComponentConfig>
}

export interface StreamParser {
  push(chunk: string): SkeletonBlock[]
  end(): SkeletonBlock[]
}

export interface Parser {
  parse(input: string): SkeletonBlock[]
  createStream(): StreamParser
}
