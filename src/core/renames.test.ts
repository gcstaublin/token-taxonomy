import { describe, expect, it } from 'vitest'
import { moveLayerColumn, previewRenames, removeLayerColumn, renameListJson, renameWord, setValue, updateLayerColumn } from './index'
import { makeProject, tok, wordId } from './fixtures'

const approved = { status: 'approved' as const }

describe('previewRenames', () => {
  const p = makeProject({
    tokens: [
      tok('a', 'base', { category: 'color', ramp: 'orange', step: '100' }, approved),
      tok('b', 'base', { category: 'color', ramp: 'orange', step: '200' }),
      tok('c', 'semantic', { category: 'color', property: 'fill', variant: 'primary' }, approved),
    ],
  })

  it('lists approved tokens a word rename would change, and skips drafts', () => {
    const next = renameWord(p, 'ramp', wordId('ramp', 'orange'), 'amber')
    expect(previewRenames(p, next)).toEqual({
      renames: [{ tokenId: 'a', layerId: 'base', oldName: 'color-orange-100', newName: 'color-amber-100' }],
      duplicates: [],
    })
  })

  it('covers reordering, hiding and removing a column in use', () => {
    const reordered = moveLayerColumn(p, 'base', 'step', -1)
    expect(previewRenames(p, reordered).renames.map((r) => r.newName)).toEqual(['color-100-orange'])
    const hidden = updateLayerColumn(p, 'semantic', 'variant', { hidden: true })
    expect(previewRenames(p, hidden).renames.map((r) => r.newName)).toEqual(['color-fill'])
    const removed = removeLayerColumn(p, 'base', 'ramp')
    expect(previewRenames(p, removed).renames.map((r) => r.newName)).toEqual(['color-100'])
  })

  it('reports names the change would duplicate, drafts included', () => {
    const removed = removeLayerColumn(p, 'base', 'step')
    expect(previewRenames(p, removed).duplicates).toEqual([{ name: 'color-orange', tokenIds: ['a', 'b'] }])
  })

  it('finds nothing when names stay the same', () => {
    const next = setValue(p, 'a', { kind: 'placeholder' })
    expect(previewRenames(p, next)).toEqual({ renames: [], duplicates: [] })
  })
})

describe('renameListJson', () => {
  it('maps each old name to its new name', () => {
    expect(JSON.parse(renameListJson([{ oldName: 'color-orange-100', newName: 'color-amber-100' }]))).toEqual({ 'color-orange-100': 'color-amber-100' })
  })
})
