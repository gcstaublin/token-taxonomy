import { describe, expect, it } from 'vitest'
import { keepShown, toggleRows } from './selection'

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

describe('toggleRows', () => {
  const rows = ['a', 'b', 'c', 'd', 'e']

  it('toggles one row without Shift, even with an anchor', () => {
    expect(toggleRows(new Set(['b']), rows, 'b', 'e', true, false)).toEqual(new Set(['b', 'e']))
  })

  it('checks the range from the anchor with Shift, in either direction', () => {
    expect(toggleRows(new Set(), rows, 'b', 'd', true, true)).toEqual(new Set(['b', 'c', 'd']))
    expect(toggleRows(new Set(), rows, 'd', 'b', true, true)).toEqual(new Set(['b', 'c', 'd']))
  })

  it('unchecks a range with Shift', () => {
    expect(toggleRows(new Set(rows), rows, 'a', 'c', false, true)).toEqual(new Set(['d', 'e']))
  })

  it('toggles just the row when the anchor is missing or hidden', () => {
    expect(toggleRows(new Set(), rows, undefined, 'c', true, true)).toEqual(new Set(['c']))
    expect(toggleRows(new Set(), rows, 'gone', 'c', true, true)).toEqual(new Set(['c']))
  })
})
