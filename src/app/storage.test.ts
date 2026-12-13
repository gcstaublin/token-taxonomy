import { describe, expect, it } from 'vitest'
import { blankProject } from '../core'
import { PROJECT_FORMAT_VERSION } from '../core/projectOps'
import { nextWrite, readStoredProject, STORAGE_KEY } from './storage'

const storageWith = (value: string | null) => () => ({ getItem: (k: string) => (k === STORAGE_KEY ? value : null) })

describe('readStoredProject', () => {
  it('reports nothing saved', () => {
    expect(readStoredProject(storageWith(null))).toEqual({ status: 'none' })
  })

  it('reads a saved project', () => {
    const p = blankProject()
    expect(readStoredProject(storageWith(JSON.stringify(p)))).toEqual({ status: 'ok', project: p, text: JSON.stringify(p) })
  })

  it('keeps the text and the reason when the saved project was written by a newer version', () => {
    const text = JSON.stringify({ ...blankProject(), formatVersion: PROJECT_FORMAT_VERSION + 1 })
    const r = readStoredProject(storageWith(text))
    expect(r).toMatchObject({ status: 'unreadable', text })
    expect(r.status === 'unreadable' && r.error).toMatch(/newer version/)
  })

  it('keeps text that is not JSON', () => {
    expect(readStoredProject(storageWith('{oops'))).toMatchObject({ status: 'unreadable', text: '{oops' })
  })

  it('treats storage that refuses reads as empty', () => {
    const refusing = () => ({
      getItem: () => {
        throw new Error('SecurityError')
      },
    })
    expect(readStoredProject(refusing)).toEqual({ status: 'none' })
  })

  it('treats storage the browser blocks entirely as empty', () => {
    // As when site data is blocked: reading window.localStorage itself throws.
    const blocked = () => {
      throw new DOMException('Access is denied for this document.', 'SecurityError')
    }
    expect(readStoredProject(blocked)).toEqual({ status: 'none' })
  })
})

describe('nextWrite', () => {
  const base = { text: 'b', lastSaved: 'a', closed: false, changedElsewhere: false }

  it('writes a changed project', () => {
    expect(nextWrite(base)).toBe('write')
  })

  it('skips text storage already holds', () => {
    expect(nextWrite({ ...base, lastSaved: 'b' })).toBe('same')
  })

  it('writes nothing once another tab has saved, not even after Close', () => {
    expect(nextWrite({ ...base, changedElsewhere: true })).toBe('skip')
    expect(nextWrite({ ...base, text: null, closed: true, changedElsewhere: true })).toBe('skip')
  })

  it('removes the saved project only after Close', () => {
    expect(nextWrite({ ...base, text: null })).toBe('skip')
    expect(nextWrite({ ...base, text: null, closed: true })).toBe('remove')
    expect(nextWrite({ ...base, text: null, lastSaved: null, closed: true })).toBe('same')
  })
})
