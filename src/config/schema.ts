import type { ParserConfig, ComponentConfig } from '../types.js'

export interface NormalizedConfig {
  components: Record<string, ComponentConfig>
}

export function normalizeConfig(config?: ParserConfig): NormalizedConfig {
  return {
    components: config?.components ?? {},
  }
}

export function getComponentConfig(
  config: NormalizedConfig,
  name: string
): ComponentConfig | undefined {
  return config.components[name]
}
