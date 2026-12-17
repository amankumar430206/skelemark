import type { PropsMap } from '../types.js'
import type { TableData } from '../parser/table.js'
import { parseTable } from '../parser/table.js'
import { parseList } from '../parser/list.js'

export function resolveProps(
  propsMap: PropsMap | undefined,
  inlineProps: Record<string, unknown>,
  rawContent: string
): Record<string, unknown> {
  if (!propsMap) return { ...inlineProps }

  const result: Record<string, unknown> = {}
  let tableData: TableData | null = null
  let listData: string[] | null = null
  let tableParsed = false
  let listParsed = false

  for (const [key, mapping] of Object.entries(propsMap)) {
    if (mapping === '$columns' || mapping === '$rows') {
      if (!tableParsed) {
        tableData = parseTable(rawContent)
        tableParsed = true
      }
      if (tableData) {
        result[key] = mapping === '$columns' ? tableData.columns : tableData.rows
      }
    } else if (mapping === '$items') {
      if (!listParsed) {
        listData = parseList(rawContent)
        listParsed = true
      }
      if (listData) {
        result[key] = listData
      }
    } else if (mapping === '$raw') {
      result[key] = rawContent
    } else if (mapping.startsWith('$.')) {
      const propName = mapping.slice(2)
      if (propName in inlineProps) {
        result[key] = inlineProps[propName]
      }
    }
  }

  // Inline props that weren't explicitly mapped still come through
  for (const [key, value] of Object.entries(inlineProps)) {
    if (!(key in result)) {
      result[key] = value
    }
  }

  return result
}
