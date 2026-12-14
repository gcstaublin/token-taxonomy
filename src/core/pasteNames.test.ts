import { describe, expect, it } from 'vitest'
import {
  analyze,
  applyPaste,
  defaultChoices,
  matchNames,
  parseNameList,
  pastedWords,
  splitName,
  type MatchedCell,
  type NameMatch,
} from './index'
import { makeProject, tok, wordId } from './fixtures'

const cols = (m: NameMatch) => Object.fromEntries(m.cells.map((c: MatchedCell) => [c.columnId, `${c.text}${c.kind === 'word' ? '' : ` (${c.kind})`}`]))
let n = 0
const ids = (prefix: string) => `${prefix}-${++n}`

describe('reading pasted names', () => {
  it('takes one name per line and skips blanks and repeats', () => {
    expect(parseNameList('color-fill-primary\n\n  color-fill-secondary  \ncolor-fill-primary\n')).toEqual(['color-fill-primary', 'color-fill-secondary'])
  })

  it('accepts CSS custom properties, Sass variables, var() and quotes', () => {
    const text = `--color-bg: #fff;\n$space-small: 4px;\nvar(--color-fg)\n"border-width",\n/* a comment */`
    expect(parseNameList(text)).toEqual(['color-bg', 'space-small', 'color-fg', 'border-width'])
  })

  it('drops CSS values before splitting on commas', () => {
    const text = `--font-body: Inter, sans-serif;\n--shadow-sm: 0 1px 2px rgba(0,0,0,.1);\n--ease: cubic-bezier(0.4, 0, 0.2, 1)`
    expect(parseNameList(text)).toEqual(['font-body', 'shadow-sm', 'ease'])
  })

  it('drops a value that carries on to the next line', () => {
    const text = [
      '--font-body: Inter,',
      '  "Helvetica Neue",',
      '  sans-serif;',
      '--shadow-sm: 0 1px 2px rgba(',
      '  0, 0, 0, .1',
      ');',
      '--color-bg:',
      '  #fff;',
      '--color-fg: #000',
      '--space-sm: 4px',
    ].join('\n')
    expect(parseNameList(text)).toEqual(['font-body', 'shadow-sm', 'color-bg', 'color-fg', 'space-sm'])
  })

  it('reads a :root block, and several declarations on one line', () => {
    expect(parseNameList(':root {\n  --color-bg: #fff; --color-fg: #000;\n}')).toEqual(['color-bg', 'color-fg'])
  })

  it('ends a value left open at the next declaration', () => {
    expect(parseNameList('--grid: repeat(\n--color-bg: #fff\n$space-sm:\n@radius-sm: 2px')).toEqual(['grid', 'color-bg', 'space-sm', 'radius-sm'])
  })

  it('leaves out comments over several lines, and var() fallbacks', () => {
    const text = '/*\n  Brand colours, from Figma\n*/\n--color-bg: #fff; /* main, light */\nvar(--color-fg, #000), var(--space-sm)'
    expect(parseNameList(text)).toEqual(['color-bg', 'color-fg', 'space-sm'])
  })

  it('splits on any kind of line break', () => {
    expect(parseNameList('color-bg\rcolor-fg\r\nspace-sm')).toEqual(['color-bg', 'color-fg', 'space-sm'])
  })

  it('still splits a plain list on commas and semicolons', () => {
    expect(parseNameList('color-bg, color-fg; space-sm,space-lg')).toEqual(['color-bg', 'color-fg', 'space-sm', 'space-lg'])
  })

  it('splits names on dashes, dots, slashes, underscores and spaces', () => {
    expect(splitName('color.fill/primary_bg idle')).toEqual(['color', 'fill', 'primary', 'bg', 'idle'])
  })
})

describe('matching names to a layer', () => {
  it('matches known words to the columns in order', () => {
    const [m] = matchNames(makeProject(), 'semantic', ['color-fill-primary-bg-hover'])
    expect(cols(m!)).toEqual({ category: 'color', property: 'fill', variant: 'primary', surface: 'bg', state: 'hover' })
    expect(m!.name).toBe('color-fill-primary-bg-hover')
    expect(m!.unclear).toEqual({})
  })

  it('leaves out optional columns a name skips', () => {
    const [m] = matchNames(makeProject(), 'semantic', ['color-primary-hover'])
    expect(cols(m!)).toEqual({ category: 'color', variant: 'primary', state: 'hover' })
  })

  it('prefers the longest known word', () => {
    const p = makeProject()
    p.columns.find((c) => c.id === 'variant')!.words.push({ id: 'variant:extra-small', text: 'extra-small' })
    p.columns.find((c) => c.id === 'property')!.words.push({ id: 'property:extra', text: 'extra' })
    const [m] = matchNames(p, 'semantic', ['space-extra-small'])
    expect(cols(m!)).toEqual({ category: 'space', variant: 'extra-small' })
  })

  it('matches words whatever their case, and uses the taxonomy spelling', () => {
    const [m] = matchNames(makeProject(), 'semantic', ['Color/Fill/Primary'])
    expect(m!.name).toBe('color-fill-primary')
  })

  it('puts an unknown word in the only column it fits', () => {
    const [m] = matchNames(makeProject(), 'semantic', ['color-fill-tertiary-bg-idle'])
    expect(cols(m!)).toEqual({ category: 'color', property: 'fill', variant: 'tertiary (unknown)', surface: 'bg', state: 'idle' })
    expect(m!.unclear).toEqual({})
  })

  it('marks an unknown word unclear when it could go in more than one column', () => {
    const [m] = matchNames(makeProject(), 'semantic', ['color-fill-tertiary-idle'])
    expect(m!.unclear).toEqual({ tertiary: ['variant', 'surface'] })
  })

  it('drops words that have no column left, and says so', () => {
    const [m] = matchNames(makeProject(), 'base', ['color-orange-100-extra'])
    expect(m!.dropped).toEqual(['extra'])
    expect(m!.name).toBe('color-orange-100')
  })

  it('reports names that already exist or repeat', () => {
    const p = makeProject({ tokens: [tok('a', 'semantic', { category: 'color', variant: 'primary' })] })
    const [a, b, c] = matchNames(p, 'semantic', ['color-primary', 'color-secondary', 'color.secondary'])
    expect([a!.exists, b!.exists, b!.duplicate, c!.duplicate]).toEqual([true, false, false, true])
  })

  it('strips the namespace and a layer name that is part of names', () => {
    const p = makeProject({ namespace: 'ds' })
    p.layers.find((l) => l.id === 'semantic')!.includeInName = true
    const [m] = matchNames(p, 'semantic', ['ds-semantic-color-fill'])
    expect(cols(m!)).toEqual({ category: 'color', property: 'fill' })
    expect(m!.name).toBe('ds-semantic-color-fill')
  })
})

describe('choices about unknown words', () => {
  const names = ['color-fill-tertiary-bg-idle', 'color-fill-tertiary-bg-hover', 'color-quaternary']

  it('lists each unknown word once, with how many names use it', () => {
    const words = pastedWords(matchNames(makeProject(), 'semantic', names))
    expect(words.map((w) => [w.text, w.count, w.columnId])).toEqual([
      ['tertiary', 2, 'variant'],
      ['quaternary', 1, 'property'],
    ])
    expect(words[1]!.options).toEqual(['property', 'variant', 'surface', 'state'])
  })

  it('a column choice moves the word in every name', () => {
    const p = makeProject()
    const choices = { ...defaultChoices(pastedWords(matchNames(p, 'semantic', names))), quaternary: { action: 'add' as const, columnId: 'variant' } }
    const [a, , c] = matchNames(p, 'semantic', names, choices)
    expect(cols(a!).variant).toBe('tertiary (add)')
    expect(cols(c!)).toEqual({ category: 'color', variant: 'quaternary (add)' })
  })

  it('replacing a word uses the existing word in every name', () => {
    const choices = { tertiary: { action: 'replace' as const, columnId: 'variant', wordId: wordId('variant', 'secondary') } }
    const [a] = matchNames(makeProject(), 'semantic', names, choices)
    expect(a!.name).toBe('color-fill-secondary-bg-idle')
    expect(a!.cells.find((c) => c.columnId === 'variant')).toMatchObject({ kind: 'replace', pasted: 'tertiary', wordId: wordId('variant', 'secondary') })
  })
})

describe('adding pasted tokens', () => {
  it('adds new words to the taxonomy and draft tokens at the end of the layer', () => {
    const p0 = makeProject({ tokens: [tok('s1', 'semantic', { category: 'color' }), tok('b1', 'base', { category: 'color' })] })
    const names = ['color-fill-tertiary-bg-idle', 'color-fill-tertiary-bg-hover']
    const matches = matchNames(p0, 'semantic', names, defaultChoices(pastedWords(matchNames(p0, 'semantic', names))))
    const { project: p, tokenIds } = applyPaste(p0, 'semantic', matches, ids)
    expect(p.tokens.map((t) => t.id)).toEqual(['s1', ...tokenIds, 'b1'])
    expect(p.columns.find((c) => c.id === 'variant')!.words.filter((w) => w.text === 'tertiary')).toHaveLength(1)
    const a = analyze(p)
    expect(tokenIds.map((id) => a.tokens.get(id)!.name)).toEqual(names)
    expect(tokenIds.map((id) => a.tokens.get(id)!.type.type)).toEqual(['color', 'color'])
    expect(a.issues.filter((i) => tokenIds.includes(i.tokenId) && i.code === 'unknown-word')).toEqual([])
    expect(p.tokens.find((t) => t.id === tokenIds[0])).toMatchObject({ status: 'draft', values: {} })
  })

  it('adds a new word pasted in two cases once, spelled as it first appears', () => {
    const p0 = makeProject()
    const names = ['color-fill-Tertiary-bg-idle', 'color-fill-tertiary-bg-hover']
    const matches = matchNames(p0, 'semantic', names, defaultChoices(pastedWords(matchNames(p0, 'semantic', names))))
    // The review shows the names as they'll be added.
    expect(matches.map((m) => m.name)).toEqual(['color-fill-Tertiary-bg-idle', 'color-fill-Tertiary-bg-hover'])
    const { project: p, tokenIds } = applyPaste(p0, 'semantic', matches, ids)
    const added = p.columns.find((c) => c.id === 'variant')!.words.filter((w) => w.text.toLowerCase() === 'tertiary')
    expect(added.map((w) => w.text)).toEqual(['Tertiary'])
    expect(tokenIds.map((id) => p.tokens.find((t) => t.id === id)!.cells.variant)).toEqual([{ wordId: added[0]!.id }, { wordId: added[0]!.id }])
    expect(analyze(p).issues.filter((i) => tokenIds.includes(i.tokenId) && (i.code === 'case-collision' || i.code === 'unknown-word'))).toEqual([])
  })

  it('keeps a word flagged when asked, without adding it', () => {
    const p0 = makeProject()
    const matches = matchNames(p0, 'semantic', ['color-tertiary'], { tertiary: { action: 'flag', columnId: 'variant' } })
    const { project: p, tokenIds } = applyPaste(p0, 'semantic', matches, ids)
    expect(p.tokens.find((t) => t.id === tokenIds[0])!.cells.variant).toEqual({ unknown: 'tertiary' })
    expect(p.columns.find((c) => c.id === 'variant')!.words.some((w) => w.text === 'tertiary')).toBe(false)
  })
})
