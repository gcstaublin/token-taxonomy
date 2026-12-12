// Style Dictionary has no built-in transform for DTCG gradient tokens, so a
// gradient comes out as "[object Object]". Register this to get a CSS
// linear-gradient instead. Documented in docs/style-dictionary.md.

type DtcgColor = { colorSpace: string; components: (number | 'none')[]; alpha?: number; hex?: string }
type Stop = { color: DtcgColor | string; position: number }

export function colorToCss(c: DtcgColor | string): string {
  if (typeof c === 'string') return c
  const alpha = c.alpha ?? 1
  if (c.hex && alpha === 1) return c.hex
  if (c.colorSpace === 'srgb' && alpha === 1 && c.components.every((n) => typeof n === 'number')) {
    return '#' + (c.components as number[]).map((n) => Math.round(Math.min(1, Math.max(0, n)) * 255).toString(16).padStart(2, '0')).join('')
  }
  const parts = c.components.map((n) => (n === 'none' ? 'none' : String(n)))
  const space = c.colorSpace === 'srgb' ? 'srgb' : c.colorSpace
  return `color(${space} ${parts.join(' ')}${alpha === 1 ? '' : ` / ${alpha}`})`
}

export const gradientTransform = {
  name: 'gradient/css-linear',
  type: 'value' as const,
  transitive: true,
  filter: (token: { $type?: string; type?: string }) => (token.$type ?? token.type) === 'gradient',
  transform: (token: { $value?: unknown; value?: unknown }) => {
    const stops = (token.$value ?? token.value) as Stop[]
    const clamp = (n: number) => Math.min(1, Math.max(0, n))
    return `linear-gradient(90deg, ${stops.map((s) => `${colorToCss(s.color)} ${Math.round(clamp(s.position) * 100)}%`).join(', ')})`
  },
}
