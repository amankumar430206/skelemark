const LIST_ITEM_RE = /^[\s]*[-*+]\s+(.+)$/
const ORDERED_ITEM_RE = /^[\s]*\d+[.)]\s+(.+)$/

export function parseList(content: string): string[] | null {
  const lines = content.split('\n').filter((l) => l.trim().length > 0)
  if (lines.length === 0) return null

  const items: string[] = []
  for (const line of lines) {
    const unordered = line.match(LIST_ITEM_RE)
    if (unordered) {
      items.push(unordered[1].trim())
      continue
    }
    const ordered = line.match(ORDERED_ITEM_RE)
    if (ordered) {
      items.push(ordered[1].trim())
      continue
    }
  }

  return items.length > 0 ? items : null
}
