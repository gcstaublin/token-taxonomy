import type { PresetDefinition } from './build'
import { primerPreset } from './primer'

export * from './build'

/** Presets offered on the start screen, in order. */
export const PRESETS: readonly PresetDefinition[] = [primerPreset]
