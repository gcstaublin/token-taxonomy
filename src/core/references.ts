// References inside composite values (a border's color, a shadow's offset).
//
// People type them as `{token-name}`, the same way they write an alias. They
// are stored as `{@tokenId}`, so renaming a word, adding a namespace or
// switching between nested and flat output can't break them. At export each
// becomes the target's path in that file, such as `{color.orange.100}`.
//
// `{placeholder.color}` and other placeholder references stay as text and are
// rewritten to the placeholder's path for the chosen structure.

import { NAME_SEPARATOR, PLACEHOLDER_GROUP, TOKEN_TYPES, type TokenType } from './types'
import { parseReference } from './values'

const ID_PREFIX = '@'

/** Visit every string in a JSON-like value, returning a copy with replacements. */
function mapStrings(value: unknown, fn: (s: string) => string): unknown {
  if (typeof value === 'string') return fn(value)
  if (Array.isArray(value)) return value.map((v) => mapStrings(v, fn))
  if (value && typeof value === 'object') {
    const out: Record<string, unknown> = {}
    for (const [k, v] of Object.entries(value)) out[k] = mapStrings(v, fn)
    return out
  }
  return value
}

/** The token ID a stored reference points to, if it is an ID reference. */
export function referencedId(ref: string): string | undefined {
  return ref.startsWith(ID_PREFIX) ? ref.slice(ID_PREFIX.length) : undefined
}

/** The stored reference, without braces, to a token by its ID. */
export function referenceToId(id: string): string {
  return ID_PREFIX + id
}

/** The placeholder type a reference names, such as `placeholder.color`. */
export function referencedPlaceholder(ref: string): TokenType | undefined {
  const [group, type, ...rest] = ref.split('.')
  if (group !== PLACEHOLDER_GROUP || rest.length || !type) return undefined
  return (TOKEN_TYPES as readonly string[]).includes(type) ? (type as TokenType) : undefined
}

/**
 * The placeholder type a reference in a token file names, in either export
 * structure: `placeholder.color` (nested) or `placeholder-color` (flat).
 * Inside the project only the nested form is stored.
 */
export function placeholderInFile(ref: string): TokenType | undefined {
  const nested = referencedPlaceholder(ref)
  if (nested) return nested
  const prefix = PLACEHOLDER_GROUP + NAME_SEPARATOR
  if (!ref.startsWith(prefix)) return undefined
  const type = ref.slice(prefix.length)
  return (TOKEN_TYPES as readonly string[]).includes(type) ? (type as TokenType) : undefined
}

/** Typed text → stored form: `{token-name}` becomes `{@id}` when the name matches a token. */
export function encodeReferences(value: unknown, idForName: (name: string) => string | undefined): unknown {
  return mapStrings(value, (s) => {
    const ref = parseReference(s)
    if (ref === undefined || referencedPlaceholder(ref)) return s
    const id = idForName(ref)
    return id ? `{${ID_PREFIX}${id}}` : s
  })
}

/** Stored form → text for people or for a file: `{@id}` becomes whatever `textFor(id)` gives. */
export function decodeReferences(value: unknown, textFor: (id: string) => string | undefined): unknown {
  return mapStrings(value, (s) => {
    const ref = parseReference(s)
    const id = ref === undefined ? undefined : referencedId(ref)
    if (id === undefined) return s
    return `{${textFor(id) ?? `missing token ${id}`}}`
  })
}

/** Rewrite every reference with `fn`, which receives the reference without braces. */
export function rewriteReferences(value: unknown, fn: (ref: string) => string): unknown {
  return mapStrings(value, (s) => {
    const ref = parseReference(s)
    return ref === undefined ? s : `{${fn(ref)}}`
  })
}

/** The token IDs a value refers to, in order. */
export function referencedIds(value: unknown): string[] {
  const ids: string[] = []
  rewriteReferences(value, (ref) => {
    const id = referencedId(ref)
    if (id !== undefined) ids.push(id)
    return ref
  })
  return ids
}
