import { describe, expect, it } from 'vitest'
import { keepShown } from './selection'

describe('keepShown', () => {
  it('drops checked rows that are no longer on show', () => {
    expect(keepShown(new Set(['a', 'b', 'c']), new Set(['a', 'c', 'd']))).toEqual(new Set(['a', 'c']))
  })

  it('returns the same set when every checked row is on show', () => {
    const checked = new Set(['a', 'b'])
    expect(keepShown(checked, new Set(['a', 'b', 'c']))).toBe(checked)
  })

  it('empties the selection when nothing is on show', () => {
    expect(keepShown(new Set(['a']), new Set())).toEqual(new Set())
  })
})
