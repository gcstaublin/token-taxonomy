import { describe, expect, it } from 'vitest'
import { blankProject, createHistory } from '../core'
import { reducer, type State } from './store'

const open: State = { history: createHistory(blankProject()), closed: false, changedElsewhere: false }
const none: State = { history: null, closed: false, changedElsewhere: false }

describe('another tab saving', () => {
  it('stops this tab saving while it has a project open', () => {
    expect(reducer(open, { type: 'changedElsewhere' }).changedElsewhere).toBe(true)
  })

  it('is ignored on the start screen, where there is no work to protect', () => {
    expect(reducer(none, { type: 'changedElsewhere' })).toBe(none)
  })

  it('stays set through edits and loads in this tab', () => {
    let s = reducer(open, { type: 'changedElsewhere' })
    s = reducer(s, { type: 'change', label: 'Rename', fn: (p) => ({ ...p, name: 'x' }) })
    s = reducer(s, { type: 'load', project: blankProject(), label: 'Start blank' })
    expect(s.changedElsewhere).toBe(true)
  })

  it('makes Close leave the saved project alone, then lets this tab save again', () => {
    const s = reducer(reducer(open, { type: 'changedElsewhere' }), { type: 'close' })
    expect(s).toEqual({ history: null, closed: false, changedElsewhere: false })
  })

  it('leaves an ordinary Close removing the saved project', () => {
    expect(reducer(open, { type: 'close' })).toEqual({ history: null, closed: true, changedElsewhere: false })
  })

  it('ends a Close done here, so this tab never removes what the other tab saved', () => {
    const closedHere = reducer(open, { type: 'close' })
    expect(reducer(closedHere, { type: 'changedElsewhere' })).toEqual(none)
  })
})
