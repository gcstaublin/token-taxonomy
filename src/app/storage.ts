// The project kept in this browser's storage between visits.

import { parseProject, type Project } from '../core'

export const STORAGE_KEY = 'token-taxonomy:project'

export type StoredProject =
  | { status: 'none' }
  | { status: 'ok'; project: Project; text: string }
  /** Something is saved but this build can't open it: keep it, and say why. */
  | { status: 'unreadable'; error: string; text: string }

/**
 * Takes a function that returns the storage, not the storage itself: in a
 * browser that blocks site data, merely reading `window.localStorage` throws.
 */
export function readStoredProject(getStorage: () => Pick<Storage, 'getItem'>): StoredProject {
  let text: string | null
  try {
    text = getStorage().getItem(STORAGE_KEY)
  } catch {
    return { status: 'none' }
  }
  if (!text) return { status: 'none' }
  const r = parseProject(text)
  return r.ok ? { status: 'ok', project: r.project, text } : { status: 'unreadable', error: r.error, text }
}

export type Write = 'skip' | 'same' | 'write' | 'remove'

/**
 * What a save should do with this project's text (null with no project open).
 * - skip: write nothing. Another tab has saved since, so this tab must not
 *   overwrite it; or there's no project and it wasn't closed.
 * - same: storage already holds this text, as far as this tab knows.
 * - write or remove: change storage. Removal happens only after Close.
 */
export function nextWrite(s: { text: string | null; lastSaved: string | null; closed: boolean; changedElsewhere: boolean }): Write {
  if (s.changedElsewhere) return 'skip'
  if (s.text === null && !s.closed) return 'skip'
  if (s.text === s.lastSaved) return 'same'
  return s.text === null ? 'remove' : 'write'
}

/**
 * For the error screen's way out when the saved project itself breaks the app:
 * take it out of storage. False if storage is blocked or refuses.
 */
export function removeStoredProject(getStorage: () => Pick<Storage, 'removeItem'>): boolean {
  try {
    getStorage().removeItem(STORAGE_KEY)
    return true
  } catch {
    return false
  }
}

/** The saved text as it is, without reading it as a project. Null if nothing is saved or storage is blocked. */
export function storedText(getStorage: () => Pick<Storage, 'getItem'>): string | null {
  try {
    return getStorage().getItem(STORAGE_KEY) || null
  } catch {
    return null
  }
}
