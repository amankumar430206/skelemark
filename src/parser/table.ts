export interface TableData {
  columns: string[]
  rows: Record<string, string>[]
}

function parseCells(line: string): string[] {
  const trimmed = line.trim()
  const stripped = trimmed.startsWith('|') ? trimmed.slice(1) : trimmed
  const end = stripped.endsWith('|') ? stripped.slice(0, -1) : stripped
  return end.split('|').map((cell) => cell.trim())
}

function isSeparatorRow(line: string): boolean {
  return /^\|?[\s\-:|]+\|?$/.test(line.trim())
}

export function parseTable(content: string): TableData | null {
  const lines = content
    .split('\n')
    .map((l) => l.trim())
    .filter((l) => l.length > 0)

  if (lines.length < 2) return null

  const headerLine = lines[0]
  if (!headerLine.includes('|')) return null

  const columns = parseCells(headerLine)
  if (columns.length === 0) return null

  let dataStart = 1
  if (lines.length > 1 && isSeparatorRow(lines[1])) {
    dataStart = 2
  }

  const rows: Record<string, string>[] = []
  for (let i = dataStart; i < lines.length; i++) {
    if (!lines[i].includes('|')) continue
    const cells = parseCells(lines[i])
    const row: Record<string, string> = {}
    for (let j = 0; j < columns.length; j++) {
      row[columns[j]] = cells[j] ?? ''
    }
    rows.push(row)
  }

  return { columns, rows }
}
