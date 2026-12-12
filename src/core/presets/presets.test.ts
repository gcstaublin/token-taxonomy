import { describe, expect, it } from 'vitest'
import { tokenName } from '../naming'
import { analyze } from '../validate'
import { resolveType } from '../typeRules'
import type { Cell, Layer, Project, Token } from '../types'
import { buildPreset, PRESETS, type PresetDefinition } from '.'
import { primerPreset } from './primer'
import primerFixture from './primer.fixture.json'

let n = 0
const seqId = (prefix: string) => `${prefix}-${++n}`

/**
 * Every way to place a name's segments into the layer's columns, in order,
 * one segment per column at most, using only each column's words.
 */
function placements(project: Project, layer: Layer, segments: string[]): Record<string, Cell>[] {
  const wordsByColumn = new Map(project.columns.map((c) => [c.id, new Map(c.words.map((w) => [w.text, w.id]))]))
  const results: Record<string, Cell>[] = []
  const walk = (col: number, seg: number, cells: Record<string, Cell>) => {
    if (col === layer.columns.length) {
      if (seg === segments.length) results.push(cells)
      return
    }
    const lc = layer.columns[col]!
    const wordId = seg < segments.length ? wordsByColumn.get(lc.columnId)?.get(segments[seg]!) : undefined
    if (wordId) walk(col + 1, seg + 1, { ...cells, [lc.columnId]: { wordId } })
    if (!lc.required) walk(col + 1, seg, cells)
  }
  walk(0, 0, {})
  return results
}

describe('buildPreset', () => {
  it('builds every preset without errors', () => {
    for (const def of PRESETS) {
      const p = buildPreset(def, seqId)
      expect(p.layers.length).toBeGreaterThan(0)
      expect(p.typeRules.length).toBe(def.typeRules.length)
    }
  })

  it('makes new IDs each time, so two projects from one preset share nothing', () => {
    const a = buildPreset(primerPreset)
    const b = buildPreset(primerPreset)
    expect(a.columns[0]!.id).not.toBe(b.columns[0]!.id)
  })

  it('keeps word descriptions and column help', () => {
    const p = buildPreset(primerPreset, seqId)
    const property = p.columns.find((c) => c.label === 'Property')!
    expect(property.help).toMatch(/decides the type/)
    expect(property.words.find((w) => w.text === 'bgColor')?.description).toBe('Background colour')
  })

  const tiny = (over: Partial<PresetDefinition>): PresetDefinition => ({
    id: 'tiny',
    name: 'Tiny',
    summary: '',
    credit: { text: '', url: '' },
    projectName: 'Tiny',
    columns: [{ id: 'a', label: 'A', words: ['x'] }],
    layers: [{ name: 'base', columns: [{ column: 'a' }] }],
    typeRules: [],
    ...over,
  })

  it('refuses a layer column that does not exist', () => {
    expect(() => buildPreset(tiny({ layers: [{ name: 'base', columns: [{ column: 'b' }] }] }))).toThrow(/no column "b"/)
  })

  it('refuses a type rule word that does not exist', () => {
    expect(() => buildPreset(tiny({ typeRules: [{ when: { a: 'y' }, type: 'color' }] }))).toThrow(/no word "y"/)
  })

  it('refuses a repeated word', () => {
    expect(() => buildPreset(tiny({ columns: [{ id: 'a', label: 'A', words: ['x', 'x'] }] }))).toThrow(/twice/)
  })
})

describe('Primer preset', () => {
  const project = buildPreset(primerPreset, seqId)
  const layerByName = new Map(project.layers.map((l) => [l.name, l]))
  const tokens = primerFixture.tokens as [string, string, string][]

  it('covers the fixture', () => {
    expect(tokens.length).toBeGreaterThan(1300)
  })

  it('names every current Primer token, with Primer’s type', () => {
    const failures: string[] = []
    for (const [tier, path, type] of tokens) {
      const layer = layerByName.get(tier)!
      const segments = path.split('.')
      const rest = layer.includeInName ? segments.slice(1) : segments
      const options = placements(project, layer, rest)
      const ok = options.some((cells) => {
        const token: Token = { id: 't', layerId: layer.id, cells, values: {}, status: 'draft' }
        const withToken = { ...project, tokens: [token] }
        return tokenName(withToken, token) === segments.join('-') && resolveType(withToken, token).type === type
      })
      if (!ok) failures.push(`${tier} ${path} (${type})${options.length ? '' : ': no placement'}`)
    }
    expect(failures).toEqual([])
  })

  it('ships examples that are real Primer tokens, with Primer’s type, and export cleanly', () => {
    const known = new Map(tokens.map(([, path, type]) => [path.split('.').join('-'), type]))
    expect(project.tokens.length).toBeGreaterThan(0)
    for (const token of project.tokens) {
      const name = tokenName(project, token)
      expect(known.get(name), name).toBe(resolveType(project, token).type)
    }
    const { issues, canExport } = analyze(project)
    expect(issues.filter((i) => i.severity === 'block')).toEqual([])
    expect(canExport).toBe(true)
  })

  it('names tokens the way Primer writes them in CSS', () => {
    const base = layerByName.get('base')!
    const [cells] = placements(project, base, ['color', 'blue', '5'])
    const token: Token = { id: 't', layerId: base.id, cells: cells!, values: {}, status: 'draft' }
    expect(tokenName({ ...project, tokens: [token] }, token)).toBe('base-color-blue-5')
  })
})
