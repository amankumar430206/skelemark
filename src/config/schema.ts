import type { ParserConfig, ComponentConfig, AutoDetectConfig } from '../types.js'

export interface NormalizedAutoDetect {
  enabled: boolean
  table: boolean
  list: boolean
  stat: boolean
  code: boolean
  callout: boolean
  heading: boolean
}

export interface NormalizedConfig {
  components: Record<string, ComponentConfig>
  autoDetect: NormalizedAutoDetect
}

export function normalizeConfig(config?: ParserConfig): NormalizedConfig {
  let autoDetect: NormalizedAutoDetect

  if (config?.autoDetect === true) {
    autoDetect = { enabled: true, table: true, list: true, stat: true, code: true, callout: true, heading: true }
  } else if (config?.autoDetect && typeof config.autoDetect === 'object') {
    autoDetect = {
      enabled: true,
      table: config.autoDetect.table !== false,
      list: config.autoDetect.list !== false,
      stat: config.autoDetect.stat !== false,
      code: config.autoDetect.code !== false,
      callout: config.autoDetect.callout !== false,
      heading: config.autoDetect.heading !== false,
    }
  } else {
    autoDetect = { enabled: false, table: false, list: false, stat: false, code: false, callout: false, heading: false }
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
