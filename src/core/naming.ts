import { NAME_SEPARATOR, type Cell, type Column, type Project, type Token, type Word } from './types'

/** Lookup tables built once per project, so naming many tokens stays cheap. */
export type ProjectIndex = {
  columns: Map<string, Column>
  words: Map<string, { word: Word; columnId: string }>
  layers: Map<string, Project['layers'][number]>
  tokens: Map<string, Token>
}

export function indexProject(project: Project): ProjectIndex {
  const columns = new Map<string, Column>()
  const words = new Map<string, { word: Word; columnId: string }>()
  for (const column of project.columns) {
    columns.set(column.id, column)
    for (const word of column.words) words.set(word.id, { word, columnId: column.id })
  }
  return {
    columns,
    words,
    layers: new Map(project.layers.map((l) => [l.id, l])),
    tokens: new Map(project.tokens.map((t) => [t.id, t])),
  }
}

/** Whether a word is meant for a layer. Words are open to every layer unless limited to some. */
export function wordAllowedIn(word: Word, layerId: string): boolean {
  return !word.layerIds?.length || word.layerIds.includes(layerId)
}

/** A column's words that are meant for a layer, in order. */
export function wordsForLayer(column: Column | undefined, layerId: string): Word[] {
  return column?.words.filter((w) => wordAllowedIn(w, layerId)) ?? []
}

/** The text a cell contributes to a name, or undefined when it is empty. */
export function cellText(cell: Cell | undefined, index: ProjectIndex): string | undefined {
  if (!cell) return undefined
  if ('unknown' in cell) return cell.unknown.trim() || undefined
  return index.words.get(cell.wordId)?.word.text
}

/**
 * The token's path segments, in order: namespace, layer name (if the layer
 * includes it), then each visible column of the layer that has a word.
 * Each segment becomes one group level in nested JSON.
 */
export function tokenPath(project: Project, token: Token, index = indexProject(project)): string[] {
  const segments: string[] = []
  const namespace = project.namespace?.trim()
  if (namespace) segments.push(namespace)
  const layer = index.layers.get(token.layerId)
  if (!layer) return segments
  if (layer.includeInName) segments.push(layer.name)
  for (const lc of layer.columns) {
    if (lc.hidden) continue
    const text = cellText(token.cells[lc.columnId], index)
    if (text !== undefined) segments.push(text)
  }
  return segments
}

/** The token's name, such as `color-fill-primary-bg-idle`. */
export function tokenName(project: Project, token: Token, index = indexProject(project)): string {
  return tokenPath(project, token, index).join(NAME_SEPARATOR)
}
