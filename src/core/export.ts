import { cellText, indexProject } from './naming'
import { PLACEHOLDER_VALUES } from './placeholders'
import { referencedId, referencedPlaceholder, rewriteReferences } from './references'
import { analyze, placeholderPath, type Analysis } from './validate'
import {
  DEFAULT_EXPORT_OPTIONS,
  DEFAULT_MODE,
  EXTENSION_KEY,
  type ExportOptions,
  type Project,
  type TokenId,
  type TokenType,
} from './types'

export type JsonObject = { [key: string]: unknown }

export type ExportResult =
  | {
      ok: true
      json: JsonObject
      analysis: Analysis
      /** Store as project.lastExportedNames once the file is saved. */
      exportedNames: Record<TokenId, string>
    }
  | { ok: false; analysis: Analysis }

function setAt(root: JsonObject, path: string[], value: unknown) {
  let node = root
  for (const segment of path.slice(0, -1)) {
    const next = (node[segment] ??= {}) as JsonObject
    node = next
  }
  node[path[path.length - 1]!] = value
}

/**
 * Export the project as DTCG token JSON. Only problems that would make the
 * JSON invalid stop the export; flags (including placeholders) are reported
 * in the analysis.
 */
export function exportTokens(project: Project, options: Partial<ExportOptions> = {}): ExportResult {
  const opts: ExportOptions = { ...DEFAULT_EXPORT_OPTIONS, ...options }
  const analysis = analyze(project, opts)
  if (!analysis.canExport) return { ok: false, analysis }

  const index = indexProject(project)
  const json: JsonObject = {}
  const exportedNames: Record<TokenId, string> = {}
  const placeholderTypes = new Set<TokenType>()

  for (const token of project.tokens) {
    const a = analysis.tokens.get(token.id)!
    const type = a.type.type! // canExport guarantees a type
    exportedNames[token.id] = a.name

    const value = token.values[DEFAULT_MODE] ?? { kind: 'placeholder' }
    let $value: unknown
    if (value.kind === 'literal') {
      // References inside composites point to token IDs; write each as its path in this file.
      $value = rewriteReferences(value.value, (ref) => {
        const id = referencedId(ref)
        if (id !== undefined) return analysis.tokens.get(id)!.exportPath.join('.')
        const placeholder = referencedPlaceholder(ref)
        if (placeholder) {
          placeholderTypes.add(placeholder)
          return placeholderPath(placeholder, opts).join('.')
        }
        return ref
      })
    }
    else if (value.kind === 'alias') $value = `{${analysis.tokens.get(value.tokenId)!.exportPath.join('.')}}`
    else {
      placeholderTypes.add(type)
      $value = `{${placeholderPath(type, opts).join('.')}}`
    }

    const entry: JsonObject = { $type: type, $value }
    if (token.description) entry.$description = token.description
    if (token.deprecated) entry.$deprecated = token.deprecated

    const extensions: JsonObject = { ...token.otherExtensions }
    if (opts.includeToolData) {
      const layer = index.layers.get(token.layerId)!
      const columns: Record<string, string> = {}
      for (const lc of layer.columns) {
        const text = cellText(token.cells[lc.columnId], index)
        if (text !== undefined) columns[index.columns.get(lc.columnId)?.label ?? lc.columnId] = text
      }
      const data: JsonObject = { layer: layer.name, columns, status: token.status }
      if (token.owner) data.owner = token.owner
      if (token.notes) data.notes = token.notes
      extensions[EXTENSION_KEY] = data
    }
    if (Object.keys(extensions).length) entry.$extensions = extensions

    setAt(json, a.exportPath, entry)
  }

  // Only the placeholder types in use, in the spec's type order.
  for (const type of Object.keys(PLACEHOLDER_VALUES) as TokenType[]) {
    if (!placeholderTypes.has(type)) continue
    setAt(json, placeholderPath(type, opts), { $type: type, $value: PLACEHOLDER_VALUES[type] })
  }

  return { ok: true, json, analysis, exportedNames }
}

export type Rename = { tokenId: TokenId; oldName: string; newName: string }

/** Names that changed since the last export, so it covers every change since then. */
export function renameList(project: Project, analysis = analyze(project)): Rename[] {
  const renames: Rename[] = []
  for (const token of project.tokens) {
    const oldName = project.lastExportedNames[token.id]
    const newName = analysis.tokens.get(token.id)?.name
    if (oldName !== undefined && newName !== undefined && oldName !== newName)
      renames.push({ tokenId: token.id, oldName, newName })
  }
  return renames
}
