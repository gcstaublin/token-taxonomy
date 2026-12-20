// Pure operations on a project. Each returns a new project and leaves the
// old one untouched, which is what makes undo a simple list of snapshots.

import { referencedId, referenceToId, rewriteReferences } from './references'
import { wordAllowedIn } from './naming'
import { DEFAULT_MODE, type Cell, type Layer, type LayerColumn, type Project, type Token, type TokenValue, type TypeRule, type Word } from './types'

export type IdMaker = (prefix: string) => string

export const makeId: IdMaker = (prefix) => `${prefix}-${Math.random().toString(36).slice(2, 10)}`

export const PROJECT_FORMAT_VERSION = 1

export function blankProject(newId: IdMaker = makeId): Project {
  return {
    formatVersion: PROJECT_FORMAT_VERSION,
    name: 'Untitled taxonomy',
    columns: [],
    layers: [{ id: newId('layer'), name: 'base', includeInName: false, columns: [] }],
    typeRules: [],
    tokens: [],
    lastExportedNames: {},
  }
}

// ---------- project ----------

export const setProjectName = (p: Project, name: string): Project => ({ ...p, name })

export function setNamespace(p: Project, namespace: string): Project {
  const ns = namespace.trim()
  const { namespace: _old, ...rest } = p
  return ns ? { ...rest, namespace: ns } : rest
}

// ---------- columns ----------

export function addColumn(p: Project, label: string, newId: IdMaker = makeId): { project: Project; columnId: string } {
  const columnId = newId('col')
  return { project: { ...p, columns: [...p.columns, { id: columnId, label: label.trim(), words: [] }] }, columnId }
}

export function updateColumn(p: Project, columnId: string, change: { label?: string; help?: string }): Project {
  return {
    ...p,
    columns: p.columns.map((c) => {
      if (c.id !== columnId) return c
      const next = { ...c }
      if (change.label !== undefined) next.label = change.label.trim()
      if (change.help !== undefined) {
        if (change.help.trim()) next.help = change.help.trim()
        else delete next.help
      }
      return next
    }),
  }
}

/** Layers using the column. A column can only be removed once no layer uses it. */
export function layersUsingColumn(p: Project, columnId: string): Layer[] {
  return p.layers.filter((l) => l.columns.some((lc) => lc.columnId === columnId))
}

export function removeColumn(p: Project, columnId: string): Project {
  if (layersUsingColumn(p, columnId).length) return p
  return {
    ...p,
    columns: p.columns.filter((c) => c.id !== columnId),
    // A rule that depended on this column would mean something else without it.
    typeRules: p.typeRules.filter((r) => !r.when.some((w) => w.columnId === columnId)),
    tokens: p.tokens.map((t) => {
      if (!(columnId in t.cells)) return t
      const cells = { ...t.cells }
      delete cells[columnId]
      return { ...t, cells }
    }),
  }
}

export function moveColumn(p: Project, columnId: string, delta: -1 | 1): Project {
  return { ...p, columns: moveBy(p.columns, (c) => c.id === columnId, delta) }
}

// ---------- words ----------

const norm = (text: string) => text.trim()

export function findWord(p: Project, columnId: string, text: string) {
  return p.columns.find((c) => c.id === columnId)?.words.find((w) => w.text === norm(text))
}

/**
 * Add a word to a column. Any token cell in that column holding the same text
 * as an unknown word now points to the new word, so its flag clears.
 */
export function addWord(
  p: Project,
  columnId: string,
  text: string,
  newId: IdMaker = makeId,
): { project: Project; wordId: string | undefined } {
  const t = norm(text)
  if (!t) return { project: p, wordId: undefined }
  const existing = findWord(p, columnId, t)
  if (existing) return { project: p, wordId: existing.id }
  const wordId = newId('word')
  return {
    wordId,
    project: {
      ...p,
      columns: p.columns.map((c) => (c.id === columnId ? { ...c, words: [...c.words, { id: wordId, text: t }] } : c)),
      tokens: p.tokens.map((tok) => {
        const cell = tok.cells[columnId]
        return cell && 'unknown' in cell && norm(cell.unknown) === t
          ? { ...tok, cells: { ...tok.cells, [columnId]: { wordId } } }
          : tok
      }),
    },
  }
}

/** Tokens whose cell in a column holds this unknown text. */
export function unknownWordUsers(p: Project, columnId: string, text: string): Token[] {
  const t = norm(text)
  return p.tokens.filter((tok) => {
    const cell = tok.cells[columnId]
    return !!cell && 'unknown' in cell && norm(cell.unknown) === t
  })
}

/** Replace an unknown word with an existing word, in every token that uses it. */
export function replaceUnknownWord(p: Project, columnId: string, text: string, wordId: string): Project {
  const users = new Set(unknownWordUsers(p, columnId, text).map((t) => t.id))
  if (!users.size) return p
  return {
    ...p,
    tokens: p.tokens.map((tok) => (users.has(tok.id) ? { ...tok, cells: { ...tok.cells, [columnId]: { wordId } } } : tok)),
  }
}

/**
 * Move an unknown word to another column, in every token that uses it, whose
 * layer has that column, and whose cell there is empty. It becomes a known word
 * there if the column has it. Other tokens are left alone and counted as skipped,
 * so a word never moves into a column its token's layer doesn't name.
 */
export function moveUnknownWord(p: Project, fromColumnId: string, toColumnId: string, text: string): { project: Project; moved: number; skipped: number } {
  const users = unknownWordUsers(p, fromColumnId, text)
  const layersWithTarget = new Set(p.layers.filter((l) => l.columns.some((lc) => lc.columnId === toColumnId)).map((l) => l.id))
  const movable = new Set(users.filter((t) => layersWithTarget.has(t.layerId) && t.cells[toColumnId] === undefined).map((t) => t.id))
  if (!movable.size || fromColumnId === toColumnId) return { project: p, moved: 0, skipped: users.length }
  const word = findWord(p, toColumnId, text)
  const cell: Cell = word ? { wordId: word.id } : { unknown: norm(text) }
  return {
    moved: movable.size,
    skipped: users.length - movable.size,
    project: {
      ...p,
      tokens: p.tokens.map((tok) => {
        if (!movable.has(tok.id)) return tok
        const { [fromColumnId]: _moved, ...rest } = tok.cells
        return { ...tok, cells: { ...rest, [toColumnId]: cell } }
      }),
    },
  }
}

/** Renaming a word renames every token that uses it, because cells hold the ID. */
export function renameWord(p: Project, columnId: string, wordId: string, text: string): Project {
  const t = norm(text)
  if (!t) return p
  const clash = findWord(p, columnId, t)
  if (clash && clash.id !== wordId) return p
  return {
    ...p,
    columns: p.columns.map((c) =>
      c.id === columnId ? { ...c, words: c.words.map((w) => (w.id === wordId ? { ...w, text: t } : w)) } : c,
    ),
  }
}

export function setWordDescription(p: Project, columnId: string, wordId: string, description: string): Project {
  return {
    ...p,
    columns: p.columns.map((c) =>
      c.id === columnId
        ? {
            ...c,
            words: c.words.map((w) => {
              if (w.id !== wordId) return w
              const { description: _d, ...rest } = w
              return description.trim() ? { ...rest, description: description.trim() } : rest
            }),
          }
        : c,
    ),
  }
}

function mapWords(p: Project, fn: (w: Word, columnId: string) => Word): Project {
  return { ...p, columns: p.columns.map((c) => ({ ...c, words: c.words.map((w) => fn(w, c.id)) })) }
}

function withLayerIds(word: Word, layerIds: string[]): Word {
  const { layerIds: _old, ...rest } = word
  return layerIds.length ? { ...rest, layerIds } : rest
}

/**
 * Limit a word to some of the layers using its column. Choosing all of them
 * (or none) lifts the limit, so the word is open to layers added later too.
 * Tokens already using the word elsewhere keep it and are flagged.
 */
export function setWordLayers(p: Project, columnId: string, wordId: string, layerIds: string[]): Project {
  const all = layersUsingColumn(p, columnId).every((l) => layerIds.includes(l.id))
  const chosen = all ? [] : p.layers.map((l) => l.id).filter((id) => layerIds.includes(id))
  return mapWords(p, (w, c) => (c === columnId && w.id === wordId ? withLayerIds(w, chosen) : w))
}

/** Let a limited word be used in one more layer. */
export function allowWordInLayer(p: Project, columnId: string, wordId: string, layerId: string): Project {
  const word = p.columns.find((c) => c.id === columnId)?.words.find((w) => w.id === wordId)
  if (!word || wordAllowedIn(word, layerId)) return p
  return setWordLayers(p, columnId, wordId, [...word.layerIds!, layerId])
}

export function wordUsage(p: Project, columnId: string, wordId: string): number {
  return p.tokens.filter((t) => {
    const cell = t.cells[columnId]
    return cell !== undefined && 'wordId' in cell && cell.wordId === wordId
  }).length
}

/**
 * Remove a word from the taxonomy. Tokens using it keep the text as an
 * unknown word (flagged, not lost), and rules that depend on it are removed.
 */
export function removeWord(p: Project, columnId: string, wordId: string): Project {
  const word = p.columns.find((c) => c.id === columnId)?.words.find((w) => w.id === wordId)
  if (!word) return p
  return {
    ...p,
    columns: p.columns.map((c) => (c.id === columnId ? { ...c, words: c.words.filter((w) => w.id !== wordId) } : c)),
    // A rule that depended on this word would mean something else without it.
    typeRules: p.typeRules.filter((r) => !r.when.some((w) => w.wordId === wordId)),
    tokens: p.tokens.map((t) => {
      const cell = t.cells[columnId]
      return cell && 'wordId' in cell && cell.wordId === wordId
        ? { ...t, cells: { ...t.cells, [columnId]: { unknown: word.text } } }
        : t
    }),
  }
}

export function moveWord(p: Project, columnId: string, wordId: string, delta: -1 | 1): Project {
  return {
    ...p,
    columns: p.columns.map((c) => (c.id === columnId ? { ...c, words: moveBy(c.words, (w) => w.id === wordId, delta) } : c)),
  }
}

// ---------- layers ----------

/** Add an empty layer. A blank name is refused: it would leave an empty part in token names. */
export function addLayer(p: Project, name: string, newId: IdMaker = makeId): { project: Project; layerId: string } {
  if (!name.trim()) return { project: p, layerId: '' }
  const layerId = newId('layer')
  return { project: { ...p, layers: [...p.layers, { id: layerId, name: name.trim(), includeInName: false, columns: [] }] }, layerId }
}

/** A new layer starting as a copy of another's columns, placed right after it. Words limited to the source are allowed in the copy. */
export function copyLayer(p: Project, sourceId: string, name: string, newId: IdMaker = makeId): { project: Project; layerId: string } {
  const source = p.layers.find((l) => l.id === sourceId)
  if (!source || !name.trim()) return { project: p, layerId: '' }
  const layerId = newId('layer')
  const copy: Layer = { ...source, id: layerId, name: name.trim(), columns: source.columns.map((c) => ({ ...c })) }
  const layers = [...p.layers]
  layers.splice(layers.indexOf(source) + 1, 0, copy)
  const project = mapWords(p, (w) => (w.layerIds?.includes(sourceId) ? { ...w, layerIds: [...w.layerIds, layerId] } : w))
  return { project: { ...project, layers }, layerId }
}

/** Rename a layer or change whether its name starts token names. A blank name is ignored. */
export function updateLayer(p: Project, layerId: string, change: { name?: string; includeInName?: boolean }): Project {
  if (change.name !== undefined && !change.name.trim()) change = { ...change, name: undefined }
  return {
    ...p,
    layers: p.layers.map((l) =>
      l.id === layerId
        ? { ...l, ...(change.name !== undefined ? { name: change.name.trim() } : {}), ...(change.includeInName !== undefined ? { includeInName: change.includeInName } : {}) }
        : l,
    ),
  }
}

/**
 * Remove a layer and its tokens. The UI confirms first when there are tokens.
 * A word's limit is lifted if it named only this layer, or if every layer still
 * using its column is allowed, as setWordLayers does.
 */
export function removeLayer(p: Project, layerId: string): Project {
  if (p.layers.length <= 1) return p
  const project = mapWords(p, (w, columnId) => {
    if (!w.layerIds) return w
    const users = layersUsingColumn(p, columnId)
    const rest = users.filter((l) => l.id !== layerId)
    const coversRest = users.length > rest.length && rest.every((l) => w.layerIds!.includes(l.id))
    return withLayerIds(w, coversRest ? [] : w.layerIds.filter((id) => id !== layerId))
  })
  return { ...project, layers: p.layers.filter((l) => l.id !== layerId), tokens: p.tokens.filter((t) => t.layerId !== layerId) }
}

export function moveLayer(p: Project, layerId: string, delta: -1 | 1): Project {
  return { ...p, layers: moveBy(p.layers, (l) => l.id === layerId, delta) }
}

function mapLayerColumns(p: Project, layerId: string, fn: (cols: LayerColumn[]) => LayerColumn[]): Project {
  return { ...p, layers: p.layers.map((l) => (l.id === layerId ? { ...l, columns: fn(l.columns) } : l)) }
}

export function addLayerColumn(p: Project, layerId: string, columnId: string, index?: number): Project {
  return mapLayerColumns(p, layerId, (cols) => {
    if (cols.some((c) => c.columnId === columnId)) return cols
    const next = [...cols]
    next.splice(index ?? next.length, 0, { columnId, required: false, hidden: false })
    return next
  })
}

/** Take a column out of a layer. Words in that column stay on the tokens, so putting it back restores the names. */
export function removeLayerColumn(p: Project, layerId: string, columnId: string): Project {
  return mapLayerColumns(p, layerId, (cols) => cols.filter((c) => c.columnId !== columnId))
}

/**
 * Change a layer column's settings. A column can't be both required and
 * hidden: hidden columns are left out of the name and the token table, so a
 * required one would raise flags that can't be fixed there. Turning one on
 * while the other is on is ignored; turning either off always works, which is
 * how a project saved with both is fixed.
 */
export function updateLayerColumn(p: Project, layerId: string, columnId: string, change: { required?: boolean; hidden?: boolean }): Project {
  return mapLayerColumns(p, layerId, (cols) =>
    cols.map((c) => {
      if (c.columnId !== columnId) return c
      const next = { ...c, ...change }
      // A column that already has both keeps them until one is turned off.
      if (next.required && next.hidden && !(c.required && c.hidden)) {
        if (c.hidden) next.required = false // was hidden: refuse Required
        else next.hidden = false // was required, or both asked at once: Required wins
      }
      return next
    }),
  )
}

/**
 * Put a layer column in a group, or take it out with an empty name. A group is
 * one run of columns, so a column joining an existing group moves to the end of
 * it, unless it's already next to it.
 */
export function setLayerColumnGroup(p: Project, layerId: string, columnId: string, name: string): Project {
  const group = name.trim()
  return mapLayerColumns(p, layerId, (cols) => {
    const at = cols.findIndex((c) => c.columnId === columnId)
    if (at < 0) return cols
    const { group: _old, ...rest } = cols[at]!
    const column: LayerColumn = group ? { ...rest, group } : rest
    const others = cols.filter((c) => c.columnId !== columnId)
    // A hidden column can sit anywhere without splitting its group, so go by the ones shown, if any.
    const all = others.filter((c) => c.group === group)
    const shown = all.filter((c) => !c.hidden)
    const members = shown.length > 0 ? shown : all
    const last = members.at(-1)
    if (!group || !last || isBeside(cols, at, members)) return cols.map((c, i) => (i === at ? column : c))
    others.splice(others.indexOf(last) + 1, 0, column)
    return others
  })
}

/** Whether the column at an index has one of the members beside it, looking past hidden columns. */
function isBeside(cols: LayerColumn[], at: number, members: LayerColumn[]): boolean {
  for (const step of [-1, 1]) {
    for (let i = at + step; cols[i]; i += step) {
      if (members.includes(cols[i]!)) return true
      if (!cols[i]!.hidden) break
    }
  }
  return false
}

export type ColumnGroupInfo = {
  /** The column's group, if it has one. */
  group?: string
  /** True for the first column of a group, and for the first ungrouped column after a group. */
  startsGroup: boolean
}

/**
 * Where groups start and end among a layer's columns, in order. Hidden columns
 * are left out of the token table, so they're skipped: one never starts a
 * group, and one between two columns of a group doesn't split it.
 */
export function columnGroups(columns: LayerColumn[]): ColumnGroupInfo[] {
  let prev: LayerColumn | undefined
  return columns.map((c) => {
    if (c.hidden) return { group: c.group, startsGroup: false }
    const startsGroup = prev !== undefined && prev.group !== c.group
    prev = c
    return { group: c.group, startsGroup }
  })
}

/** Groups whose columns have others between them, so they show as more than one band. Always a mistake. */
export function splitGroups(columns: LayerColumn[]): string[] {
  const seen = new Set<string>()
  const split = new Set<string>()
  let prev: string | undefined
  for (const { group, hidden } of columns) {
    if (hidden) continue
    if (group && group !== prev) {
      if (seen.has(group)) split.add(group)
      seen.add(group)
    }
    prev = group
  }
  return [...split]
}

export function moveLayerColumn(p: Project, layerId: string, columnId: string, delta: -1 | 1): Project {
  return mapLayerColumns(p, layerId, (cols) => moveBy(cols, (c) => c.columnId === columnId, delta))
}

/** Move a layer column to just before or after another, in one step (drag and drop). */
export function moveLayerColumnTo(p: Project, layerId: string, columnId: string, targetId: string, position: 'before' | 'after'): Project {
  if (columnId === targetId) return p
  return mapLayerColumns(p, layerId, (cols) => {
    const moving = cols.find((c) => c.columnId === columnId)
    const rest = cols.filter((c) => c.columnId !== columnId)
    let at = rest.findIndex((c) => c.columnId === targetId)
    if (!moving || at < 0) return cols
    if (position === 'after') at++
    rest.splice(at, 0, moving)
    return rest
  })
}

// ---------- type rules ----------

export function addTypeRule(p: Project, rule: Omit<TypeRule, 'id'>, newId: IdMaker = makeId): Project {
  return { ...p, typeRules: [...p.typeRules, { ...rule, id: newId('rule') }] }
}

/** Unlike other rule edits, this keeps a rule with no conditions so the person can finish building it. */
export function updateTypeRule(p: Project, ruleId: string, change: Partial<Omit<TypeRule, 'id'>>): Project {
  return { ...p, typeRules: p.typeRules.map((r) => (r.id === ruleId ? { ...r, ...change } : r)) }
}

export function removeTypeRule(p: Project, ruleId: string): Project {
  return { ...p, typeRules: p.typeRules.filter((r) => r.id !== ruleId) }
}

// ---------- tokens ----------

export function addToken(p: Project, layerId: string, after?: string, newId: IdMaker = makeId): { project: Project; tokenId: string } {
  const tokenId = newId('tok')
  const token: Token = { id: tokenId, layerId, cells: {}, values: {}, status: 'draft' }
  return { project: { ...p, tokens: insertAfter(p.tokens, token, after) }, tokenId }
}

export function setStatus(p: Project, tokenIds: Iterable<string>, status: Token['status']): Project {
  const ids = new Set(tokenIds)
  return { ...p, tokens: p.tokens.map((t) => (ids.has(t.id) ? { ...t, status } : t)) }
}

/** A copy right below the original, as a draft. */
export function duplicateToken(p: Project, tokenId: string, newId: IdMaker = makeId): { project: Project; tokenId: string } {
  const source = p.tokens.find((t) => t.id === tokenId)
  if (!source) return { project: p, tokenId: '' }
  const id = newId('tok')
  const copy: Token = { ...structuredClone(source), id, status: 'draft' }
  return { project: { ...p, tokens: insertAfter(p.tokens, copy, tokenId) }, tokenId: id }
}

/**
 * Copies of several tokens, as drafts, placed together after the last of them
 * and in table order, so a set of rows can be repeated as a block.
 */
export function duplicateTokens(p: Project, tokenIds: Iterable<string>, newId: IdMaker = makeId): { project: Project; tokenIds: string[] } {
  const ids = new Set(tokenIds)
  const sources = p.tokens.filter((t) => ids.has(t.id))
  if (!sources.length) return { project: p, tokenIds: [] }
  const copies = sources.map((t): Token => ({ ...structuredClone(t), id: newId('tok'), status: 'draft' }))
  return { project: { ...p, tokens: insertAllAfter(p.tokens, copies, sources.at(-1)!.id) }, tokenIds: copies.map((t) => t.id) }
}

export type DuplicateAs = {
  /** The column whose word changes in the copies. */
  columnId: string
  /** One set of copies per word, in this order. */
  words: string[]
  /**
   * keep: copy values, and point each alias at the matching token for the new
   * word when one exists (blue-100 becomes red-100). clear: leave values empty.
   */
  values: 'keep' | 'clear'
}

/**
 * Repeat a set of tokens with one word swapped, such as the blue ramp as red
 * and orange. Copies are drafts, placed together after the last source token.
 */
export function duplicateTokensAs(
  p: Project,
  tokenIds: Iterable<string>,
  as: DuplicateAs,
  newId: IdMaker = makeId,
): { project: Project; tokenIds: string[]; repointed: number } {
  const ids = new Set(tokenIds)
  const sources = p.tokens.filter((t) => ids.has(t.id))
  const words = [...new Set(as.words.map(norm).filter(Boolean))]
  if (!sources.length || !words.length) return { project: p, tokenIds: [], repointed: 0 }

  const copies: Token[] = []
  for (const text of words) {
    const word = findWord(p, as.columnId, text)
    const cell: Cell = word ? { wordId: word.id } : { unknown: text }
    for (const source of sources) {
      const copy: Token = { ...structuredClone(source), id: newId('tok'), status: 'draft' }
      copy.cells[as.columnId] = cell
      if (as.values === 'clear') copy.values = {}
      copies.push(copy)
    }
  }

  // Point what the copies refer to at the token for the new word, matched by the
  // words in every column: alias blue-100 from a blue token becomes red-100 in
  // the red copy, and so does a {blue-100} reference inside a literal value.
  let repointed = 0
  if (as.values === 'keep') {
    const all = [...p.tokens, ...copies]
    const byId = new Map(all.map((t) => [t.id, t]))
    // Only the column being changed swaps its word: blue elsewhere in the name stays blue.
    const key = (t: Token, swap?: { from: string; to: string }) =>
      t.layerId + '\u0000' + Object.entries(t.cells)
        .map(([columnId, c]) => {
          const text = cellWordText(p, columnId, c)
          return `${columnId}=${swap && columnId === as.columnId && text === swap.from ? swap.to : text}`
        })
        .sort()
        .join('\u0000')
    const byKey = new Map<string, string>()
    for (const t of all) if (!byKey.has(key(t))) byKey.set(key(t), t.id)
    copies.forEach((copy, i) => {
      const source = sources[i % sources.length]!
      const value = copy.values[DEFAULT_MODE]
      const from = cellWordText(p, as.columnId, source.cells[as.columnId])
      if (!value || from === undefined) return
      const swap = { from, to: words[Math.floor(i / sources.length)]! }
      /** The token for the new word in place of this one, if there is a different one. */
      const follow = (tokenId: string) => {
        const target = byId.get(tokenId)
        const match = target && byKey.get(key(target, swap))
        return match && match !== tokenId ? match : undefined
      }
      if (value.kind === 'alias') {
        const match = follow(value.tokenId)
        if (!match) return
        copy.values = { ...copy.values, [DEFAULT_MODE]: { ...value, tokenId: match } }
        repointed++
      } else if (value.kind === 'literal') {
        let moved = 0
        const next = rewriteReferences(value.value, (ref) => {
          const id = referencedId(ref)
          const match = id === undefined ? undefined : follow(id)
          if (!match) return ref
          moved++
          return referenceToId(match)
        })
        if (!moved) return
        copy.values = { ...copy.values, [DEFAULT_MODE]: { ...value, value: next } }
        repointed += moved
      }
    })
  }

  return { project: { ...p, tokens: insertAllAfter(p.tokens, copies, sources.at(-1)!.id) }, tokenIds: copies.map((t) => t.id), repointed }
}

export function removeTokens(p: Project, tokenIds: Iterable<string>): Project {
  const ids = new Set(tokenIds)
  const lastExportedNames = { ...p.lastExportedNames }
  for (const id of ids) delete lastExportedNames[id]
  return { ...p, tokens: p.tokens.filter((t) => !ids.has(t.id)), lastExportedNames }
}

/** Tokens whose value is an alias to one of these, so the UI can warn before deleting. */
export function aliasesTo(p: Project, tokenIds: Iterable<string>): Token[] {
  const ids = new Set(tokenIds)
  return p.tokens.filter((t) => {
    const v = t.values[DEFAULT_MODE]
    return v?.kind === 'alias' && ids.has(v.tokenId) && !ids.has(t.id)
  })
}

export function moveTokens(p: Project, tokenIds: Iterable<string>, targetId: string, position: 'before' | 'after'): Project {
  const ids = new Set(tokenIds)
  if (ids.has(targetId)) return p
  const moving = p.tokens.filter((t) => ids.has(t.id))
  const rest = p.tokens.filter((t) => !ids.has(t.id))
  let at = rest.findIndex((t) => t.id === targetId)
  if (at < 0) return p
  if (position === 'after') at++
  rest.splice(at, 0, ...moving)
  return { ...p, tokens: rest }
}

export function updateToken(p: Project, tokenId: string, change: (t: Token) => Token): Project {
  return { ...p, tokens: p.tokens.map((t) => (t.id === tokenId ? change(t) : t)) }
}

export function setCell(p: Project, tokenId: string, columnId: string, cell: Cell | undefined): Project {
  return updateToken(p, tokenId, (t) => {
    const cells = { ...t.cells }
    if (cell) cells[columnId] = cell
    else delete cells[columnId]
    return { ...t, cells }
  })
}

/** Set a cell from typed text: a known word if it matches one, otherwise an unknown word. */
export function setCellText(p: Project, tokenId: string, columnId: string, text: string): Project {
  const t = norm(text)
  if (!t) return setCell(p, tokenId, columnId, undefined)
  const word = findWord(p, columnId, t)
  return setCell(p, tokenId, columnId, word ? { wordId: word.id } : { unknown: t })
}

export function setValue(p: Project, tokenId: string, value: TokenValue): Project {
  return updateToken(p, tokenId, (t) => ({ ...t, values: { ...t.values, [DEFAULT_MODE]: value } }))
}

// ---------- helpers ----------

function insertAfter<T extends { id: string }>(list: T[], item: T, afterId?: string): T[] {
  const next = [...list]
  const i = afterId ? next.findIndex((x) => x.id === afterId) : -1
  next.splice(i < 0 ? next.length : i + 1, 0, item)
  return next
}

function insertAllAfter<T extends { id: string }>(list: T[], items: T[], afterId: string): T[] {
  const next = [...list]
  const i = next.findIndex((x) => x.id === afterId)
  next.splice(i < 0 ? next.length : i + 1, 0, ...items)
  return next
}

/** The text a cell shows: its word's text, or the unknown text typed into it. */
function cellWordText(p: Project, columnId: string, cell: Cell | undefined): string | undefined {
  if (!cell) return undefined
  if ('unknown' in cell) return cell.unknown
  return p.columns.find((c) => c.id === columnId)?.words.find((w) => w.id === cell.wordId)?.text
}

function moveBy<T>(list: T[], match: (x: T) => boolean, delta: -1 | 1): T[] {
  const i = list.findIndex(match)
  const j = i + delta
  if (i < 0 || j < 0 || j >= list.length) return list
  const next = [...list]
  ;[next[i], next[j]] = [next[j]!, next[i]!]
  return next
}
