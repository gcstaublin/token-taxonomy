// Older value formats, such as "16px" for a dimension or "#ff0000" for a
// color, which many token files still use. Each is converted to the 2025.10
// form when it can be done without guessing; anything else is left as is, so
// validation reports it.

import type { TokenType } from './types'
import { parseReference } from './values'

export type Conversion = { value: unknown; changes: string[] }

const round = (n: number, places = 4) => Math.round(n * 10 ** places) / 10 ** places
const isObject = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v)

const UNIT = /^(-?\d*\.?\d+)\s*([a-z%]*)$/i

function unitValue(text: string, units: string[], zeroUnit: string): unknown {
  const m = UNIT.exec(text.trim())
  if (!m) return undefined
  const n = Number(m[1])
  const unit = m[2]!.toLowerCase()
  if (!unit && n === 0) return { value: 0, unit: zeroUnit }
  return units.includes(unit) ? { value: n, unit } : undefined
}

const hex2 = (n: number) => Math.round(n * 255).toString(16).padStart(2, '0')

function hexColor(text: string): unknown {
  let h = /^#([0-9a-f]{3,4}|[0-9a-f]{6}|[0-9a-f]{8})$/i.exec(text.trim())?.[1]
  if (!h) return undefined
  if (h.length <= 4) h = [...h].map((c) => c + c).join('')
  const bytes = h.match(/../g)!.map((b) => parseInt(b, 16) / 255)
  const components = bytes.slice(0, 3).map((c) => round(c))
  const color: Record<string, unknown> = { colorSpace: 'srgb', components, hex: `#${h.slice(0, 6).toLowerCase()}` }
  if (bytes.length === 4) color.alpha = round(bytes[3]!, 3)
  return color
}

/** `rgb(255 0 0 / 50%)`, `rgba(255, 0, 0, 0.5)`, `oklch(60% 0.15 262 / 0.8)` and similar. */
function functionColor(text: string): unknown {
  const m = /^(rgba?|hsla?|oklch|oklab|lch|lab)\(\s*([^)]*)\)$/i.exec(text.trim())
  if (!m) return undefined
  const name = m[1]!.toLowerCase()
  const fn = name === 'rgba' ? 'rgb' : name === 'hsla' ? 'hsl' : name
  const [main, alphaText] = m[2]!.includes('/') ? m[2]!.split('/') : [m[2]!, undefined]
  let parts = main!.split(/[\s,]+/).filter(Boolean)
  let alpha = alphaText
  if (parts.length === 4 && alpha === undefined) {
    alpha = parts[3]
    parts = parts.slice(0, 3)
  }
  if (parts.length !== 3) return undefined
  const num = (s: string, percentOf: number) => (s.endsWith('%') ? (Number(s.slice(0, -1)) / 100) * percentOf : Number(s.replace(/deg$/, '')))
  let components: number[]
  let colorSpace: string
  if (fn === 'rgb') {
    colorSpace = 'srgb'
    components = parts.map((p) => num(p, 255) / 255)
  } else if (fn === 'hsl') {
    colorSpace = 'hsl'
    components = [num(parts[0]!, 360), num(parts[1]!, 100), num(parts[2]!, 100)]
  } else if (fn === 'oklch') {
    colorSpace = 'oklch'
    components = [num(parts[0]!, 1), num(parts[1]!, 0.4), num(parts[2]!, 360)]
  } else if (fn === 'oklab') {
    colorSpace = 'oklab'
    components = [num(parts[0]!, 1), num(parts[1]!, 0.4), num(parts[2]!, 0.4)]
  } else if (fn === 'lch') {
    colorSpace = 'lch'
    components = [num(parts[0]!, 100), num(parts[1]!, 150), num(parts[2]!, 360)]
  } else {
    colorSpace = 'lab'
    components = [num(parts[0]!, 100), num(parts[1]!, 125), num(parts[2]!, 125)]
  }
  if (components.some((c) => !Number.isFinite(c))) return undefined
  const color: Record<string, unknown> = { colorSpace, components: components.map((c) => round(c)) }
  if (colorSpace === 'srgb') color.hex = `#${components.map(hex2).join('')}`
  if (alpha !== undefined) {
    const a = num(alpha.trim(), 1)
    if (!Number.isFinite(a)) return undefined
    if (a !== 1) color.alpha = round(a, 3)
  }
  return color
}

const colorFrom = (text: string) => hexColor(text) ?? functionColor(text)

function cubicBezier(text: string): unknown {
  const m = /^cubic-bezier\(\s*([^)]*)\)$/i.exec(text.trim())
  const n = m?.[1]!.split(/[\s,]+/).filter(Boolean).map(Number)
  return n && n.length === 4 && n.every(Number.isFinite) ? n : undefined
}

function numeric(text: string): unknown {
  const n = Number(text.trim())
  return text.trim() !== '' && Number.isFinite(n) ? n : undefined
}

/** Fields of each composite type and the type of each field. */
const FIELDS: Partial<Record<TokenType, Record<string, TokenType>>> = {
  border: { color: 'color', width: 'dimension', style: 'strokeStyle' },
  transition: { duration: 'duration', delay: 'duration', timingFunction: 'cubicBezier' },
  shadow: { color: 'color', offsetX: 'dimension', offsetY: 'dimension', blur: 'dimension', spread: 'dimension' },
  typography: { fontFamily: 'fontFamily', fontSize: 'dimension', fontWeight: 'fontWeight', letterSpacing: 'dimension', lineHeight: 'number' },
}

function convertAt(type: TokenType, value: unknown, at: string, changes: string[]): unknown {
  if (typeof value === 'string' && parseReference(value) !== undefined) return value
  const note = (to: unknown) => {
    changes.push(`${at ? `${at}: ` : ''}${JSON.stringify(value)} to ${describe(to)}`)
    return to
  }
  if (typeof value === 'string') {
    const text = value
    const to =
      type === 'color' ? colorFrom(text)
      : type === 'dimension' ? unitValue(text, ['px', 'rem'], 'px')
      : type === 'duration' ? unitValue(text, ['ms', 's'], 'ms')
      : type === 'cubicBezier' ? cubicBezier(text)
      : type === 'number' || type === 'fontWeight' ? (type === 'fontWeight' && !/^\d/.test(text.trim()) ? undefined : numeric(text))
      : undefined
    return to === undefined ? value : note(to)
  }
  if (type === 'shadow' && Array.isArray(value)) return value.map((layer, i) => convertAt('shadow', layer, `${at}[${i}]`, changes))
  if (type === 'gradient' && Array.isArray(value))
    return value.map((stop, i) =>
      isObject(stop) ? { ...stop, color: convertAt('color', stop.color, `${at}[${i}].color`, changes), position: convertAt('number', stop.position, `${at}[${i}].position`, changes) } : stop,
    )
  const fields = FIELDS[type]
  if (fields && isObject(value)) {
    const out: Record<string, unknown> = { ...value }
    for (const [key, fieldType] of Object.entries(fields)) if (key in out) out[key] = convertAt(fieldType, out[key], at ? `${at}.${key}` : key, changes)
    return out
  }
  return value
}

function describe(v: unknown): string {
  if (isObject(v) && typeof v.value === 'number' && typeof v.unit === 'string') return `${v.value}${v.unit}`
  if (isObject(v) && typeof v.colorSpace === 'string') return `${v.colorSpace} color`
  return JSON.stringify(v)
}

/** Convert older value formats for a type. `changes` lists what changed, empty when nothing did. */
export function convertLegacyValue(type: TokenType, value: unknown): Conversion {
  const changes: string[] = []
  const converted = convertAt(type, value, '', changes)
  return { value: changes.length ? converted : value, changes }
}

/**
 * A color value as CSS text, for showing and editing in the table: hex for an
 * opaque sRGB color, otherwise the CSS function for its color space, such as
 * `oklch(0.6 0.15 262 / 0.82)`. Each reads back through convertLegacyValue.
 * Undefined for color spaces CSS has no short function for.
 */
export function colorText(value: unknown): string | undefined {
  if (!isObject(value) || typeof value.colorSpace !== 'string' || !Array.isArray(value.components)) return undefined
  const c = value.components as unknown[]
  if (c.length !== 3 || !c.every((n) => typeof n === 'number')) return undefined
  const [a, b, d] = c as [number, number, number]
  const alpha = typeof value.alpha === 'number' && value.alpha !== 1 ? ` / ${value.alpha}` : ''
  switch (value.colorSpace) {
    case 'srgb':
      if (!alpha) return typeof value.hex === 'string' ? value.hex.toLowerCase() : `#${[a, b, d].map(hex2).join('')}`
      return `rgb(${[a, b, d].map((n) => Math.round(n * 255)).join(' ')}${alpha})`
    case 'hsl':
      return `hsl(${a} ${b}% ${d}%${alpha})`
    case 'oklch':
    case 'oklab':
    case 'lch':
    case 'lab':
      return `${value.colorSpace}(${a} ${b} ${d}${alpha})`
    default:
      return undefined
  }
}

/** Text that looks like a CSS color (hex or a color function). */
export const looksLikeColor = (text: string) => /^(#[0-9a-f]{3,8}|(rgba?|hsla?|oklch|oklab|lch|lab)\(.*\))$/i.test(text.trim())
