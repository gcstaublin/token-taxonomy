import { describe, expect, it } from 'vitest'
import { decodeReferences, encodeReferences, placeholderInFile, referencedIds, referencedPlaceholder } from './references'

describe('composite references', () => {
  const ids: Record<string, string> = { 'color-red': 't1', 'space-sm': 't2' }
  const names: Record<string, string> = { t1: 'color-red', t2: 'space-sm' }

  it('round-trips names through IDs, deep inside arrays and objects', () => {
    const typed = [{ color: '{color-red}', offsetX: '{space-sm}', offsetY: { value: 1, unit: 'px' } }]
    const stored = encodeReferences(typed, (n) => ids[n])
    expect(stored).toEqual([{ color: '{@t1}', offsetX: '{@t2}', offsetY: { value: 1, unit: 'px' } }])
    expect(decodeReferences(stored, (id) => names[id])).toEqual(typed)
  })

  it('leaves unknown names and placeholders as text', () => {
    expect(encodeReferences({ a: '{nope}', b: '{placeholder.color}', c: 'plain' }, (n) => ids[n])).toEqual({
      a: '{nope}',
      b: '{placeholder.color}',
      c: 'plain',
    })
  })

  it('shows a missing target plainly', () => {
    expect(decodeReferences('{@gone}', () => undefined)).toBe('{missing token gone}')
  })

  it('recognizes placeholder references', () => {
    expect(referencedPlaceholder('placeholder.color')).toBe('color')
    expect(referencedPlaceholder('placeholder.nope')).toBeUndefined()
    expect(referencedPlaceholder('placeholder.color.x')).toBeUndefined()
  })

  it('recognizes placeholder references in a file in either structure', () => {
    expect(placeholderInFile('placeholder.color')).toBe('color')
    expect(placeholderInFile('placeholder-fontFamily')).toBe('fontFamily')
    expect(placeholderInFile('placeholder-nope')).toBeUndefined()
    expect(placeholderInFile('placeholderish-color')).toBeUndefined()
  })
})

describe('referencedIds', () => {
  it('lists the tokens a value refers to, leaving out names and placeholders', () => {
    expect(referencedIds({ color: '{@a}', width: '{@b}', style: 'solid', other: '{placeholder.color}', typed: '{color-red}' })).toEqual(['a', 'b'])
    expect(referencedIds({ colorSpace: 'srgb', components: [1, 0, 0] })).toEqual([])
  })
})
