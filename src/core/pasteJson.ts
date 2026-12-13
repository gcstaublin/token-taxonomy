// Pasting token JSON: read the tokens in a DTCG file (or an older one), then
// add them to a layer with their types, values, aliases and descriptions.
//
// Names are matched to the layer's columns the same way pasted names are
// (see pasteNames.ts). When the file has this tool's own data in $extensions,
// its words go straight back into their columns.
//
// Nothing is dropped silently: whatever can't be brought in is reported, and
// other tools' $extensions are kept on the token.

import { convertLegacyValue } from './legacyValues'
import { applyPaste, type NameMatch } from './pasteNames'
import { encodeReferences, placeholderInFile, rewriteReferences } from './references'
import { indexProject, tokenPath } from './naming'
import { resolveType } from './typeRules'
import { parseReference } from './values'
import { makeId, type IdMaker } from './projectOps'
import {
  DEFAULT_MODE,
  EXTENSION_KEY,
  NAME_SEPARATOR,
  PLACEHOLDER_GROUP,
  ROOT_TOKEN,
  TOKEN_TYPES,
  type Project,
  type Token,
  type TokenType,
  type TokenValue,
} from './types'

/** One token read from pasted JSON. */
export type JsonToken = {
  /** Group path plus the token's own key, with `$root` left out. */
  path: string[]
  /** The type the file gives, directly or from a group. */
  type?: TokenType
  /** The value as written, after converting older formats. Undefined when there is none. */
  value?: unknown
  /** What was converted from an older format, if anything. */
  changes: string[]
  description?: string
  deprecated?: boolean | string
  /** Other tools' data, kept as is. */
  extensions?: Record<string, unknown>
  /** This tool's own data, when the file came from it. */
  tool?: { layer?: string; columns: Record<string, string>; status?: 'draft' | 'approved'; owner?: string; notes?: string }
}

/** Something about the file worth telling the person, such as what couldn't be brought in. */
export type JsonNote = { path?: string; message: string }

export type JsonRead = { ok: true; tokens: JsonToken[]; notes: JsonNote[] } | { ok: false; error: string }

const isObject = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v)
const isType = (t: unknown): t is TokenType => typeof t === 'string' && (TOKEN_TYPES as readonly string[]).includes(t)

/** Whether pasted text looks like JSON rather than a list of names. */
export const looksLikeJson = (text: string) => /^\s*[{[]/.test(text)

/** Keys an older (pre-$) token can have besides `value`. */
const LEGACY_KEYS = new Set(['value', 'type', 'description', 'comment', 'attributes', 'deprecated', 'extensions', 'name'])

/** Read the tokens in pasted JSON. */
export function readTokenJson(text: string): JsonRead {
  let root: unknown
  try {
    root = JSON.parse(text)
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : String(e) }
  }
  if (!isObject(root)) return { ok: false, error: 'Token JSON must be an object of groups and tokens' }

  const tokens: JsonToken[] = []
  const notes: JsonNote[] = []
  let legacy = 0
  let placeholders = 0

  const walk = (node: Record<string, unknown>, path: string[], inheritedType?: string) => {
    const where = path.join('.')
    const groupType = typeof node.$type === 'string' ? node.$type : inheritedType
    for (const key of ['$extends', '$ref']) if (key in node) notes.push({ path: where, message: `${key} isn't supported yet, so this group was read without it` })

    for (const [key, child] of Object.entries(node)) {
      if (key.startsWith('$') && key !== ROOT_TOKEN) continue
      if (!isObject(child)) continue
      const childPath = key === ROOT_TOKEN ? path : [...path, key]
      // This tool's generated placeholder tokens: values pointing to them become placeholders again.
      // Nested export puts them in a placeholder group; flat export names them placeholder-<type>.
      if (childPath[0] === PLACEHOLDER_GROUP && childPath.length <= 2 && ('$value' in child || isObject(child))) {
        if ('$value' in child) placeholders++
        else walk(child, childPath, groupType)
        continue
      }
      if (childPath.length === 1 && '$value' in child && placeholderInFile(key)) {
        placeholders++
        continue
      }
      if ('$value' in child) tokens.push(readToken(child, childPath, groupType, '$', notes))
      else if ('value' in child && Object.keys(child).every((k) => LEGACY_KEYS.has(k))) {
        legacy++
        tokens.push(readToken(child, childPath, groupType, '', notes))
      } else walk(child, childPath, groupType)
    }
  }
  walk(root, [])

  if (legacy) notes.unshift({ message: `${legacy} token${legacy === 1 ? '' : 's'} used the older format (value and type without $), and ${legacy === 1 ? 'was' : 'were'} read the same way` })
  if (placeholders) notes.push({ message: `The ${PLACEHOLDER_GROUP} tokens were left out: they're generated at export. Values pointing to them become placeholders.` })
  return { ok: true, tokens, notes }
}

function readToken(node: Record<string, unknown>, path: string[], inheritedType: string | undefined, prefix: '$' | '', notes: JsonNote[]): JsonToken {
  const where = path.join('.')
  const get = (key: string) => node[`${prefix}${key}`]
  const rawType = get('type') ?? inheritedType
  const type = isType(rawType) ? rawType : undefined
  if (rawType !== undefined && !type) notes.push({ path: where, message: `"${String(rawType)}" isn't a type in the spec, so the type rules decide instead` })

  const token: JsonToken = { path, type, changes: [] }
  const raw = get('value')
  if (isObject(raw) && type && !['color', 'dimension', 'duration', 'border', 'transition', 'shadow', 'typography', 'strokeStyle'].includes(type)) {
    notes.push({ path: where, message: 'The value is an object this type can\'t have, perhaps one value per mode. Modes come later, so it was kept as is for you to fix.' })
  }
  if (type && raw !== undefined) {
    const c = convertLegacyValue(type, raw)
    token.value = c.value
    token.changes = c.changes
  } else token.value = raw

  const description = get('description') ?? (prefix === '' ? node.comment : undefined)
  if (typeof description === 'string' && description.trim()) token.description = description.trim()
  const deprecated = get('deprecated')
  if (deprecated === true || (typeof deprecated === 'string' && deprecated.trim())) token.deprecated = deprecated

  const extensions = get('extensions')
  if (isObject(extensions)) {
    const { [EXTENSION_KEY]: ours, ...others } = extensions
    if (Object.keys(others).length) token.extensions = others
    if (isObject(ours)) {
      const columns: Record<string, string> = {}
      if (isObject(ours.columns)) for (const [k, v] of Object.entries(ours.columns)) if (typeof v === 'string') columns[k] = v
      token.tool = { columns }
      if (typeof ours.layer === 'string') token.tool.layer = ours.layer
      if (ours.status === 'draft' || ours.status === 'approved') token.tool.status = ours.status
      if (typeof ours.owner === 'string') token.tool.owner = ours.owner
      if (typeof ours.notes === 'string') token.tool.notes = ours.notes
    }
    const modes = Object.keys(others).filter((k) => /mode/i.test(k) || (isObject(others[k]) && Object.keys(others[k] as object).some((x) => /mode/i.test(x))))
    if (modes.length) notes.push({ path: where, message: `Has mode values in $extensions (${modes.join(', ')}). Only the main value was brought in; the modes are kept in $extensions.` })
  }
  if (prefix === '' && isObject(node.attributes)) notes.push({ path: where, message: 'Its attributes were left out (an older Style Dictionary field)' })
  return token
}

// ---------- matching inputs ----------

/** The name to match for each token: its path, as one name. */
export const jsonNames = (tokens: JsonToken[]) => tokens.map((t) => t.path.join(NAME_SEPARATOR))

/**
 * For tokens with this tool's data, which word goes in which column, keyed by
 * column ID. Columns are found by label, ignoring case.
 */
export function jsonKnownColumns(project: Project, tokens: JsonToken[]): (Record<string, string> | undefined)[] {
  const byLabel = new Map(project.columns.map((c) => [c.label.toLowerCase(), c.id]))
  return tokens.map((t) => {
    if (!t.tool || !Object.keys(t.tool.columns).length) return undefined
    const out: Record<string, string> = {}
    for (const [label, text] of Object.entries(t.tool.columns)) out[byLabel.get(label.toLowerCase()) ?? `?${label}`] = text
    return out
  })
}

// ---------- applying ----------

/**
 * Add pasted JSON tokens to a layer. Each match goes with the JSON token at
 * the same position. Aliases point to other pasted tokens or to tokens already
 * in the project, by path (`color.fill.primary`) or name (`color-fill-primary`).
 * An alias that matches nothing stays as text, so validation flags it, and is
 * listed in `unresolved` by the item's position.
 */
export function applyJsonPaste(
  project: Project,
  layerId: string,
  items: { match: NameMatch; token: JsonToken }[],
  newId: IdMaker = makeId,
): { project: Project; tokenIds: string[]; unresolved: { index: number; ref: string }[] } {
  const { project: p, tokenIds } = applyPaste(project, layerId, items.map((i) => i.match), newId)

  // Every way an alias might name a token: pasted paths first, then the project's.
  const ids = new Map<string, string>()
  const remember = (key: string, id: string) => !ids.has(key) && ids.set(key, id)
  items.forEach((item, i) => {
    remember(item.token.path.join('.'), tokenIds[i]!)
    remember(item.token.path.join(NAME_SEPARATOR), tokenIds[i]!)
  })
  const index = indexProject(p)
  for (const t of p.tokens) {
    const path = tokenPath(p, t, index)
    remember(path.join('.'), t.id)
    remember(path.join(NAME_SEPARATOR), t.id)
  }
  const unresolved: { index: number; ref: string }[] = []
  const updates = new Map<string, Token>()
  items.forEach((item, i) => {
    const idFor = (ref: string) => {
      // Nested export with $root writes a reference to a root token as {group.$root}.
      const rootSuffix = `.${ROOT_TOKEN}`
      const id = ids.get(ref.endsWith(rootSuffix) ? ref.slice(0, -rootSuffix.length) : ref)
      if (!id && !placeholderInFile(ref)) unresolved.push({ index: i, ref })
      return id
    }
    const base = p.tokens.find((t) => t.id === tokenIds[i])!
    const t = item.token
    const next: Token = { ...base, values: { [DEFAULT_MODE]: toValue(t.value, idFor) } }
    if (t.description) next.description = t.description
    if (t.deprecated) next.deprecated = t.deprecated
    if (t.extensions) next.otherExtensions = t.extensions
    if (t.tool?.status) next.status = t.tool.status
    if (t.tool?.owner) next.owner = t.tool.owner
    if (t.tool?.notes) next.notes = t.tool.notes
    // The file's type wins, but only needs storing when the type rules would say otherwise.
    if (t.type && resolveType(p, next).type !== t.type) next.typeOverride = t.type
    updates.set(next.id, next)
  })
  return { project: { ...p, tokens: p.tokens.map((t) => updates.get(t.id) ?? t) }, tokenIds, unresolved }
}

function toValue(value: unknown, idFor: (ref: string) => string | undefined): TokenValue {
  if (value === undefined) return { kind: 'placeholder' }
  const ref = parseReference(value)
  if (ref !== undefined) {
    if (placeholderInFile(ref)) return { kind: 'placeholder' }
    const id = idFor(ref)
    return id ? { kind: 'alias', tokenId: id } : { kind: 'literal', value }
  }
  // Placeholder references inside composites are stored in the nested form, whichever structure the file used.
  const nestedPlaceholders = rewriteReferences(value, (r) => {
    const type = placeholderInFile(r)
    return type ? `${PLACEHOLDER_GROUP}.${type}` : r
  })
  return { kind: 'literal', value: encodeReferences(nestedPlaceholders, idFor) }
}
