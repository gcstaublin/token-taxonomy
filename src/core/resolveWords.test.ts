import { describe, expect, it } from 'vitest'
import { analyze, moveUnknownWord, replaceUnknownWord, unknownWordUsers } from './index'
import { makeProject, tok, wordId } from './fixtures'

const project = () =>
  makeProject({
    tokens: [
      tok('a', 'semantic', { category: 'color', property: 'fill', variant: 'tertiary', state: 'pressed' }),
      tok('b', 'semantic', { category: 'color', variant: 'tertiary', surface: 'bg' }),
      tok('c', 'semantic', { category: 'color', variant: 'primary', state: 'idle' }),
      tok('d', 'semantic', { category: 'color', property: 'fill', variant: 'bg' }),
    ],
  })

describe('resolving unknown words', () => {
  it('finds every token using an unknown word in a column', () => {
    expect(unknownWordUsers(project(), 'variant', 'tertiary').map((t) => t.id)).toEqual(['a', 'b'])
    expect(unknownWordUsers(project(), 'state', 'tertiary')).toEqual([])
  })

  it('replaces an unknown word with an existing word everywhere', () => {
    const p = replaceUnknownWord(project(), 'variant', 'tertiary', wordId('variant', 'secondary'))
    expect(p.tokens.find((t) => t.id === 'a')!.cells.variant).toEqual({ wordId: wordId('variant', 'secondary') })
    expect(p.tokens.find((t) => t.id === 'b')!.cells.variant).toEqual({ wordId: wordId('variant', 'secondary') })
    expect(analyze(p).issues.filter((i) => i.code === 'unknown-word' && i.columnId === 'variant' && i.tokenId !== 'd')).toEqual([])
  })

  it('moves an unknown word to another column, as a known word when the column has it', () => {
    const { project: p, moved, skipped } = moveUnknownWord(project(), 'variant', 'surface', 'bg')
    expect([moved, skipped]).toEqual([1, 0])
    const d = p.tokens.find((t) => t.id === 'd')!
    expect(d.cells.variant).toBeUndefined()
    expect(d.cells.surface).toEqual({ wordId: wordId('surface', 'bg') })
  })

  it('leaves tokens alone when their layer has no such column', () => {
    const p0 = makeProject({
      tokens: [
        tok('base1', 'base', { category: 'orange', ramp: 'orange', step: '100' }),
        tok('sem1', 'semantic', { category: 'orange', property: 'fill' }),
      ],
    })
    const { project: p, moved, skipped } = moveUnknownWord(p0, 'category', 'surface', 'orange')
    expect([moved, skipped]).toEqual([1, 1])
    const base1 = p.tokens.find((t) => t.id === 'base1')!
    expect(base1.cells.category).toEqual({ unknown: 'orange' })
    expect(base1.cells.surface).toBeUndefined()
    expect(analyze(p).tokens.get('base1')!.name).toBe('orange-orange-100')
    expect(p.tokens.find((t) => t.id === 'sem1')!.cells.surface).toEqual({ unknown: 'orange' })
  })

  it('skips tokens whose target column is already filled', () => {
    const { project: p, moved, skipped } = moveUnknownWord(project(), 'variant', 'surface', 'tertiary')
    expect([moved, skipped]).toEqual([1, 1])
    expect(p.tokens.find((t) => t.id === 'a')!.cells.surface).toEqual({ unknown: 'tertiary' })
    expect(p.tokens.find((t) => t.id === 'b')!.cells.variant).toEqual({ unknown: 'tertiary' })
  })
})
