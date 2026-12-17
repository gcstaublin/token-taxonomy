import { describe, expect, it } from 'vitest'
import {
  addLayer,
  addWord,
  allowWordInLayer,
  analyze,
  copyLayer,
  matchNames,
  parseProject,
  removeLayer,
  serializeProject,
  setCellText,
  setWordLayers,
  wordsForLayer,
  type Project,
} from './index'
import { makeProject, tok, wordId } from './fixtures'

// The fixture's variant column (primary, secondary) is used by semantic and component, not base.
const primary = wordId('variant', 'primary')
const column = (p: Project, id = 'variant') => p.columns.find((c) => c.id === id)!
const word = (p: Project, id = primary) => p.columns.flatMap((c) => c.words).find((w) => w.id === id)!
const offered = (p: Project, layerId: string) => wordsForLayer(column(p), layerId).map((w) => w.text)
const misplaced = (p: Project) => analyze(p).issues.filter((i) => i.code === 'word-not-in-layer')
const limited = (overrides: Partial<Project> = {}) => setWordLayers(makeProject(overrides), 'variant', primary, ['component'])

describe('limiting a word to layers', () => {
  it('leaves words open to every layer by default, including new ones', () => {
    const { project } = addWord(makeProject(), 'variant', 'error')
    expect(offered(project, 'semantic')).toEqual(['primary', 'secondary', 'error'])
    expect(offered(project, 'component')).toEqual(['primary', 'secondary', 'error'])
    expect(column(project).words.every((w) => !('layerIds' in w))).toBe(true)
  })

  it('offers a limited word only in its layers', () => {
    expect(offered(limited(), 'semantic')).toEqual(['secondary'])
    expect(offered(limited(), 'component')).toEqual(['primary', 'secondary'])
  })

  it('flags a limited word used elsewhere, without blocking or changing the token', () => {
    const p = limited({ tokens: [tok('a', 'semantic', { category: 'color', variant: 'primary' }), tok('b', 'component', { category: 'color', variant: 'primary' })] })
    const issues = misplaced(p)
    expect(issues).toHaveLength(1)
    expect(issues[0]).toMatchObject({ tokenId: 'a', columnId: 'variant', severity: 'flag' })
    expect(issues[0]!.message).toBe('variant word "primary" is limited to component')
    expect(analyze(p).tokens.get('a')!.name).toBe('color-primary')
  })

  it('keeps a typed limited word as that word, so it can be allowed later', () => {
    const p = setCellText(limited({ tokens: [tok('a', 'semantic', { category: 'color' })] }), 'a', 'variant', 'primary')
    expect(p.tokens[0]!.cells.variant).toEqual({ wordId: primary })
    expect(misplaced(p)).toHaveLength(1)
    expect(misplaced(allowWordInLayer(p, 'variant', primary, 'semantic'))).toEqual([])
  })

  it('ignores a limited word in a hidden column', () => {
    const p = limited({ tokens: [tok('a', 'semantic', { category: 'color', variant: 'primary' })] })
    const hidden = { ...p, layers: p.layers.map((l) => ({ ...l, columns: l.columns.map((c) => (c.columnId === 'variant' ? { ...c, hidden: true } : c)) })) }
    expect(misplaced(hidden)).toEqual([])
  })

  it('lifts the limit once every layer using the column is chosen', () => {
    expect(word(limited())).toHaveProperty('layerIds', ['component'])
    expect(word(allowWordInLayer(limited(), 'variant', primary, 'semantic'))).not.toHaveProperty('layerIds')
  })

  it('allows the word in a copy of its layer, but not in an unrelated new one', () => {
    const copy = copyLayer(limited(), 'component', 'component 2')
    expect(offered(copy.project, copy.layerId)).toContain('primary')
    const added = addLayer(limited(), 'other')
    expect(offered(added.project, added.layerId)).not.toContain('primary')
  })

  it('forgets a removed layer, opening a word that was limited to only that one', () => {
    expect(word(removeLayer(limited(), 'component'))).not.toHaveProperty('layerIds')
    const two = setWordLayers(makeProject(), 'category', wordId('category', 'color'), ['base', 'component'])
    expect(word(removeLayer(two, 'component'), wordId('category', 'color'))).toHaveProperty('layerIds', ['base'])
    // Removing the only layer left out leaves nothing to limit.
    expect(word(removeLayer(two, 'semantic'), wordId('category', 'color'))).not.toHaveProperty('layerIds')
    // A layer that never used the column doesn't affect the limit.
    expect(word(removeLayer(limited(), 'base'))).toHaveProperty('layerIds', ['component'])
  })

  it('can be opened again by choosing no layers', () => {
    expect(word(setWordLayers(limited(), 'variant', primary, []))).not.toHaveProperty('layerIds')
  })

  it('survives a project file, and refuses a malformed limit', () => {
    const p = limited()
    expect(parseProject(serializeProject(p))).toEqual({ ok: true, project: p })
    const bad = serializeProject(p).replace(/"layerIds": \[[^\]]*\]/, '"layerIds": "component"')
    expect(parseProject(bad).ok).toBe(false)
  })
})

describe('pasting names with limited words', () => {
  it('still matches a limited word when only its column has it', () => {
    const [m] = matchNames(limited(), 'semantic', ['color-primary'])
    expect(m!.cells.at(-1)).toMatchObject({ columnId: 'variant', kind: 'word', wordId: primary, misplaced: true })
  })

  it('prefers a column that allows the word', () => {
    const both = addWord(limited(), 'state', 'primary').project
    expect(matchNames(both, 'semantic', ['color-primary'])[0]!.cells.at(-1)!.columnId).toBe('state')
    expect(matchNames(both, 'component', ['color-primary'])[0]!.cells.at(-1)!.columnId).toBe('variant')
  })
})
