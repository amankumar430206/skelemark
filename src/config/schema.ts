import type { ParserConfig, ComponentConfig, AutoDetectConfig } from '../types.js'

export interface NormalizedAutoDetect {
  enabled: boolean
  table: boolean
  list: boolean
  stat: boolean
}

export interface NormalizedConfig {
  components: Record<string, ComponentConfig>
  autoDetect: NormalizedAutoDetect
}

export function normalizeConfig(config?: ParserConfig): NormalizedConfig {
  let autoDetect: NormalizedAutoDetect

  if (config?.autoDetect === true) {
    autoDetect = { enabled: true, table: true, list: true, stat: true }
  } else if (config?.autoDetect && typeof config.autoDetect === 'object') {
    autoDetect = {
      enabled: true,
      table: config.autoDetect.table !== false,
      list: config.autoDetect.list !== false,
      stat: config.autoDetect.stat !== false,
    }
  } else {
    autoDetect = { enabled: false, table: false, list: false, stat: false }
  }

  return {
    components: config?.components ?? {},
    autoDetect,
  }
}

export function getComponentConfig(
  config: NormalizedConfig,
  name: string
): ComponentConfig | undefined {
  return config.components[name]
}
