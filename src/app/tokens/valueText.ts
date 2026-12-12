// Converting the single Value cell between text and a TokenValue.
// Prototype-grade: the real screen will want per-type editors for composites.

import { colorText, convertLegacyValue, decodeReferences, encodeReferences, looksLikeColor, type TokenValue } from '../../core'

const UNIT = /^(-?\d*\.?\d+)\s*(px|rem|ms|s)$/
const HEX = /^#([0-9a-f]{6})$/i

/** Text a person typed → a value. Aliases are written as {token-name}. */
export function parseValueText(text: string, idForName: (name: string) => string | undefined): TokenValue {
  const t = text.trim()
  if (!t) return { kind: 'placeholder' }
  const alias = /^\{(.+)\}$/.exec(t)?.[1]
  if (alias !== undefined) {
    const id = idForName(alias)
    // An unknown alias stays as text so validation shows it as a problem.
    return id ? { kind: 'alias', tokenId: id } : { kind: 'literal', value: t }
  }
  const hex = HEX.exec(t)?.[1]
  if (hex) {
    const n = parseInt(hex, 16)
    const c = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((v) => Math.round((v / 255) * 1000) / 1000)
    return { kind: 'literal', value: { colorSpace: 'srgb', components: c, hex: t.toLowerCase() } }
  }
  // Other CSS colors: #rgb, #rrggbbaa, rgb(), hsl(), oklch() and the like.
  if (looksLikeColor(t)) {
    const c = convertLegacyValue('color', t)
    if (c.changes.length) return { kind: 'literal', value: c.value }
  }
  const unit = UNIT.exec(t)
  if (unit) return { kind: 'literal', value: { value: Number(unit[1]), unit: unit[2] } }
  try {
    // References inside composites are typed as {token-name} and stored by ID.
    return { kind: 'literal', value: encodeReferences(JSON.parse(t), idForName) }
  } catch {
    return { kind: 'literal', value: t }
  }
}

/** A value → short text for the cell. */
export function formatValue(value: TokenValue | undefined, nameForId: (id: string) => string | undefined): string {
  if (!value || value.kind === 'placeholder') return ''
  if (value.kind === 'alias') return `{${nameForId(value.tokenId) ?? '?'}}`
  const v = value.value as Record<string, unknown> | unknown
  if (typeof v === 'string') return v
  if (v && typeof v === 'object' && !Array.isArray(v)) {
    const o = v as Record<string, unknown>
    const color = colorText(o)
    if (color) return color
    if (typeof o.value === 'number' && typeof o.unit === 'string') return `${o.value}${o.unit}`
  }
  return JSON.stringify(decodeReferences(v, nameForId))
}
