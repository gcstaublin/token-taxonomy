// The project file: taxonomy, layers, tokens and drafts, for backup and sharing.

import { PROJECT_FORMAT_VERSION } from './projectOps'
import { TOKEN_TYPES, type Project } from './types'

export const PROJECT_FILE_KIND = 'token-taxonomy-project'
export const PROJECT_FILE_EXTENSION = '.taxonomy.json'

export function serializeProject(project: Project): string {
  return JSON.stringify({ kind: PROJECT_FILE_KIND, formatVersion: PROJECT_FORMAT_VERSION, project }, null, 2) + '\n'
}

export type ParseResult = { ok: true; project: Project } | { ok: false; error: string }

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v)
const isStr = (v: unknown): v is string => typeof v === 'string'

/**
 * Read a project file, or a bare project (as kept in browser storage).
 * Checks the shape closely enough that the app can't crash on it; the
 * validator handles everything about the tokens themselves.
 */
export function parseProject(text: string): ParseResult {
  let data: unknown
  try {
    data = JSON.parse(text)
  } catch {
    return { ok: false, error: "This file isn't valid JSON." }
  }
  if (isObj(data) && data.kind === PROJECT_FILE_KIND) data = data.project
  if (isObj(data) && ('$type' in data || '$value' in data || !('layers' in data)))
    return { ok: false, error: "This looks like a token file, not a project file. Token JSON can be pasted once that screen exists." }
  const error = checkProject(data)
  if (error) return { ok: false, error }
  const project = data as Project
  if (project.formatVersion > PROJECT_FORMAT_VERSION)
    return { ok: false, error: `This project was saved by a newer version of the tool (format ${project.formatVersion}).` }
  return { ok: true, project }
}

function checkProject(p: unknown): string | undefined {
  if (!isObj(p)) return 'The file has no project in it.'
  if (typeof p.formatVersion !== 'number') return 'The project is missing its format version.'
  if (!isStr(p.name)) return 'The project is missing its name.'
  if (p.namespace !== undefined && !isStr(p.namespace)) return 'The namespace must be text.'
  if (!Array.isArray(p.columns) || !Array.isArray(p.layers) || !Array.isArray(p.typeRules) || !Array.isArray(p.tokens))
    return 'The project is missing columns, layers, type rules or tokens.'
  if (!isObj(p.lastExportedNames)) return 'The project is missing its export history.'

  for (const c of p.columns) {
    if (!isObj(c) || !isStr(c.id) || !isStr(c.label) || !Array.isArray(c.words)) return 'A column is malformed.'
    if (!c.words.every((w) => isObj(w) && isStr(w.id) && isStr(w.text))) return `A word in ${c.label} is malformed.`
  }
  if (p.layers.length === 0) return 'The project needs at least one layer.'
  for (const l of p.layers) {
    if (!isObj(l) || !isStr(l.id) || !isStr(l.name) || typeof l.includeInName !== 'boolean' || !Array.isArray(l.columns))
      return 'A layer is malformed.'
    if (!l.columns.every((c) => isObj(c) && isStr(c.columnId) && typeof c.required === 'boolean' && typeof c.hidden === 'boolean' && (c.group === undefined || isStr(c.group))))
      return `A column in layer ${l.name} is malformed.`
  }
  for (const r of p.typeRules) {
    if (!isObj(r) || !isStr(r.id) || !(TOKEN_TYPES as readonly unknown[]).includes(r.type) || !Array.isArray(r.when))
      return 'A type rule is malformed.'
  }
  for (const t of p.tokens) {
    if (!isObj(t) || !isStr(t.id) || !isStr(t.layerId) || !isObj(t.cells) || !isObj(t.values)) return 'A token is malformed.'
    if (t.status !== 'draft' && t.status !== 'approved') return 'A token has an unknown status.'
    for (const v of Object.values(t.values)) {
      if (!isObj(v) || !['placeholder', 'alias', 'literal'].includes(v.kind as string)) return 'A token value is malformed.'
    }
  }
  return undefined
}
