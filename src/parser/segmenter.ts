export interface RawSegment {
  type: 'markdown' | 'component'
  content: string
  annotation?: string
}

const FENCE_OPEN = /^\|\|\|(\S+)(.*)$/
const FENCE_CLOSE = /^\|\|\|\s*$/

export function segment(input: string): RawSegment[] {
  const lines = input.split('\n')
  const segments: RawSegment[] = []
  let markdownLines: string[] = []
  let componentLines: string[] = []
  let annotation = ''
  let inComponent = false

  function flushMarkdown() {
    if (markdownLines.length === 0) return
    const content = markdownLines.join('\n').trim()
    if (content) {
      segments.push({ type: 'markdown', content })
    }
    markdownLines = []
  }

  function flushComponent() {
    segments.push({
      type: 'component',
      content: componentLines.join('\n'),
      annotation,
    })
    componentLines = []
    annotation = ''
  }

  for (const line of lines) {
    if (inComponent) {
      if (FENCE_CLOSE.test(line)) {
        flushComponent()
        inComponent = false
      } else {
        componentLines.push(line)
      }
    } else {
      const match = line.match(FENCE_OPEN)
      if (match) {
        flushMarkdown()
        annotation = line
        inComponent = true
      } else {
        markdownLines.push(line)
      }
    }
  }

  if (inComponent) {
    // Unclosed fence — degrade to markdown
    markdownLines.push(annotation)
    markdownLines.push(...componentLines)
  }
  flushMarkdown()

  return segments
}
