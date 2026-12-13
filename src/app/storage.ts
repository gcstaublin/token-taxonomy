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
