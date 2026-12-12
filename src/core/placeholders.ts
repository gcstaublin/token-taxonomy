import type { TokenType } from './types'

const MAGENTA = { colorSpace: 'srgb', components: [1, 0, 1], hex: '#ff00ff' }
const ZERO_PX = { value: 0, unit: 'px' }
const ZERO_MS = { value: 0, unit: 'ms' }

/**
 * The generated value for each type's placeholder token. Every value is valid
 * under the spec, so a project full of placeholders still exports cleanly.
 * Colors are loud magenta so unfinished tokens stand out wherever they land.
 */
export const PLACEHOLDER_VALUES: Record<TokenType, unknown> = {
  color: MAGENTA,
  dimension: ZERO_PX,
  fontFamily: 'sans-serif',
  fontWeight: 400,
  duration: ZERO_MS,
  cubicBezier: [0, 0, 1, 1],
  number: 0,
  strokeStyle: 'solid',
  border: { color: MAGENTA, width: { value: 1, unit: 'px' }, style: 'solid' },
  transition: { duration: ZERO_MS, delay: ZERO_MS, timingFunction: [0, 0, 1, 1] },
  shadow: { color: MAGENTA, offsetX: ZERO_PX, offsetY: ZERO_PX, blur: ZERO_PX, spread: ZERO_PX },
  gradient: [
    { color: MAGENTA, position: 0 },
    { color: MAGENTA, position: 1 },
  ],
  typography: {
    fontFamily: 'sans-serif',
    fontSize: { value: 16, unit: 'px' },
    fontWeight: 400,
    letterSpacing: ZERO_PX,
    lineHeight: 1.5,
  },
}
