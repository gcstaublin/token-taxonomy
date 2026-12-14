import { describe, expect, it } from 'vitest'
import {
  analyze,
  applyJsonPaste,
  colorText,
  convertLegacyValue,
  decodeReferences,
  defaultChoices,
  DEFAULT_EXPORT_OPTIONS,
  DEFAULT_MODE,
  exportTokens,
  jsonKnownColumns,
  jsonNames,
  matchNames,
  pastedWords,
  readTokenJson,
  type ExportOptions,
  type JsonToken,
  type Project,
} from './index'
import { makeProject, px, srgb, tok } from './fixtures'

let n = 0
const ids = (prefix: string) => `${prefix}-${++n}`

/** Read JSON, match it to a layer with the default choices, and add every token that can be added. */
function paste(project: Project, layerId: string, json: unknown, only?: (t: JsonToken) => boolean) {
  const read = readTokenJson(JSON.stringify(json))
  if (!read.ok) throw new Error(read.error)
  const tokens = only ? read.tokens.filter(only) : read.tokens
  const names = jsonNames(tokens)
  const known = jsonKnownColumns(project, tokens)
  const choices = defaultChoices(pastedWords(matchNames(project, layerId, names, {}, known, true)))
  const matches = matchNames(project, layerId, names, choices, known, true)
  const r = applyJsonPaste(project, layerId, matches.map((match, i) => ({ match, token: tokens[i]! })), ids)
  return { ...r, read, analysis: analyze(r.project) }
}
const byName = (r: ReturnType<typeof paste>, name: string) => [...r.analysis.tokens.values()].find((t) => t.name === name)!.token

describe('pasting tokens that differ only in case', () => {
  it('keeps both, each with its own spelling, since each has its own value', () => {
    const json = { color: { $type: 'color', fill: { Quaternary: { $value: '#ff0000' }, quaternary: { $value: '#00ff00' } } } }
    const r = paste(makeProject(), 'semantic', json)
    expect(r.tokenIds).toHaveLength(2)
    expect(r.tokenIds.map((id) => r.analysis.tokens.get(id)!.name)).toEqual(['color-fill-Quaternary', 'color-fill-quaternary'])
  })
})

describe('reading token JSON', () => {
  it('reads nested tokens, inheriting $type from groups', () => {
    const r = readTokenJson(JSON.stringify({ color: { $type: 'color', fill: { primary: { $value: '#ff0000', $description: 'Main' } } } }))
    expect(r.ok && r.tokens).toEqual([
      expect.objectContaining({ path: ['color', 'fill', 'primary'], type: 'color', description: 'Main', value: { colorSpace: 'srgb', components: [1, 0, 0], hex: '#ff0000' } }),
    ])
  })

  it('reads $root as its group, and flat names', () => {
    const r = readTokenJson(JSON.stringify({ space: { $root: { $type: 'dimension', $value: '4px' } }, 'color-bg': { $type: 'color', $value: '#000' } }))
    expect(r.ok && r.tokens.map((t) => t.path)).toEqual([['space'], ['color-bg']])
  })

  it('reads the older format without $, and says so', () => {
    const r = readTokenJson(JSON.stringify({ space: { small: { value: '4px', type: 'dimension', comment: 'Tight' } } }))
    expect(r.ok && r.tokens[0]).toMatchObject({ path: ['space', 'small'], type: 'dimension', value: { value: 4, unit: 'px' }, description: 'Tight' })
    expect(r.ok && r.notes[0]!.message).toMatch(/older format/)
  })

  it('keeps other tools\' $extensions and reports modes it can\'t bring in', () => {
    const ext = { 'com.figma': { modes: { dark: '#000' } } }
    const r = readTokenJson(JSON.stringify({ bg: { $type: 'color', $value: '#fff', $extensions: ext } }))
    expect(r.ok && r.tokens[0]!.extensions).toEqual(ext)
    expect(r.ok && r.notes.some((n) => /mode/.test(n.message))).toBe(true)
  })

  it('reports an unknown type and JSON it can\'t parse', () => {
    const r = readTokenJson(JSON.stringify({ x: { $type: 'colour', $value: '#fff' } }))
    expect(r.ok && r.tokens[0]!.type).toBeUndefined()
    expect(r.ok && r.notes[0]!.message).toMatch(/"colour" isn't a type/)
    expect(readTokenJson('{ nope').ok).toBe(false)
  })
})

describe('converting older value formats', () => {
  it('converts dimensions, durations, numbers and cubic béziers', () => {
    expect(convertLegacyValue('dimension', '1.5rem').value).toEqual({ value: 1.5, unit: 'rem' })
    expect(convertLegacyValue('dimension', '0').value).toEqual({ value: 0, unit: 'px' })
    expect(convertLegacyValue('duration', '200ms').value).toEqual({ value: 200, unit: 'ms' })
    expect(convertLegacyValue('fontWeight', '600').value).toBe(600)
    expect(convertLegacyValue('cubicBezier', 'cubic-bezier(0.2, 0.8, 0.2, 1)').value).toEqual([0.2, 0.8, 0.2, 1])
  })

  it('leaves values it can\'t convert without guessing', () => {
    const c = convertLegacyValue('dimension', '-0.01em')
    expect(c).toEqual({ value: '-0.01em', changes: [] })
  })

  it('converts hex and CSS color functions', () => {
    expect(convertLegacyValue('color', '#f00').value).toEqual({ colorSpace: 'srgb', components: [1, 0, 0], hex: '#ff0000' })
    expect(convertLegacyValue('color', '#ff000080').value).toMatchObject({ alpha: 0.502 })
    expect(convertLegacyValue('color', 'oklch(60% 0.15 262 / 0.82)').value).toEqual({ colorSpace: 'oklch', components: [0.6, 0.15, 262], alpha: 0.82 })
    expect(convertLegacyValue('color', 'rgba(255, 0, 0, 0.5)').value).toMatchObject({ colorSpace: 'srgb', components: [1, 0, 0], alpha: 0.5 })
  })

  it('writes colors as CSS text that reads back the same', () => {
    for (const text of ['#3366ff', 'rgb(255 0 0 / 0.5)', 'oklch(0.6 0.15 262 / 0.82)', 'hsl(210 50% 40%)', 'lab(50 20 -30)']) {
      expect(colorText(convertLegacyValue('color', text).value)).toBe(text)
    }
    expect(colorText({ colorSpace: 'display-p3', components: [1, 0, 0] })).toBeUndefined()
  })

  it('converts inside composites, leaving references alone', () => {
    const c = convertLegacyValue('border', { color: '{color.fill}', width: '1px', style: 'solid' })
    expect(c.value).toEqual({ color: '{color.fill}', width: { value: 1, unit: 'px' }, style: 'solid' })
    expect(c.changes).toEqual(['width: "1px" to 1px'])
  })
})

describe('adding pasted JSON tokens', () => {
  it('brings in values, descriptions and aliases between pasted tokens', () => {
    const r = paste(makeProject(), 'semantic', {
      color: {
        $type: 'color',
        fill: {
          primary: { $value: '#ff0000', $description: 'Brand' },
          secondary: { $value: '{color.fill.primary}' },
          tertiary: { $value: '{placeholder.color}' },
        },
      },
    })
    expect(r.unresolved).toEqual([])
    const primary = byName(r, 'color-fill-primary')
    expect(primary).toMatchObject({ description: 'Brand', values: { [DEFAULT_MODE]: { kind: 'literal' } } })
    expect(byName(r, 'color-fill-secondary').values[DEFAULT_MODE]).toEqual({ kind: 'alias', tokenId: primary.id })
    expect(byName(r, 'color-fill-tertiary').values[DEFAULT_MODE]).toEqual({ kind: 'placeholder' })
    expect(r.analysis.issues.filter((i) => i.severity === 'block')).toEqual([])
  })

  it('aliases can point to tokens already in the project, by path or name', () => {
    const p = makeProject({ tokens: [tok('o100', 'base', { category: 'color', ramp: 'orange', step: '100' }, { value: { kind: 'literal', value: srgb(1, 0.5, 0) } })] })
    const r = paste(p, 'semantic', {
      'color-fill-primary': { $type: 'color', $value: '{color.orange.100}' },
      'color-fill-secondary': { $type: 'color', $value: '{color-orange-100}' },
    })
    expect(r.tokenIds.map((id) => r.project.tokens.find((t) => t.id === id)!.values[DEFAULT_MODE])).toEqual([
      { kind: 'alias', tokenId: 'o100' },
      { kind: 'alias', tokenId: 'o100' },
    ])
  })

  it('lists aliases that match nothing and keeps them as text', () => {
    const r = paste(makeProject(), 'semantic', { 'color-fill-primary': { $type: 'color', $value: '{color.nowhere}' } })
    expect(r.unresolved).toEqual([{ index: 0, ref: 'color.nowhere' }])
    expect(r.project.tokens[0]!.values[DEFAULT_MODE]).toEqual({ kind: 'literal', value: '{color.nowhere}' })
  })

  it('stores the file\'s type only when the type rules would say otherwise', () => {
    const r = paste(makeProject(), 'semantic', {
      'color-fill-primary': { $type: 'color', $value: '#fff' },
      'border-width': { $type: 'number', $value: 1 },
    })
    expect(byName(r, 'color-fill-primary').typeOverride).toBeUndefined()
    expect(byName(r, 'border-width').typeOverride).toBe('number')
  })

  it('round-trips this tool\'s own export, layer by layer', () => {
    const source = makeProject({
      tokens: [
        tok('o100', 'base', { category: 'color', ramp: 'orange', step: '100' }, { value: { kind: 'literal', value: srgb(1, 0.85, 0.7) } }),
        tok('s1', 'semantic', { category: 'color', property: 'fill', variant: 'tertiary', surface: 'bg', state: 'idle' }, {
          value: { kind: 'alias', tokenId: 'o100' },
          description: 'Third',
          status: 'approved',
          owner: 'Grant',
        }),
        tok('s2', 'semantic', { category: 'border', property: 'width' }, { value: { kind: 'literal', value: px(1) } }),
      ],
    })
    const exported = exportTokens(source)
    if (!exported.ok) throw new Error('export failed')

    const base = paste(makeProject(), 'base', exported.json, (t) => t.tool?.layer === 'base')
    const both = paste(base.project, 'semantic', exported.json, (t) => t.tool?.layer === 'semantic')

    const before = analyze(source)
    const names = (a: typeof before) => [...a.tokens.values()].map((t) => [t.name, t.token.layerId, t.type.type])
    expect(names(both.analysis)).toEqual(names(before))
    const s1 = byName(both, 'color-fill-tertiary-bg-idle')
    expect(s1).toMatchObject({ description: 'Third', status: 'approved', owner: 'Grant', cells: { variant: { wordId: expect.any(String) } } })
    expect(s1.values[DEFAULT_MODE]).toEqual({ kind: 'alias', tokenId: byName(both, 'color-orange-100').id })
    expect(both.analysis.issues.filter((i) => i.severity === 'block')).toEqual([])
  })
})

describe('exporting and pasting back', () => {
  // Every kind of value: a literal, a placeholder, an alias to a token that is
  // also a group (written as $root when asked), and composites that refer to a
  // placeholder and to that root token.
  const source = (withRoot: boolean, namespace?: string) =>
    makeProject({
      ...(namespace ? { namespace } : {}),
      tokens: [
        tok('a', 'semantic', { category: 'color', variant: 'primary' }),
        ...(withRoot ? [tok('b', 'semantic', { category: 'color', variant: 'primary', state: 'hover' }, { value: { kind: 'alias', tokenId: 'a' } })] : []),
        tok('w', 'semantic', { category: 'border', property: 'width' }, { value: { kind: 'literal', value: px(1) } }),
        tok('c', 'semantic', { category: 'border', variant: 'primary' }, {
          value: { kind: 'literal', value: { color: '{placeholder.color}', width: '{@w}', style: 'solid' } },
        }),
        tok('d', 'semantic', { category: 'border', variant: 'secondary' }, {
          value: { kind: 'literal', value: { color: '{@a}', width: '{placeholder.dimension}', style: 'solid' } },
        }),
      ],
    })

  /** Each token as name, type and value, with aliases and references written as names. */
  const describe_ = (project: Project) => {
    const a = analyze(project)
    const name = (id: string) => a.tokens.get(id)?.name
    return [...a.tokens.values()].map(({ name: n, token, type }) => {
      const v = token.values[DEFAULT_MODE] ?? { kind: 'placeholder' }
      const value = v.kind === 'alias' ? `alias ${name(v.tokenId)}` : v.kind === 'literal' ? decodeReferences(v.value, name) : 'placeholder'
      return [n, type.type, value]
    })
  }

  it.each<[string, Partial<ExportOptions>, boolean, string?]>([
    ['nested', { structure: 'nested' }, false],
    ['nested, without tool data', { structure: 'nested', includeToolData: false }, false],
    ['nested with $root', { structure: 'nested', rootTokens: true }, true],
    ['nested with $root, without tool data', { structure: 'nested', rootTokens: true, includeToolData: false }, true],
    ['flat', { structure: 'flat' }, true],
    ['flat, without tool data', { structure: 'flat', includeToolData: false }, true],
    // Token names start with the namespace; the generated placeholders don't.
    ['nested with a namespace', { structure: 'nested' }, false, 'ds'],
    ['flat with a namespace', { structure: 'flat' }, true, 'ds'],
  ])('gives the same tokens back: %s', (_, options, withRoot, namespace) => {
    const before = source(withRoot, namespace)
    const exported = exportTokens(before, options)
    if (!exported.ok) throw new Error('export failed')
    const r = paste(makeProject(namespace ? { namespace } : {}), 'semantic', exported.json)
    expect(r.unresolved).toEqual([])
    expect(describe_(r.project)).toEqual(describe_(before))
    expect(analyze(r.project, { ...DEFAULT_EXPORT_OPTIONS, ...options }).issues.filter((i) => i.severity === 'block')).toEqual([])
  })
})
