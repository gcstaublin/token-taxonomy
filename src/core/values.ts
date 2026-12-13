// Checks literal values against the DTCG Format and Color modules, 2025.10.
// Composite types (border, shadow, ...) are checked structurally; their
// sub-values may be references such as "{color.fill.primary}".

import type { TokenType } from './types'

/** A reference found inside a composite value. */
export type ValueReference = {
  /** The reference without braces, such as `@id` or `placeholder.color`. */
  ref: string
  /** Where in the value it sits, such as `color` or `[0].offsetX`. */
  at: string
  /** The token type the sub-value needs; undefined where none applies (a gradient stop). */
  type: TokenType | undefined
}

export type ValueCheck = {
  errors: string[]
  references: ValueReference[]
}

const COLOR_SPACES = new Set([
  'srgb', 'srgb-linear', 'hsl', 'hwb', 'lab', 'lch', 'oklab', 'oklch',
  'display-p3', 'a98-rgb', 'prophoto-rgb', 'rec2020', 'xyz-d65', 'xyz-d50',
])

const FONT_WEIGHT_KEYWORDS = new Set([
  'thin', 'hairline', 'extra-light', 'ultra-light', 'light', 'normal', 'regular',
  'book', 'medium', 'semi-bold', 'demi-bold', 'bold', 'extra-bold', 'ultra-bold',
  'black', 'heavy', 'extra-black', 'ultra-black',
])

const STROKE_KEYWORDS = new Set(['solid', 'dashed', 'dotted', 'double', 'groove', 'ridge', 'outset', 'inset'])
const LINE_CAPS = new Set(['round', 'butt', 'square'])

const REFERENCE = /^\{([^{}]+)\}$/

export function parseReference(value: unknown): string | undefined {
  if (typeof value !== 'string') return undefined
  return REFERENCE.exec(value)?.[1]
}

const join = (at: string, key: string) => (at ? `${at}.${key}` : key)

const isObject = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v)
const isNumber = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v)

type Ctx = { errors: string[]; references: ValueReference[]; allowRefs: boolean }

/**
 * Sub-values of composites may be references; top-level literals may not.
 * `type` is the token type a reference here must point to.
 */
function ref(ctx: Ctx, value: unknown, at: string, type: TokenType | undefined): boolean {
  if (!ctx.allowRefs) return false
  const r = parseReference(value)
  if (r === undefined) return false
  ctx.references.push({ ref: r, at, type })
  return true
}

function fail(ctx: Ctx, at: string, message: string) {
  ctx.errors.push(at ? `${at}: ${message}` : message)
}

function checkColor(ctx: Ctx, v: unknown, at: string) {
  if (ref(ctx, v, at, 'color')) return
  if (!isObject(v)) return fail(ctx, at, 'color must be an object with colorSpace and components')
  if (typeof v.colorSpace !== 'string' || !COLOR_SPACES.has(v.colorSpace))
    fail(ctx, at, `unknown colorSpace ${JSON.stringify(v.colorSpace)}`)
  if (
    !Array.isArray(v.components) ||
    v.components.length !== 3 ||
    !v.components.every((c) => isNumber(c) || c === 'none')
  )
    fail(ctx, at, 'components must be 3 numbers (or "none")')
  if (v.alpha !== undefined && !(isNumber(v.alpha) && v.alpha >= 0 && v.alpha <= 1))
    fail(ctx, at, 'alpha must be a number from 0 to 1')
  if (v.hex !== undefined && !(typeof v.hex === 'string' && /^#[0-9a-fA-F]{6}$/.test(v.hex)))
    fail(ctx, at, 'hex must be a 6-digit hex string such as #ff00ff')
}

function checkUnitValue(ctx: Ctx, v: unknown, at: string, units: string[], kind: 'dimension' | 'duration') {
  if (ref(ctx, v, at, kind)) return
  if (!isObject(v) || !isNumber(v.value) || typeof v.unit !== 'string')
    return fail(ctx, at, `${kind} must be { value: number, unit: ${units.map((u) => `"${u}"`).join(' | ')} }`)
  if (!units.includes(v.unit)) fail(ctx, at, `${kind} unit must be ${units.join(' or ')}, not "${v.unit}"`)
}

const checkDimension = (ctx: Ctx, v: unknown, at: string) => checkUnitValue(ctx, v, at, ['px', 'rem'], 'dimension')
const checkDuration = (ctx: Ctx, v: unknown, at: string) => checkUnitValue(ctx, v, at, ['ms', 's'], 'duration')

function checkFontFamily(ctx: Ctx, v: unknown, at: string) {
  if (ref(ctx, v, at, 'fontFamily')) return
  if (typeof v === 'string' && v.trim()) return
  if (Array.isArray(v) && v.length > 0 && v.every((f) => typeof f === 'string' && f.trim())) {
    // Export would rewrite a reference in the list, but nothing could check it.
    if (v.some((f) => parseReference(f) !== undefined))
      fail(ctx, at, "a font list can't contain references; refer to a fontFamily token for the whole value")
    return
  }
  fail(ctx, at, 'fontFamily must be a name or a non-empty list of names')
}

function checkFontWeight(ctx: Ctx, v: unknown, at: string) {
  if (ref(ctx, v, at, 'fontWeight')) return
  if (isNumber(v) && v >= 1 && v <= 1000) return
  if (typeof v === 'string' && FONT_WEIGHT_KEYWORDS.has(v)) return
  fail(ctx, at, 'fontWeight must be a number from 1 to 1000 or a weight keyword')
}

function checkCubicBezier(ctx: Ctx, v: unknown, at: string) {
  if (ref(ctx, v, at, 'cubicBezier')) return
  if (Array.isArray(v) && v.length === 4 && v.every(isNumber)) {
    if ((v[0] as number) < 0 || (v[0] as number) > 1 || (v[2] as number) < 0 || (v[2] as number) > 1)
      fail(ctx, at, 'cubicBezier x values (1st and 3rd) must be from 0 to 1')
    return
  }
  fail(ctx, at, 'cubicBezier must be 4 numbers')
}

function checkNumber(ctx: Ctx, v: unknown, at: string) {
  if (ref(ctx, v, at, 'number')) return
  if (!isNumber(v)) fail(ctx, at, 'number must be a number')
}

function checkStrokeStyle(ctx: Ctx, v: unknown, at: string) {
  if (ref(ctx, v, at, 'strokeStyle')) return
  if (typeof v === 'string') {
    if (!STROKE_KEYWORDS.has(v)) fail(ctx, at, `unknown strokeStyle "${v}"`)
    return
  }
  if (isObject(v) && Array.isArray(v.dashArray) && v.dashArray.length > 0) {
    v.dashArray.forEach((d, i) => checkDimension(ctx, d, `${join(at, 'dashArray')}[${i}]`))
    if (typeof v.lineCap !== 'string' || !LINE_CAPS.has(v.lineCap))
      fail(ctx, at, 'lineCap must be round, butt or square')
    return
  }
  fail(ctx, at, 'strokeStyle must be a keyword or { dashArray, lineCap }')
}

function checkFields(
  ctx: Ctx,
  v: unknown,
  at: string,
  kind: string,
  fields: Record<string, (ctx: Ctx, v: unknown, at: string) => void>,
  optional: Record<string, (ctx: Ctx, v: unknown, at: string) => void> = {},
) {
  if (!isObject(v)) return fail(ctx, at, `${kind} must be an object with ${Object.keys(fields).join(', ')}`)
  for (const [key, check] of Object.entries(fields)) {
    if (!(key in v)) fail(ctx, at, `${kind} is missing ${key}`)
    else check(ctx, v[key], join(at, key))
  }
  for (const [key, check] of Object.entries(optional)) if (key in v) check(ctx, v[key], join(at, key))
}

function checkBorder(ctx: Ctx, v: unknown, at: string) {
  if (ref(ctx, v, at, 'border')) return
  checkFields(ctx, v, at, 'border', { color: checkColor, width: checkDimension, style: checkStrokeStyle })
}

function checkTransition(ctx: Ctx, v: unknown, at: string) {
  if (ref(ctx, v, at, 'transition')) return
  checkFields(ctx, v, at, 'transition', {
    duration: checkDuration,
    delay: checkDuration,
    timingFunction: checkCubicBezier,
  })
}

function checkBoolean(ctx: Ctx, v: unknown, at: string) {
  if (typeof v !== 'boolean') fail(ctx, at, 'must be true or false')
}

function checkShadowLayer(ctx: Ctx, v: unknown, at: string) {
  if (ref(ctx, v, at, 'shadow')) return
  checkFields(
    ctx, v, at, 'shadow',
    { color: checkColor, offsetX: checkDimension, offsetY: checkDimension, blur: checkDimension, spread: checkDimension },
    { inset: checkBoolean },
  )
}

function checkShadow(ctx: Ctx, v: unknown, at: string) {
  if (ref(ctx, v, at, 'shadow')) return
  if (Array.isArray(v)) {
    if (v.length === 0) return fail(ctx, at, 'shadow list must not be empty')
    v.forEach((layer, i) => checkShadowLayer(ctx, layer, `${at}[${i}]`))
    return
  }
  checkShadowLayer(ctx, v, at)
}

function checkGradient(ctx: Ctx, v: unknown, at: string) {
  if (ref(ctx, v, at, 'gradient')) return
  if (!Array.isArray(v) || v.length === 0) return fail(ctx, at, 'gradient must be a non-empty list of stops')
  v.forEach((stop, i) => {
    // A stop has no token type of its own, so a reference to one can't be type-checked.
    if (ref(ctx, stop, `${at}[${i}]`, undefined)) return
    checkFields(ctx, stop, `${at}[${i}]`, 'gradient stop', { color: checkColor, position: checkNumber })
  })
}

function checkTypography(ctx: Ctx, v: unknown, at: string) {
  if (ref(ctx, v, at, 'typography')) return
  checkFields(ctx, v, at, 'typography', {
    fontFamily: checkFontFamily,
    fontSize: checkDimension,
    fontWeight: checkFontWeight,
    letterSpacing: checkDimension,
    lineHeight: checkNumber,
  })
}

const CHECKS: Record<TokenType, (ctx: Ctx, v: unknown, at: string) => void> = {
  color: checkColor,
  dimension: checkDimension,
  fontFamily: checkFontFamily,
  fontWeight: checkFontWeight,
  duration: checkDuration,
  cubicBezier: checkCubicBezier,
  number: checkNumber,
  strokeStyle: checkStrokeStyle,
  border: checkBorder,
  transition: checkTransition,
  shadow: checkShadow,
  gradient: checkGradient,
  typography: checkTypography,
}

const COMPOSITES = new Set<TokenType>(['border', 'transition', 'shadow', 'gradient', 'typography', 'strokeStyle'])

/**
 * Check a literal value for a type. The value itself must not be a reference
 * (use an alias for that); parts of a composite may be.
 */
export function checkValue(type: TokenType, value: unknown): ValueCheck {
  const ctx: Ctx = { errors: [], references: [], allowRefs: false }
  if (parseReference(value) !== undefined) {
    ctx.errors.push('a literal value cannot be a reference; use an alias')
    return ctx
  }
  if (COMPOSITES.has(type)) {
    // Top level is not a reference (checked above), so allow refs only inside.
    ctx.allowRefs = true
  }
  CHECKS[type](ctx, value, '')
  return { errors: ctx.errors, references: ctx.references }
}
