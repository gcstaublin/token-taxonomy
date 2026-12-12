import { describe, expect, it } from 'vitest'
import { tokenName } from '../naming'
import { analyze } from '../validate'
import { matchNames } from '../pasteNames'
import { resolveType } from '../typeRules'
import type { Cell, Layer, Project, Token } from '../types'
import { buildPreset, PRESETS, type PresetDefinition } from '.'
import { curtisPreset } from './curtis'
import { primerPreset } from './primer'
import primerFixture from './primer.fixture.json'
import { spectrumPreset } from './spectrum'
import spectrumFixture from './spectrum.fixture.json'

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

/** Every way to split a hyphenated name into words, since many words contain hyphens. */
function wordSplits(name: string): string[][] {
  const segments = name.split('-')
  const from = (i: number): string[][] =>
    i === segments.length ? [[]] : segments.slice(i).flatMap((_, k) => from(i + k + 1).map((rest) => [segments.slice(i, i + k + 1).join('-'), ...rest]))
  return from(0)
}

/** Every placement of a name in any of the project's layers. */
function placeName(project: Project, name: string): { layer: Layer; cells: Record<string, Cell> }[] {
  return project.layers.flatMap((layer) => wordSplits(name).flatMap((words) => placements(project, layer, words).map((cells) => ({ layer, cells }))))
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

  it('pastes every Primer name as known words, in CSS or dotted form', () => {
    const problems: string[] = []
    for (const layer of project.layers) {
      const paths = tokens.filter(([tier]) => tier === layer.name).map(([, path]) => path)
      for (const names of [paths.map((p) => p.split('.').join('-')), paths]) {
        for (const m of matchNames(project, layer.id, names)) {
          const expected = m.input.split('.').join('-')
          if (m.name !== expected || m.dropped.length || m.cells.some((c) => c.kind !== 'word')) problems.push(`${layer.name}: ${m.input} → ${m.name}`)
        }
      }
    }
    expect(problems).toEqual([])
  })

  it('names tokens the way Primer writes them in CSS', () => {
    const base = layerByName.get('base')!
    const [cells] = placements(project, base, ['color', 'blue', '5'])
    const token: Token = { id: 't', layerId: base.id, cells: cells!, values: {}, status: 'draft' }
    expect(tokenName({ ...project, tokens: [token] }, token)).toBe('base-color-blue-5')
  })
})

describe('Curtis preset', () => {
  const project = buildPreset(curtisPreset, seqId)

  // Every complete name in the article, without its $ and system prefix (esds, aads).
  const ARTICLE_NAMES = [
    'color-neutral-42', 'space-1-x', 'color-feedback-background-error', 'font-heading-size-1',
    'color-background', 'color-text', 'color-border', 'font-weight', 'font-size', 'font-line-height',
    'color-feedback-success', 'color-action-primary', 'color-text-primary', 'color-background-warning',
    'color-fill-new', 'color-success', 'color-background-success', 'color-text-success',
    'color-action-text-secondary-focus', 'color-action-background-secondary-hover-on-light',
    'color-action-background-secondary-hover-on-dark', 'color-accent-hover-on-dark', 'space-2-x',
    'input-color-border', 'color-neutral-70', 'input-left-icon-color-fill', 'input-left-icon-size',
    'input-inline-link-color-text', 'forms-color-border',
    'ocean-color-primary', 'sands-color-primary', 'sunset-color-secondary', 'ocean-color-heading-text-1',
    'sands-color-heading-text-1', 'mountain-color-alert-background-success', 'color-background-secondary-on-dark',
    'consumer-color-promo-clearance', 'font-family-serif', 'ui-controls-color-text-error',
    'color-feedback-error', 'color-red-36',
  ]
  // Names the article itself writes in another order, or with two words in one level.
  const DOES_NOT_FIT: Record<string, string> = {
    'marquee-space-inset-2-x-media-query-s': 'two category and scale pairs',
    'color-visualization-performance-positive': 'two concepts',
    'font-size-heading-level-1': 'property before concept, and a two-word scale',
    'font-size-body-small': 'property before concept',
    'color-forms-text-metadata': 'component group after category',
    'consumer-color-marquee-text-primary': 'component after category',
    'consumer-font-family-marquee': 'component last',
    'shape-tile-corner-radius': 'category before component',
    'shape-tile-shadow-offset': 'category before component',
    'consumer-space-tiles-inset-2-x': 'category before component',
    'shape-tile-corner-radius-default-on-light': 'category before component, in the article’s own “bad” example',
  }

  const fits = (name: string) => placeName(project, name).length > 0

  it('names every example the article writes in its own level order', () => {
    expect(ARTICLE_NAMES.filter((name) => !fits(name))).toEqual([])
  })

  it('cannot name the article examples that break its order, as the preset help says', () => {
    expect(Object.keys(DOES_NOT_FIT).filter(fits)).toEqual([])
  })

  it('pastes the article’s names with hyphenated words kept whole', () => {
    const layer = (name: string) => project.layers.find((l) => l.name === name)!.id
    const words = (layerName: string, name: string) => {
      const [m] = matchNames(project, layer(layerName), [name])
      expect(m!.cells.every((c) => c.kind === 'word'), name).toBe(true)
      return m!.cells.map((c) => c.text)
    }
    expect(words('component', 'input-left-icon-color-fill')).toEqual(['input', 'left-icon', 'color', 'fill'])
    expect(words('component', 'ui-controls-color-text-error')).toEqual(['ui-controls', 'color', 'text', 'error'])
    expect(words('semantic', 'color-action-background-secondary-hover-on-dark')).toEqual(['color', 'action', 'background', 'secondary', 'hover', 'on-dark'])
    expect(words('semantic', 'font-line-height')).toEqual(['font', 'line-height'])
    expect(words('generic', 'space-quarter-x')).toEqual(['space', 'quarter-x'])
    expect(words('semantic', 'consumer-color-promo-clearance')).toEqual(['consumer', 'color', 'promo', 'clearance'])
    expect(words('semantic', 'credit-card-space-2-x')).toEqual(['credit-card', 'space', '2-x'])
  })

  it('ships examples from the article that all get a type and export', () => {
    expect(project.tokens.length).toBeGreaterThan(0)
    for (const token of project.tokens) {
      expect(ARTICLE_NAMES).toContain(tokenName(project, token))
      expect(resolveType(project, token).type, tokenName(project, token)).toBeDefined()
    }
    expect(analyze(project).canExport).toBe(true)
  })
})

describe('Spectrum preset', () => {
  const project = buildPreset(spectrumPreset, seqId)
  const tokens = spectrumFixture.tokens as [name: string, type: string, kind: 'generated' | 'component' | 'pinned' | 'exception'][]
  const placed = new Map(tokens.map(([name]) => [name, placeName(project, name)]))
  const fitting = tokens.filter(([name]) => placed.get(name)!.length > 0)

  it('names every current Spectrum name that its own spec order produces', () => {
    const misses = tokens.filter(([name, , kind]) => kind === 'generated' && !placed.get(name)!.length).map(([name]) => name)
    // These use words that aren't in Spectrum's own word lists: android, dash-length, underline.
    expect(misses).toEqual(['android-elevation', 'drop-target-dash-length', 'text-underline-thickness'])
  })

  it('names most of the rest, as the preset summary says', () => {
    expect(tokens.length).toBeGreaterThan(1500)
    // Names Spectrum pins or lists as exceptions often break its own order; component
    // names often use words outside its vocabulary. Raise this floor as the preset improves.
    expect(fitting.length / tokens.length).toBeGreaterThan(0.83)
  })

  it('gives each name Spectrum’s own type', () => {
    const wrong = fitting
      .filter(([name, type]) =>
        !placed.get(name)!.some(({ layer, cells }) => {
          const token: Token = { id: 't', layerId: layer.id, cells, values: {}, status: 'draft' }
          return resolveType({ ...project, tokens: [token] }, token).type === type
        }),
      )
      .map(([name, type]) => `${name} (${type})`)
    expect(wrong).toEqual(KNOWN_TYPE_MISMATCHES)
  })

  it('pastes the names it fits as known words', () => {
    const problems: string[] = []
    for (const layer of project.layers) {
      const names = fitting.filter(([name]) => placed.get(name)!.some((p) => p.layer === layer)).map(([name]) => name)
      for (const m of matchNames(project, layer.id, names)) {
        if (m.name !== m.input || m.dropped.length || m.cells.some((c) => c.kind !== 'word')) problems.push(`${layer.name}: ${m.input} → ${m.name}`)
      }
    }
    expect(problems).toEqual([])
  })

  it('ships examples that are real Spectrum names with Spectrum’s type, and export cleanly', () => {
    const types = new Map(tokens.map(([name, type]) => [name, type]))
    for (const token of project.tokens) {
      const name = tokenName(project, token)
      expect(types.get(name), name).toBe(resolveType(project, token).type)
    }
    expect(analyze(project).issues.filter((i) => i.severity === 'block')).toEqual([])
  })
})

/**
 * Names whose words fit but whose Spectrum type the rules don't give: Spectrum
 * stores two corner radii as numbers, and three component names have no property word.
 */
const KNOWN_TYPE_MISMATCHES = [
  'corner-radius-1000 (number)',
  'corner-radius-full (number)',
  'radio-button-selection-indicator (dimension)',
  'time-field-minimum-width (number)',
  'tree-view-row-background-hover (color)',
]
