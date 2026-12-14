import { describe, expect, it } from 'vitest'
import { analyze, checkValue, exportTokens, renameList, resolveType, tokenName, type IssueCode } from './index'
import { makeProject, px, srgb, tok, wordId } from './fixtures'

const codes = (project: ReturnType<typeof makeProject>, id?: string, opts?: Parameters<typeof analyze>[1]) =>
  analyze(project, opts)
    .issues.filter((i) => !id || i.tokenId === id)
    .map((i) => i.code)

const semantic = { category: 'color', property: 'fill', variant: 'primary', surface: 'bg', state: 'hover' }

describe('naming', () => {
  it('joins the layer columns in order', () => {
    const p = makeProject()
    expect(tokenName(p, tok('a', 'base', { step: '100', category: 'color', ramp: 'orange' }))).toBe('color-orange-100')
    expect(tokenName(p, tok('b', 'semantic', semantic))).toBe('color-fill-primary-bg-hover')
    expect(tokenName(p, tok('c', 'component', { component: 'button', ...semantic }))).toBe(
      'button-color-fill-primary-bg-hover',
    )
  })

  it('skips empty and hidden columns', () => {
    const p = makeProject()
    p.layers[1]!.columns.find((c) => c.columnId === 'surface')!.hidden = true
    expect(tokenName(p, tok('a', 'semantic', { category: 'color', variant: 'primary', surface: 'bg' }))).toBe(
      'color-primary',
    )
  })

  it('adds namespace and layer name when set', () => {
    const p = makeProject({ namespace: 'ds' })
    p.layers[0]!.includeInName = true
    expect(tokenName(p, tok('a', 'base', { category: 'color', ramp: 'orange', step: '100' }))).toBe(
      'ds-base-color-orange-100',
    )
  })

  it('follows a word rename, because cells hold IDs', () => {
    const p = makeProject()
    const t = tok('a', 'semantic', semantic)
    p.columns.find((c) => c.id === 'state')!.words.find((w) => w.text === 'hover')!.text = 'hovered'
    expect(tokenName(p, t)).toBe('color-fill-primary-bg-hovered')
  })

  it('keeps multi-word segments whole, like extra-small', () => {
    const p = makeProject()
    expect(tokenName(p, tok('a', 'semantic', { category: 'space', variant: 'extra-small' }))).toBe('space-extra-small')
  })
})

describe('type rules', () => {
  const p = makeProject()
  it('picks the rule matching the most cells', () => {
    expect(resolveType(p, tok('a', 'semantic', { category: 'border' })).type).toBe('border')
    expect(resolveType(p, tok('a', 'semantic', { category: 'border', property: 'width' })).type).toBe('dimension')
    expect(resolveType(p, tok('a', 'semantic', { category: 'color' })).type).toBe('color')
  })

  it('lets an override win', () => {
    expect(resolveType(p, tok('a', 'semantic', { category: 'color' }, { type: 'number' }))).toEqual({
      type: 'number',
      source: 'override',
    })
  })

  it('flags a tie with different answers', () => {
    const q = makeProject()
    q.typeRules.push({
      id: 'r-color-number',
      when: [{ columnId: 'category', wordId: wordId('category', 'color') }],
      type: 'number',
    })
    q.tokens = [tok('a', 'semantic', { category: 'color' })]
    const r = resolveType(q, q.tokens[0]!)
    expect(r.source).toBe('conflict')
    expect(codes(q, 'a')).toEqual(expect.arrayContaining(['type-conflict', 'no-type']))
  })

  it('has no type when nothing matches', () => {
    expect(resolveType(p, tok('a', 'semantic', { property: 'fill' })).source).toBe('none')
  })
})

describe('value checks', () => {
  it.each([
    ['color', srgb(1, 0.5, 0)],
    ['color', { colorSpace: 'oklch', components: [0.7, 0.1, 'none'], alpha: 0.5, hex: '#ff8800' }],
    ['dimension', px(16)],
    ['dimension', { value: 1.5, unit: 'rem' }],
    ['duration', { value: 200, unit: 'ms' }],
    ['fontFamily', ['Inter', 'sans-serif']],
    ['fontWeight', 600],
    ['fontWeight', 'semi-bold'],
    ['cubicBezier', [0.4, 0, 0.2, 1]],
    ['number', 1.5],
    ['strokeStyle', 'dashed'],
    ['strokeStyle', { dashArray: [px(2), '{space.small}'], lineCap: 'round' }],
    ['border', { color: '{color.fill.primary}', width: px(1), style: 'solid' }],
    ['transition', { duration: { value: 1, unit: 's' }, delay: { value: 0, unit: 'ms' }, timingFunction: [0, 0, 1, 1] }],
    ['shadow', [{ color: srgb(0, 0, 0), offsetX: px(0), offsetY: px(1), blur: px(2), spread: px(0), inset: true }]],
    ['gradient', [{ color: srgb(0, 0, 0), position: 0 }, { color: srgb(1, 1, 1), position: 1 }]],
    ['typography', { fontFamily: 'Inter', fontSize: px(16), fontWeight: 400, letterSpacing: px(0), lineHeight: 1.5 }],
  ] as const)('accepts a valid %s', (type, value) => {
    expect(checkValue(type, value).errors).toEqual([])
  })

  it.each([
    ['dimension', { value: 50, unit: '%' }],
    ['dimension', '16px'],
    ['duration', { value: 1, unit: 'px' }],
    ['color', '#ff0000'],
    ['color', { colorSpace: 'cmyk', components: [0, 0, 0] }],
    ['fontWeight', 1200],
    ['cubicBezier', [2, 0, 0, 1]],
    ['strokeStyle', 'wavy'],
    ['border', { color: srgb(0, 0, 0), width: px(1) }],
    ['shadow', []],
    ['typography', { fontFamily: 'Inter', fontSize: px(16), fontWeight: 400, letterSpacing: px(0), lineHeight: px(24) }],
    ['color', '{color.other}'],
  ] as const)('rejects an invalid %s: %j', (type, value) => {
    expect(checkValue(type, value).errors.length).toBeGreaterThan(0)
  })

  it('collects references inside composites', () => {
    expect(checkValue('border', { color: '{a.b}', width: '{c}', style: 'solid' }).references).toEqual([
      { ref: 'a.b', at: 'color', type: 'color' },
      { ref: 'c', at: 'width', type: 'dimension' },
    ])
  })

  it('records the type each reference needs, deep inside a composite', () => {
    const shadow = [{ color: '{a}', offsetX: '{b}', offsetY: px(0), blur: px(0), spread: px(0) }, '{c}']
    expect(checkValue('shadow', shadow).references).toEqual([
      { ref: 'a', at: '[0].color', type: 'color' },
      { ref: 'b', at: '[0].offsetX', type: 'dimension' },
      { ref: 'c', at: '[1]', type: 'shadow' },
    ])
    const border = { color: srgb(0, 0, 0), width: px(1), style: { dashArray: ['{d}'], lineCap: 'round' } }
    expect(checkValue('border', border).references).toEqual([{ ref: 'd', at: 'style.dashArray[0]', type: 'dimension' }])
  })
})

describe('validation', () => {
  it('flags unknown words and empty required columns, but can still export', () => {
    const p = makeProject({ tokens: [tok('a', 'semantic', { property: 'fill', variant: 'tertiary' }, { type: 'color' })] })
    expect(codes(p, 'a')).toEqual(expect.arrayContaining(['unknown-word', 'required-empty', 'placeholder']))
    expect(analyze(p).canExport).toBe(true)
  })

  it('says where to fix a required column that is also hidden', () => {
    const p = makeProject({ tokens: [tok('a', 'semantic', { property: 'fill' }, { type: 'color' })] })
    p.layers[1]!.columns.find((c) => c.columnId === 'category')!.hidden = true
    expect(analyze(p).issues.find((i) => i.code === 'required-empty')?.message).toBe(
      'category is required but hidden. Show it or stop requiring it on the Taxonomy screen.',
    )
  })

  it("doesn't check words in a hidden column, which isn't part of the name", () => {
    const p = makeProject({ tokens: [tok('a', 'semantic', { category: 'color', property: 'fill', state: 'pressd' }, { type: 'color' })] })
    expect(codes(p, 'a')).toContain('unknown-word')
    p.layers[1]!.columns.find((c) => c.columnId === 'state')!.hidden = true
    expect(codes(p, 'a')).not.toContain('unknown-word')
    // A word removed from the taxonomy isn't flagged there either.
    const q = makeProject({ tokens: [tok('a', 'semantic', { category: 'color', property: 'fill', state: 'hover' }, { type: 'color' })] })
    q.columns.find((c) => c.id === 'state')!.words = []
    expect(codes(q, 'a')).toContain('unknown-word')
    q.layers[1]!.columns.find((c) => c.columnId === 'state')!.hidden = true
    expect(codes(q, 'a')).not.toContain('unknown-word')
  })

  it('blocks a row with no type', () => {
    const p = makeProject({ tokens: [tok('a', 'semantic', { property: 'fill' })] })
    expect(codes(p, 'a')).toContain('no-type')
    expect(analyze(p).canExport).toBe(false)
  })

  it('blocks duplicates and flags case-only differences', () => {
    const p = makeProject({
      tokens: [
        tok('a', 'semantic', { category: 'color', variant: 'primary' }),
        tok('b', 'semantic', { category: 'color', variant: 'primary' }),
        tok('c', 'semantic', { category: 'color', variant: 'Primary' }),
      ],
    })
    expect(codes(p, 'a')).toEqual(expect.arrayContaining(['duplicate-name', 'case-collision']))
    expect(codes(p, 'c')).toContain('case-collision')
    expect(codes(p, 'c')).not.toContain('duplicate-name')
  })

  it.each(['$value', 'a.b', 'x{y', 'y}'])('blocks the name segment %s', (word) => {
    const p = makeProject({ tokens: [tok('a', 'semantic', { category: 'color', variant: word })] })
    expect(codes(p, 'a')).toContain('invalid-name')
  })

  it('blocks a blank layer name that starts token names', () => {
    // A saved or opened project can hold one, though the app refuses it.
    const p = makeProject({ tokens: [tok('a', 'semantic', { category: 'color', property: 'fill' })] })
    p.layers[1]!.name = ' '
    expect(codes(p, 'a')).not.toContain('invalid-name')
    p.layers[1]!.includeInName = true
    expect(codes(p, 'a')).toContain('invalid-name')
    expect(analyze(p).canExport).toBe(false)
  })

  it('blocks blank or space-padded words and layer names from a saved project', () => {
    const p = makeProject({ tokens: [tok('a', 'semantic', { category: 'color', property: 'fill', variant: 'primary' })] })
    const words = (id: string) => p.columns.find((c) => c.id === id)!.words
    words('property').find((w) => w.text === 'fill')!.text = ''
    words('variant').find((w) => w.text === 'primary')!.text = ' primary'
    p.layers[1]!.name = 'brand '
    p.layers[1]!.includeInName = true
    const issues = analyze(p).issues.filter((i) => i.tokenId === 'a' && i.code === 'invalid-name')
    expect(issues.map((i) => [i.columnId, i.message])).toEqual([
      ['property', 'The property word is blank, so the name has an empty part. Give the word some text.'],
      ['variant', 'The variant word " primary" starts or ends with a space'],
      [undefined, 'The layer name "brand " starts or ends with a space'],
    ])
    // A hidden column isn't part of the name, so its blank word doesn't matter.
    p.layers[1]!.columns.find((c) => c.columnId === 'property')!.hidden = true
    expect(codes(p, 'a').filter((c) => c === 'invalid-name')).toHaveLength(2)
  })

  it('blocks a name that export uses for a placeholder, in either structure', () => {
    // One word that reads as a flat placeholder name.
    const p = makeProject({ tokens: [tok('a', 'semantic', { category: 'placeholder-color' }, { type: 'color' })] })
    expect(codes(p, 'a')).toContain('reserved-name')
    // A namespace of "placeholder" puts names in the placeholder group.
    const q = makeProject({ namespace: 'placeholder', tokens: [tok('a', 'semantic', { category: 'color' })] })
    expect(analyze(q).issues.find((i) => i.code === 'reserved-name')?.message).toMatch(/^The namespace "placeholder"/)
    // Any other namespace keeps them apart.
    const r = makeProject({ namespace: 'ds', tokens: [tok('a', 'semantic', { category: 'placeholder', variant: 'color' }, { type: 'color' })] })
    expect(codes(r, 'a')).not.toContain('reserved-name')
  })

  it('blocks a token named into the placeholder group', () => {
    const p = makeProject({ tokens: [tok('a', 'semantic', { category: 'placeholder', variant: 'color' }, { type: 'color' })] })
    expect(codes(p, 'a')).toContain('reserved-name')
  })

  it('blocks a value that does not match its type', () => {
    const p = makeProject({
      tokens: [tok('a', 'semantic', { category: 'space' }, { value: { kind: 'literal', value: { value: 50, unit: '%' } } })],
    })
    expect(codes(p, 'a')).toContain('invalid-value')
  })

  it('blocks missing, circular and mistyped aliases', () => {
    const p = makeProject({
      tokens: [
        tok('a', 'semantic', { category: 'color', variant: 'primary' }, { value: { kind: 'alias', tokenId: 'b' } }),
        tok('b', 'semantic', { category: 'color', variant: 'secondary' }, { value: { kind: 'alias', tokenId: 'a' } }),
        tok('c', 'semantic', { category: 'color', state: 'idle' }, { value: { kind: 'alias', tokenId: 'gone' } }),
        tok('d', 'semantic', { category: 'space' }, { value: { kind: 'alias', tokenId: 'e' } }),
        tok('e', 'base', { category: 'color', ramp: 'orange', step: '100' }, { value: { kind: 'literal', value: srgb(1, 0.5, 0) } }),
      ],
    })
    expect(codes(p, 'a')).toContain('alias-circular')
    expect(codes(p, 'b')).toContain('alias-circular')
    expect(codes(p, 'c')).toContain('alias-missing')
    expect(codes(p, 'd')).toContain('alias-type-mismatch')
    expect(codes(p, 'e')).toEqual([])
  })

  it('does not call a chain that only reaches a loop circular for the entry token', () => {
    const p = makeProject({
      tokens: [
        tok('x', 'semantic', { category: 'color', state: 'idle' }, { value: { kind: 'alias', tokenId: 'a' } }),
        tok('a', 'semantic', { category: 'color', variant: 'primary' }, { value: { kind: 'alias', tokenId: 'b' } }),
        tok('b', 'semantic', { category: 'color', variant: 'secondary' }, { value: { kind: 'alias', tokenId: 'a' } }),
      ],
    })
    expect(codes(p, 'x')).not.toContain('alias-circular')
  })

  it('blocks references inside composites that match no token', () => {
    const p = makeProject({
      tokens: [
        tok('a', 'semantic', { category: 'border' }, {
          value: { kind: 'literal', value: { color: '{color.nope}', width: '{placeholder.dimension}', style: 'solid' } },
        }),
      ],
    })
    expect(codes(p, 'a').filter((c) => c === 'reference-missing')).toHaveLength(1)
  })

  it('checks references inside composites by token ID', () => {
    const p = makeProject({
      tokens: [
        tok('c', 'base', { category: 'color', ramp: 'orange', step: '100' }, { value: { kind: 'literal', value: srgb(1, 0, 0) } }),
        tok('a', 'semantic', { category: 'border' }, { value: { kind: 'literal', value: { color: '{@c}', width: '{@gone}', style: 'solid' } } }),
        tok('b', 'semantic', { category: 'space', state: 'idle' }, { type: 'border', value: { kind: 'literal', value: { color: '{@b}', width: px(1), style: 'solid' } } }),
      ],
    })
    expect(analyze(p).issues.filter((i) => i.tokenId === 'a').map((i) => i.message)).toEqual([
      'A reference points to a token that no longer exists',
    ])
    expect(codes(p, 'b')).toContain('reference-missing')
  })

  it('blocks a reference inside a composite that points at a token of the wrong type', () => {
    const p = makeProject({
      tokens: [
        tok('size', 'semantic', { category: 'space', variant: 'small' }, { value: { kind: 'literal', value: px(4) } }),
        tok('red', 'base', { category: 'color', ramp: 'orange', step: '100' }, { value: { kind: 'literal', value: srgb(1, 0, 0) } }),
        tok('a', 'semantic', { category: 'border', variant: 'primary' }, {
          value: { kind: 'literal', value: { color: '{@size}', width: '{@size}', style: 'solid' } },
        }),
        tok('b', 'semantic', { category: 'border', variant: 'secondary' }, {
          value: { kind: 'literal', value: { color: '{@red}', width: '{placeholder.color}', style: 'solid' } },
        }),
      ],
    })
    const issues = analyze(p).issues.filter((i) => i.code === 'alias-type-mismatch')
    expect(issues.map((i) => [i.tokenId, i.message])).toEqual([
      ['a', 'color needs a color, but space-small is a dimension token'],
      ['b', 'width needs a dimension, but {placeholder.color} is a color placeholder'],
    ])
    expect(issues[0]!.relatedTokenIds).toEqual(['size'])
    expect(analyze(p).canExport).toBe(false)
  })

  it('blocks loops through references inside composites', () => {
    const p = makeProject({
      tokens: [
        // a → b → c → a, through shadow references and an alias.
        tok('a', 'semantic', { category: 'border', variant: 'primary' }, {
          type: 'shadow',
          value: { kind: 'literal', value: ['{@b}'] },
        }),
        tok('b', 'semantic', { category: 'border', variant: 'secondary' }, {
          type: 'shadow',
          value: { kind: 'literal', value: ['{@c}'] },
        }),
        tok('c', 'semantic', { category: 'border', state: 'idle' }, { type: 'shadow', value: { kind: 'alias', tokenId: 'a' } }),
        // Leads into the loop but isn't part of it.
        tok('d', 'semantic', { category: 'border', state: 'hover' }, { type: 'shadow', value: { kind: 'literal', value: ['{@a}'] } }),
      ],
    })
    const loops = analyze(p).issues.filter((i) => i.code === 'alias-circular')
    expect(loops.map((i) => i.tokenId).sort()).toEqual(['a', 'b', 'c'])
    expect(loops[0]!.message).toBe('References loop back to this token')
    expect(codes(p, 'd')).not.toContain('alias-circular')
  })

  it('names list positions in words in a type mismatch', () => {
    const p = makeProject({
      tokens: [
        tok('red', 'base', { category: 'color', ramp: 'orange', step: '100' }, { value: { kind: 'literal', value: srgb(1, 0, 0) } }),
        tok('a', 'semantic', { category: 'border' }, {
          type: 'shadow',
          value: { kind: 'literal', value: [{ color: srgb(0, 0, 0), offsetX: '{@red}', offsetY: px(0), blur: px(0), spread: px(0) }, '{@red}'] },
        }),
      ],
    })
    expect(analyze(p).issues.filter((i) => i.code === 'alias-type-mismatch').map((i) => i.message)).toEqual([
      'layer 1 offsetX needs a dimension, but color-orange-100 is a color token',
      'layer 2 needs a shadow, but color-orange-100 is a color token',
    ])
  })

  it('blocks a reference inside a font list, which nothing could check', () => {
    const typography = { fontFamily: ['{@gone}', 'sans-serif'], fontSize: px(16), fontWeight: 400, letterSpacing: px(0), lineHeight: 1.5 }
    const p = makeProject({
      tokens: [
        tok('a', 'semantic', { category: 'space' }, { type: 'typography', value: { kind: 'literal', value: typography } }),
        tok('b', 'semantic', { category: 'color' }, { type: 'fontFamily', value: { kind: 'literal', value: ['{@a}'] } }),
      ],
    })
    expect(codes(p, 'a')).toContain('invalid-value')
    expect(codes(p, 'b')).toContain('invalid-value')
    expect(analyze(p).canExport).toBe(false)
  })

  it('finds a loop at the end of a very long alias chain without overflowing', () => {
    // t0 → t1 → … → t49999 → t49998: a long chain into a loop of two.
    const n = 50_000
    const tokens = Array.from({ length: n }, (_, i) =>
      tok(`t${i}`, 'semantic', { category: 'color', variant: `v${i}` }, {
        value: { kind: 'alias', tokenId: i === n - 1 ? `t${n - 2}` : `t${i + 1}` },
      }),
    )
    const loops = analyze(makeProject({ tokens })).issues.filter((i) => i.code === 'alias-circular')
    expect(loops.map((i) => i.tokenId).sort()).toEqual([`t${n - 2}`, `t${n - 1}`])
  })

  it('reports a composite that refers to itself once, not as a loop too', () => {
    const p = makeProject({
      tokens: [tok('a', 'semantic', { category: 'border' }, { type: 'shadow', value: { kind: 'literal', value: ['{@a}'] } })],
    })
    expect(codes(p, 'a')).toEqual(['reference-missing'])
  })

  it('still blocks an alias that points at itself', () => {
    const p = makeProject({
      tokens: [tok('a', 'semantic', { category: 'color' }, { value: { kind: 'alias', tokenId: 'a' } })],
    })
    expect(codes(p, 'a')).toContain('alias-circular')
  })

  it('blocks a token that is also a group in nested JSON, but not in flat', () => {
    const p = makeProject({
      tokens: [
        tok('a', 'semantic', { category: 'color', variant: 'primary' }),
        tok('b', 'semantic', { category: 'color', variant: 'primary', state: 'hover' }),
      ],
    })
    expect(codes(p, 'a')).toContain('path-conflict')
    expect(codes(p, undefined, { structure: 'flat', includeToolData: true })).not.toContain('path-conflict')

    // The fix the plan suggests: add a word such as "idle".
    p.tokens[0] = tok('a', 'semantic', { category: 'color', variant: 'primary', state: 'idle' })
    expect(codes(p)).not.toContain('path-conflict')
  })

  it('counts placeholders', () => {
    const p = makeProject({
      tokens: [tok('a', 'semantic', { category: 'color', state: 'idle' }), tok('b', 'semantic', { category: 'space' })],
    })
    expect(analyze(p).placeholderCount).toBe(2)
  })
})

describe('export', () => {
  it("matches the plan's example", () => {
    const p = makeProject({
      tokens: [tok('a', 'semantic', semantic, { description: 'Primary background on hover' })],
    })
    const r = exportTokens(p)
    expect(r.ok).toBe(true)
    if (!r.ok) return
    expect(r.json).toEqual({
      color: {
        fill: {
          primary: {
            bg: {
              hover: {
                $type: 'color',
                $value: '{placeholder.color}',
                $description: 'Primary background on hover',
                $extensions: {
                  'com.example.token-tool': {
                    layer: 'semantic',
                    columns: { category: 'color', property: 'fill', variant: 'primary', surface: 'bg', state: 'hover' },
                    status: 'draft',
                  },
                },
              },
            },
          },
        },
      },
      placeholder: {
        color: { $type: 'color', $value: { colorSpace: 'srgb', components: [1, 0, 1], hex: '#ff00ff' } },
      },
    })
    expect(r.exportedNames).toEqual({ a: 'color-fill-primary-bg-hover' })
  })

  it('writes aliases, deprecation and other tools’ extensions; leaves our data out of a clean export', () => {
    const p = makeProject({
      tokens: [
        tok('base', 'base', { category: 'color', ramp: 'orange', step: '100' }, {
          value: { kind: 'literal', value: srgb(1, 0.5, 0) },
          otherExtensions: { 'com.figma': { scopes: ['ALL_FILLS'] } },
        }),
        tok('sem', 'semantic', { category: 'color', variant: 'primary' }, {
          value: { kind: 'alias', tokenId: 'base' },
          deprecated: 'Use color-primary-idle',
        }),
      ],
    })
    const r = exportTokens(p, { includeToolData: false })
    if (!r.ok) throw new Error('expected export')
    expect(r.json).toEqual({
      color: {
        orange: {
          '100': { $type: 'color', $value: srgb(1, 0.5, 0), $extensions: { 'com.figma': { scopes: ['ALL_FILLS'] } } },
        },
        primary: { $type: 'color', $value: '{color.orange.100}', $deprecated: 'Use color-primary-idle' },
      },
    })
  })

  it('exports flat names with flat references', () => {
    const p = makeProject({
      namespace: 'ds',
      tokens: [
        tok('a', 'semantic', { category: 'color', variant: 'primary' }),
        tok('b', 'semantic', { category: 'color', variant: 'primary', state: 'hover' }, { value: { kind: 'alias', tokenId: 'a' } }),
      ],
    })
    const r = exportTokens(p, { structure: 'flat', includeToolData: false })
    if (!r.ok) throw new Error('expected export')
    expect(r.json).toEqual({
      'ds-color-primary': { $type: 'color', $value: '{placeholder-color}' },
      'ds-color-primary-hover': { $type: 'color', $value: '{ds-color-primary}' },
      'placeholder-color': { $type: 'color', $value: { colorSpace: 'srgb', components: [1, 0, 1], hex: '#ff00ff' } },
    })
  })

  it('writes a token that is also a group as $root when asked, with aliases following it', () => {
    const p = makeProject({
      tokens: [
        tok('a', 'semantic', { category: 'color', variant: 'primary' }, { value: { kind: 'literal', value: srgb(0, 0, 1) } }),
        tok('b', 'semantic', { category: 'color', variant: 'primary', state: 'hover' }, { value: { kind: 'alias', tokenId: 'a' } }),
      ],
    })
    expect(exportTokens(p).ok).toBe(false)
    const r = exportTokens(p, { includeToolData: false, rootTokens: true })
    if (!r.ok) throw new Error('expected export')
    expect(r.json).toEqual({
      color: {
        primary: {
          $root: { $type: 'color', $value: srgb(0, 0, 1) },
          hover: { $type: 'color', $value: '{color.primary.$root}' },
        },
      },
    })
  })

  it('reports a token with several children as one path conflict', () => {
    const p = makeProject({
      tokens: [
        tok('a', 'semantic', { category: 'color', variant: 'primary' }),
        tok('b', 'semantic', { category: 'color', variant: 'primary', state: 'hover' }),
        tok('c', 'semantic', { category: 'color', variant: 'primary', state: 'idle' }),
      ],
    })
    const conflicts = analyze(p).issues.filter((i) => i.code === 'path-conflict')
    expect(conflicts).toHaveLength(1)
    expect(conflicts[0]!.relatedTokenIds).toEqual(['b', 'c'])
  })

  it('writes references inside composites as paths for the chosen structure and namespace', () => {
    const p = makeProject({
      namespace: 'ds',
      tokens: [
        tok('c', 'base', { category: 'color', ramp: 'orange', step: '100' }, { value: { kind: 'literal', value: srgb(1, 0, 0) } }),
        tok('a', 'semantic', { category: 'border' }, {
          value: { kind: 'literal', value: { color: '{@c}', width: '{placeholder.dimension}', style: 'solid' } },
        }),
      ],
    })
    const nested = exportTokens(p, { includeToolData: false })
    const flat = exportTokens(p, { structure: 'flat', includeToolData: false })
    if (!nested.ok || !flat.ok) throw new Error('expected export')
    expect((nested.json.ds as any).border.$value).toEqual({ color: '{ds.color.orange.100}', width: '{placeholder.dimension}', style: 'solid' })
    expect((nested.json.placeholder as any).dimension.$type).toBe('dimension')
    expect((flat.json['ds-border'] as any).$value).toEqual({ color: '{ds-color-orange-100}', width: '{placeholder-dimension}', style: 'solid' })
  })

  it('only includes placeholder types in use', () => {
    const p = makeProject({ tokens: [tok('a', 'semantic', { category: 'space' })] })
    const r = exportTokens(p)
    if (!r.ok) throw new Error('expected export')
    expect(Object.keys(r.json.placeholder as object)).toEqual(['dimension'])
  })

  it('refuses to export when something blocks', () => {
    const p = makeProject({ tokens: [tok('a', 'semantic', { property: 'fill' })] })
    const r = exportTokens(p)
    expect(r.ok).toBe(false)
    expect(r.analysis.issues.map((i) => i.code)).toContain<IssueCode>('no-type')
  })
})

describe('rename list', () => {
  it('lists names that changed since the last export', () => {
    const p = makeProject({
      tokens: [tok('a', 'semantic', semantic), tok('b', 'semantic', { category: 'space' })],
      lastExportedNames: { a: 'color-fill-primary-bg-hover', b: 'space' },
    })
    p.columns.find((c) => c.id === 'surface')!.words[0]!.text = 'background'
    expect(renameList(p)).toEqual([
      { tokenId: 'a', oldName: 'color-fill-primary-bg-hover', newName: 'color-fill-primary-background-hover' },
    ])
  })
})
