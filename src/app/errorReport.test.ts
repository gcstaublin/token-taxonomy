import { describe, expect, it } from 'vitest'
import { blankProject } from '../core'
import { errorDetails, explainError, rememberedProject, rememberProject } from './errorReport'

describe('explainError', () => {
  it('explains blocked storage in plain words', () => {
    const e = new DOMException('The operation is insecure.', 'SecurityError')
    expect(explainError(e).title).toBe('This browser is probably blocking storage for this site.')
  })

  it('explains full storage', () => {
    const e = new DOMException('Quota exceeded', 'QuotaExceededError')
    expect(explainError(e).title).toBe("This browser's storage for this site is full.")
  })

  it("shows the error's own message otherwise", () => {
    expect(explainError(new TypeError("Cannot read properties of undefined (reading 'kind')"))).toEqual({
      title: 'Something went wrong and the app stopped.',
      detail: "Cannot read properties of undefined (reading 'kind')",
    })
  })

  it('copes with something thrown that is not an Error', () => {
    expect(explainError('boom').detail).toBe('boom')
    expect(explainError(undefined).detail).toBe('undefined')
  })

  it("doesn't throw for a value that can't be turned into a string", () => {
    expect(explainError(Object.create(null)).detail).toBe('[object Object]')
  })
})

describe('errorDetails', () => {
  it('includes the error, stacks, page, browser and time', () => {
    const e = new TypeError('bad')
    e.stack = 'TypeError: bad\n    at f (a.ts:1:1)'
    const text = errorDetails(e, {
      componentStack: '\n    at NameBar\n    at App',
      url: 'https://example.test/',
      userAgent: 'TestBrowser/1',
      time: new Date('2026-12-13T10:00:00Z'),
    })
    expect(text).toBe(
      [
        'TypeError: bad',
        '',
        'Stack:',
        'TypeError: bad\n    at f (a.ts:1:1)',
        '',
        'Component stack:',
        'at NameBar\n    at App',
        '',
        'Page: https://example.test/',
        'Browser: TestBrowser/1',
        'Time: 2026-12-13T10:00:00.000Z',
      ].join('\n'),
    )
  })

  it('names a thrown value by its type', () => {
    expect(errorDetails(42)).toBe('number: 42')
  })
})

describe('rememberProject', () => {
  it('keeps the last project it was given', () => {
    const p = blankProject()
    rememberProject(p)
    expect(rememberedProject()).toBe(p)
    rememberProject(null)
    expect(rememberedProject()).toBeNull()
  })
})
