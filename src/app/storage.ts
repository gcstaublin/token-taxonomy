// The project kept in this browser's storage between visits.

import { parseProject, type Project } from '../core'

export const STORAGE_KEY = 'token-taxonomy:project'

export type StoredProject =
  | { status: 'none' }
  | { status: 'ok'; project: Project }
  /** Something is saved but this build can't open it: keep it, and say why. */
  | { status: 'unreadable'; error: string; text: string }

export function readStoredProject(storage: Pick<Storage, 'getItem'>): StoredProject {
  let text: string | null
  try {
    text = storage.getItem(STORAGE_KEY)
  } catch {
    return { status: 'none' }
  }
  if (!text) return { status: 'none' }
  const r = parseProject(text)
  return r.ok ? { status: 'ok', project: r.project } : { status: 'unreadable', error: r.error, text }
}
