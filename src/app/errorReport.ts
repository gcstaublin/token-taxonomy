// What the error screen says and offers when the app fails to render. Kept
// free of React, the store and the UI kit, so the screen can't fail the same way.

import type { Project } from '../core'

/**
 * The last project this tab rendered without failing. The store sets it after
 * each render that succeeds, so after a crash it holds the latest good state,
 * which can be newer than what was saved (saving waits a moment after each change).
 */
let lastGoodProject: Project | null = null
export function rememberProject(project: Project | null) {
  lastGoodProject = project
}
export function rememberedProject(): Project | null {
  return lastGoodProject
}

export type Explained = { title: string; detail: string }

/** A plain-words explanation when the cause is known, else the error's own message. */
export function explainError(error: unknown): Explained {
  const name = error instanceof Error || error instanceof DOMException ? error.name : ''
  if (name === 'SecurityError') {
    return {
      // Storage is the likely cause in this app, but other browser APIs throw this too.
      title: 'This browser is probably blocking storage for this site.',
      detail: "If so, your work can't be saved here. Allow site data for this page in the browser's settings, then reload.",
    }
  }
  if (name === 'QuotaExceededError') {
    return {
      title: "This browser's storage for this site is full.",
      detail: 'Download your project to keep a copy, free up site data in the browser, then reload.',
    }
  }
  return { title: 'Something went wrong and the app stopped.', detail: messageOf(error) }
}

function messageOf(error: unknown): string {
  if (error instanceof Error || error instanceof DOMException) return error.message || error.name
  // Some values can't be turned into a string; the screen must not throw too.
  try {
    return String(error)
  } catch {
    return Object.prototype.toString.call(error)
  }
}

/** Everything useful in a bug report, as plain text. */
export function errorDetails(error: unknown, extra: { componentStack?: string | null; url?: string; userAgent?: string; time?: Date } = {}): string {
  const lines: string[] = []
  const name = error instanceof Error || error instanceof DOMException ? error.name : typeof error
  lines.push(`${name}: ${messageOf(error)}`)
  const stack = error instanceof Error ? error.stack : undefined
  if (stack) lines.push('', 'Stack:', stack.trim())
  if (extra.componentStack) lines.push('', 'Component stack:', extra.componentStack.trim())
  lines.push('')
  if (extra.url) lines.push(`Page: ${extra.url}`)
  if (extra.userAgent) lines.push(`Browser: ${extra.userAgent}`)
  if (extra.time) lines.push(`Time: ${extra.time.toISOString()}`)
  return lines.join('\n').trim()
}
