export interface ParsedAnnotation {
  name: string
  inlineProps: Record<string, unknown>
}

const ANNOTATION_RE = /^\|\|\|(\S+)\s*(.*)$/

export function parseAnnotation(line: string): ParsedAnnotation | null {
  const match = line.match(ANNOTATION_RE)
  if (!match) return null

  const name = match[1]
  const rest = match[2].trim()

  let inlineProps: Record<string, unknown> = {}
  if (rest) {
    try {
      inlineProps = JSON.parse(rest)
    } catch {
      // Malformed JSON — ignore inline props
    }
  }

  return { name, inlineProps }
}
