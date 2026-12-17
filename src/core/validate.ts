import { cellText, indexProject, tokenPath, wordAllowedIn, type ProjectIndex } from './naming'
import { resolveType, type TypeResolution } from './typeRules'
import { checkValue } from './values'
import { placeholderInFile, referencedId, referencedIds, referencedPlaceholder } from './references'
import {
  DEFAULT_EXPORT_OPTIONS,
  DEFAULT_MODE,
  NAME_SEPARATOR,
  PLACEHOLDER_GROUP,
  ROOT_TOKEN,
  type ExportOptions,
  type Project,
  type Token,
  type TokenId,
  type TokenType,
  TOKEN_TYPES,
} from './types'

/** Flags ask for attention; blocks stop an export because the JSON would be invalid. */
export type Severity = 'flag' | 'block'

export type IssueCode =
  | 'unknown-word'
  | 'word-not-in-layer'
  | 'required-empty'
  | 'placeholder'
  | 'case-collision'
  | 'type-conflict'
  | 'no-type'
  | 'empty-name'
  | 'duplicate-name'
  | 'invalid-name'
  | 'reserved-name'
  | 'invalid-value'
  | 'alias-missing'
  | 'alias-circular'
  | 'alias-type-mismatch'
  | 'reference-missing'
  | 'path-conflict'
  | 'missing-layer'

export type Issue = {
  code: IssueCode
  severity: Severity
  tokenId: TokenId
  message: string
  columnId?: string
  /** Other tokens involved, such as the other half of a duplicate. */
  relatedTokenIds?: TokenId[]
}

export type TokenAnalysis = {
  token: Token
  path: string[]
  /** Path used in the export: the full name as one segment when flat. */
  exportPath: string[]
  name: string
  type: TypeResolution
}

export type Analysis = {
  tokens: Map<TokenId, TokenAnalysis>
  issues: Issue[]
  placeholderCount: number
  canExport: boolean
}

const SEVERITY: Record<IssueCode, Severity> = {
  'unknown-word': 'flag',
  'word-not-in-layer': 'flag',
  'required-empty': 'flag',
  placeholder: 'flag',
  'case-collision': 'flag',
  'type-conflict': 'flag',
  'no-type': 'block',
  'empty-name': 'block',
  'duplicate-name': 'block',
  'invalid-name': 'block',
  'reserved-name': 'block',
  'invalid-value': 'block',
  'alias-missing': 'block',
  'alias-circular': 'block',
  'alias-type-mismatch': 'block',
  'reference-missing': 'block',
  'path-conflict': 'block',
  'missing-layer': 'block',
}

export function exportPathFor(path: string[], options: ExportOptions): string[] {
  return options.structure === 'flat' ? [path.join(NAME_SEPARATOR)] : path
}

export function placeholderPath(type: string, options: ExportOptions): string[] {
  return exportPathFor([PLACEHOLDER_GROUP, type], options)
}

/**
 * Check every token against the taxonomy and the spec. The structure option
 * matters because nested JSON can have path conflicts that flat JSON can't.
 */
export function analyze(project: Project, options: ExportOptions = DEFAULT_EXPORT_OPTIONS): Analysis {
  const index = indexProject(project)
  const issues: Issue[] = []
  const tokens = new Map<TokenId, TokenAnalysis>()
  const add = (code: IssueCode, tokenId: TokenId, message: string, extra: Partial<Issue> = {}) =>
    issues.push({ code, severity: SEVERITY[code], tokenId, message, ...extra })

  // Pass 1: names, types and per-row checks.
  for (const token of project.tokens) {
    const path = tokenPath(project, token, index)
    const exportPath = exportPathFor(path, options)
    const name = path.join(NAME_SEPARATOR)
    const type = resolveType(project, token)
    tokens.set(token.id, { token, path, exportPath, name, type })

    const layer = index.layers.get(token.layerId)
    if (!layer) {
      add('missing-layer', token.id, `Token is in a layer that no longer exists`)
      continue
    }
    checkCells(token, layer, index, add)

    if (layer.columns.every((lc) => lc.hidden || cellText(token.cells[lc.columnId], index) === undefined))
      add('empty-name', token.id, 'Token has no words, so it has no name')

    // Blank or space-padded layer names and words only come from a saved or
    // opened project; the app's own fields trim them and refuse blanks.
    if (layer.includeInName && !layer.name.trim())
      add('invalid-name', token.id, 'The layer has no name, so names would start with an empty part. Name the layer or stop starting names with it.')
    else if (layer.includeInName && layer.name !== layer.name.trim())
      add('invalid-name', token.id, `The layer name "${layer.name}" starts or ends with a space`)
    for (const segment of path) {
      if (segment.startsWith('$') || /[{}.]/.test(segment))
        add('invalid-name', token.id, `"${segment}" can't start with $ or contain {, } or .`)
    }
    // Export writes generated placeholders at placeholder.<type> (nested) or
    // placeholder-<type> (flat), so a token there would be overwritten. A
    // namespace of "placeholder" lands there too.
    if (project.namespace?.trim() === PLACEHOLDER_GROUP)
      add('reserved-name', token.id, `The namespace "${PLACEHOLDER_GROUP}" is reserved for placeholder tokens. Choose another namespace.`)
    else if (path[0] === PLACEHOLDER_GROUP || placeholderInFile(name))
      add('reserved-name', token.id, `"${PLACEHOLDER_GROUP}" is reserved for placeholder tokens`)

    if (type.source === 'conflict')
      add('type-conflict', token.id, `Type rules disagree: ${type.candidates.join(' or ')}. Set a type on the row.`)
    if (type.type === undefined) add('no-type', token.id, 'Token has no type')
  }

  // A token whose path is also a group becomes that group's $root token, if asked.
  if (options.structure === 'nested' && options.rootTokens) {
    const groups = new Set<string>()
    for (const t of tokens.values()) for (let i = 1; i < t.exportPath.length; i++) groups.add(t.exportPath.slice(0, i).join('.'))
    for (const t of tokens.values()) if (t.exportPath.length && groups.has(t.exportPath.join('.'))) t.exportPath = [...t.exportPath, ROOT_TOKEN]
  }

  // Pass 2: values and aliases (needs every token's type).
  let placeholderCount = 0
  for (const { token, type } of tokens.values()) {
    const value = token.values[DEFAULT_MODE] ?? { kind: 'placeholder' }
    if (value.kind === 'placeholder') {
      placeholderCount++
      add('placeholder', token.id, 'Token is still using a placeholder value')
    } else if (value.kind === 'literal' && type.type) {
      const check = checkValue(type.type, value.value)
      for (const e of check.errors) add('invalid-value', token.id, e)
      for (const { ref: r, at: where, type: needs } of check.references) {
        const at = describePart(where, type.type)
        const id = referencedId(r)
        const target = id === undefined ? undefined : tokens.get(id)
        const placeholder = referencedPlaceholder(r)
        if (id === token.id) add('reference-missing', token.id, "A value can't refer to its own token")
        else if (id !== undefined && !target) add('reference-missing', token.id, 'A reference points to a token that no longer exists')
        else if (id === undefined && !placeholder) add('reference-missing', token.id, `{${r}} doesn't match any token name`)
        else if (target && needs && target.type.type && target.type.type !== needs)
          add('alias-type-mismatch', token.id, `${at} needs a ${needs}, but ${target.name} is a ${target.type.type} token`, {
            relatedTokenIds: [target.token.id],
          })
        else if (placeholder && needs && placeholder !== needs)
          add('alias-type-mismatch', token.id, `${at} needs a ${needs}, but {${r}} is a ${placeholder} placeholder`)
      }
    } else if (value.kind === 'alias') {
      checkAlias(token, tokens, type, add)
    }
  }
  checkLoops(tokens, add)

  // Pass 3: checks across rows.
  checkNames(tokens, add)
  if (options.structure === 'nested') checkPathConflicts(tokens, add)

  return {
    tokens,
    issues,
    placeholderCount,
    canExport: !issues.some((i) => i.severity === 'block'),
  }
}

type Add = (code: IssueCode, tokenId: TokenId, message: string, extra?: Partial<Issue>) => void

/**
 * A part of a composite value in words: `[0].color` in a shadow is "layer 1
 * color", `[2]` in a gradient is "stop 3", `style.dashArray[0]` is
 * "style dashArray 1".
 */
function describePart(at: string, type: TokenType): string {
  const first = type === 'gradient' ? 'stop' : 'layer'
  return at
    .replace(/^\[(\d+)\]/, (_, n: string) => `${first} ${Number(n) + 1}`)
    .replace(/\[(\d+)\]/g, (_, n: string) => ` ${Number(n) + 1}`)
    .replace(/\./g, ' ')
}

function checkCells(
  token: Token,
  layer: Project['layers'][number],
  index: ProjectIndex,
  add: Add,
) {
  for (const lc of layer.columns) {
    const cell = token.cells[lc.columnId]
    const label = index.columns.get(lc.columnId)?.label ?? lc.columnId
    const text = cellText(cell, index)
    if (lc.hidden) {
      // A hidden column is left out of the name and the token table, so its
      // words aren't checked: a flag there couldn't be fixed where it shows.
      // Only a project saved before Required and Hidden were kept apart can
      // have both, and that one is fixed on the Taxonomy screen.
      if (lc.required && text === undefined)
        add('required-empty', token.id, `${label} is required but hidden. Show it or stop requiring it on the Taxonomy screen.`, { columnId: lc.columnId })
      continue
    }
    if (cell && 'unknown' in cell && cell.unknown.trim()) {
      add('unknown-word', token.id, `"${cell.unknown}" isn't a ${label} word yet`, { columnId: lc.columnId })
    } else if (cell && 'wordId' in cell && !index.words.has(cell.wordId)) {
      add('unknown-word', token.id, `A ${label} word was removed from the taxonomy`, { columnId: lc.columnId })
    } else if (cell && 'wordId' in cell) {
      const { word } = index.words.get(cell.wordId)!
      if (!wordAllowedIn(word, layer.id)) {
        const allowed = [...index.layers.values()].filter((l) => wordAllowedIn(word, l.id)).map((l) => l.name)
        add('word-not-in-layer', token.id, `${label} word "${word.text}" is limited to ${allowed.join(', ') || 'other layers'}`, {
          columnId: lc.columnId,
        })
      }
    }
    if (lc.required && text === undefined) add('required-empty', token.id, `${label} is required`, { columnId: lc.columnId })
    // A word's text goes into the name as it is, so a blank one leaves an empty part.
    if (text !== undefined && !text.trim())
      add('invalid-name', token.id, `The ${label} word is blank, so the name has an empty part. Give the word some text.`, { columnId: lc.columnId })
    else if (text !== undefined && text !== text.trim())
      add('invalid-name', token.id, `The ${label} word "${text}" starts or ends with a space`, { columnId: lc.columnId })
  }
}

function checkAlias(token: Token, tokens: Map<TokenId, TokenAnalysis>, type: TypeResolution, add: Add) {
  const value = token.values[DEFAULT_MODE]
  if (value?.kind !== 'alias') return
  const target = tokens.get(value.tokenId)
  if (!target) return add('alias-missing', token.id, 'Alias points to a token that no longer exists')
  if (type.type && target.type.type && type.type !== target.type.type)
    add('alias-type-mismatch', token.id, `A ${type.type} token can't point to a ${target.type.type} token (${target.name})`, {
      relatedTokenIds: [target.token.id],
    })
}

/** The tokens a token's value depends on: its alias target, or the tokens its composite value refers to. */
function dependencies(token: Token, tokens: Map<TokenId, TokenAnalysis>): TokenId[] {
  const value = token.values[DEFAULT_MODE]
  if (value?.kind === 'alias') return tokens.has(value.tokenId) ? [value.tokenId] : []
  if (value?.kind !== 'literal') return []
  // A composite that refers to itself is already reported as reference-missing.
  return referencedIds(value.value).filter((id) => id !== token.id && tokens.has(id))
}

/**
 * Find tokens whose aliases and references lead back to themselves, through
 * any mix of aliases and composite references. Tokens that only lead into a
 * loop are not part of it and aren't flagged. Uses Tarjan's strongly
 * connected components, so each token is visited once. The walk keeps its own
 * stack rather than recursing, so a very long chain can't overflow the call stack.
 */
function checkLoops(tokens: Map<TokenId, TokenAnalysis>, add: Add) {
  const deps = new Map<TokenId, TokenId[]>()
  for (const [id, t] of tokens) deps.set(id, dependencies(t.token, tokens))

  const indexOf = new Map<TokenId, number>()
  const low = new Map<TokenId, number>()
  const stack: TokenId[] = []
  const onStack = new Set<TokenId>()
  let next = 0

  const enter = (id: TokenId) => {
    indexOf.set(id, next)
    low.set(id, next)
    next++
    stack.push(id)
    onStack.add(id)
  }

  /** Called once every dependency of `id` is done: report its loop if `id` starts one. */
  const finish = (id: TokenId) => {
    if (low.get(id) !== indexOf.get(id)) return
    const loop: TokenId[] = []
    let member: TokenId
    do {
      member = stack.pop()!
      onStack.delete(member)
      loop.push(member)
    } while (member !== id)
    // A single token is a loop only if it points at itself, which only an alias can do here.
    if (loop.length === 1 && !deps.get(id)!.includes(id)) return
    const allAliases = loop.every((m) => tokens.get(m)!.token.values[DEFAULT_MODE]?.kind === 'alias')
    const message = allAliases ? 'Alias chain loops back to this token' : 'References loop back to this token'
    for (const m of loop) add('alias-circular', m, message, { relatedTokenIds: loop.filter((o) => o !== m) })
  }

  for (const start of tokens.keys()) {
    if (indexOf.has(start)) continue
    // Each frame is a token and how many of its dependencies have been looked at.
    const walk: { id: TokenId; next: number }[] = [{ id: start, next: 0 }]
    enter(start)
    while (walk.length) {
      const frame = walk[walk.length - 1]!
      const list = deps.get(frame.id)!
      if (frame.next < list.length) {
        const dep = list[frame.next++]!
        if (!indexOf.has(dep)) {
          enter(dep)
          walk.push({ id: dep, next: 0 })
        } else if (onStack.has(dep)) {
          low.set(frame.id, Math.min(low.get(frame.id)!, indexOf.get(dep)!))
        }
        continue
      }
      walk.pop()
      finish(frame.id)
      const parent = walk[walk.length - 1]
      if (parent) low.set(parent.id, Math.min(low.get(parent.id)!, low.get(frame.id)!))
    }
  }
}

function checkNames(tokens: Map<TokenId, TokenAnalysis>, add: Add) {
  const byName = new Map<string, TokenAnalysis[]>()
  const byLower = new Map<string, TokenAnalysis[]>()
  for (const t of tokens.values()) {
    if (!t.name) continue
    byName.set(t.name, [...(byName.get(t.name) ?? []), t])
    const lower = t.name.toLowerCase()
    byLower.set(lower, [...(byLower.get(lower) ?? []), t])
  }
  for (const [name, group] of byName) {
    if (group.length < 2) continue
    for (const t of group)
      add('duplicate-name', t.token.id, `Another token is also named ${name}`, {
        relatedTokenIds: group.filter((o) => o !== t).map((o) => o.token.id),
      })
  }
  for (const group of byLower.values()) {
    const distinct = new Set(group.map((t) => t.name))
    if (distinct.size < 2) continue
    for (const t of group) {
      const others = group.filter((o) => o.name !== t.name)
      add('case-collision', t.token.id, `Differs only by case from ${others.map((o) => o.name).join(', ')}`, {
        relatedTokenIds: others.map((o) => o.token.id),
      })
    }
  }
}

/**
 * In nested JSON a token can't also be a group. `background-primary` and
 * `background-primary-hover` conflict because `primary` would be both.
 */
function checkPathConflicts(tokens: Map<TokenId, TokenAnalysis>, add: Add) {
  const byPath = new Map<string, TokenAnalysis>()
  for (const t of tokens.values()) if (t.path.length) byPath.set(t.exportPath.join('.'), t)
  const children = new Map<TokenAnalysis, TokenAnalysis[]>()
  for (const t of tokens.values()) {
    for (let i = 1; i < t.exportPath.length; i++) {
      const parent = byPath.get(t.exportPath.slice(0, i).join('.'))
      if (parent && parent !== t) children.set(parent, [...(children.get(parent) ?? []), t])
    }
  }
  for (const [parent, kids] of children) {
    const first = kids[0]!.name
    const more = kids.length > 1 ? ` and ${kids.length - 1} more` : ''
    add(
      'path-conflict',
      parent.token.id,
      `${parent.name} is a token, but ${first}${more} need${kids.length > 1 ? '' : 's'} it to be a group. Add a word to ${parent.name} (such as "idle"), write it as $root, or export flat names.`,
      { relatedTokenIds: kids.map((k) => k.token.id) },
    )
  }
}
