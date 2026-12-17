// Pasting a list of token names: split each name into words, match the words
// to a layer's columns in order, and turn the result into tokens.
//
// Matching prefers known words, and the longest one, so `extra-small` stays one
// word when the taxonomy has it. A word the taxonomy doesn't have goes into the
// next free column. When it could fit more than one, the match is marked
// unclear so the person can pick. Choices are made once per word and apply to
// every name that uses it.

import { addWord, findWord, makeId, type IdMaker } from './projectOps'
import { indexProject, tokenName, wordAllowedIn } from './naming'
import { NAME_SEPARATOR, type Cell, type Layer, type Project, type Token } from './types'

// ---------- reading the pasted text ----------

/**
 * The names in pasted text, one per line (commas and semicolons also separate).
 * Accepts CSS custom properties (`--color-bg: #fff;`), Sass variables
 * (`$color-bg`), a `:root { … }` block, quoted strings and blank lines.
 * Duplicates are kept once.
 *
 * A declaration's value is dropped before anything is split on commas, so
 * font stacks and `rgba()` don't turn into names. A value that carries on to
 * the next line (after a trailing comma or inside brackets) is dropped too,
 * up to the next declaration. Comments, including ones over several lines,
 * are left out.
 */
/** A line that starts a declaration: `--name:`, `$name:` or `@name:`. */
const DECLARATION = /^(--|\$|@)[\w-]+\s*:/

export function parseNameList(text: string): string[] {
  const out: string[] = []
  const seen = new Set<string>()
  const add = (raw: string) => {
    let name = raw.trim()
    name = name.replace(/^var\(\s*/, '').replace(/\)$/, '')
    name = name.replace(/^["'`]|["'`]$/g, '').replace(/^(--|\$|@)/, '').trim()
    if (!name || seen.has(name)) return
    seen.add(name)
    out.push(name)
  }
  const brackets = (s: string) => (s.match(/[([]/g)?.length ?? 0) - (s.match(/[)\]]/g)?.length ?? 0)

  // While a declaration's value carries on past the end of a line.
  let inValue = false
  let depth = 0
  const valueGoesOn = (value: string, endsStatement: boolean) => {
    depth += brackets(value)
    const v = value.trim()
    return !endsStatement && (depth > 0 || v === '' || v.endsWith(','))
  }

  // Inside a /* … */ comment, which can span lines.
  let inComment = false
  const withoutComments = (line: string) => {
    let kept = ''
    let rest = line
    while (rest) {
      const at = rest.indexOf(inComment ? '*/' : '/*')
      if (at < 0) {
        if (!inComment) kept += rest
        break
      }
      if (!inComment) kept += rest.slice(0, at)
      rest = rest.slice(at + 2)
      inComment = !inComment
    }
    return kept
  }

  for (const line of text.split(/\r\n?|\n/)) {
    const parts = withoutComments(line).split(';')
    parts.forEach((part, i) => {
      const endsStatement = i < parts.length - 1
      const piece = part.trim()
      // A value left open (an unclosed bracket, or nothing after the colon) ends where the next declaration starts.
      if (inValue && !DECLARATION.test(piece)) {
        inValue = valueGoesOn(piece, endsStatement)
        return
      }
      inValue = false
      depth = 0
      if (!piece || piece.startsWith('//') || piece.startsWith('/*') || piece.startsWith('*')) return
      // A selector line such as `:root {`, and the closing brace.
      if (piece.endsWith('{') || piece === '}') return
      const colon = piece.indexOf(':')
      if (colon >= 0) {
        add(piece.slice(0, colon))
        inValue = valueGoesOn(piece.slice(colon + 1), endsStatement)
      } else {
        // var(--name, fallback): the fallback is a value, not a name.
        for (const name of piece.replace(/var\(\s*(--[^,)\s]+)[^)]*\)/g, 'var($1)').split(',')) add(name)
      }
    })
  }
  return out
}

/** A name's words, split on `-`, `.`, `/`, `_` and spaces. */
export function splitName(name: string): string[] {
  return name.split(/[-./_\s]+/).filter(Boolean)
}

// ---------- choices made in review ----------

/**
 * What to do with a word the taxonomy doesn't have, keyed by the word in lower
 * case. Every choice names a column, which also fixes where the word goes.
 */
export type WordChoice =
  | { action: 'add'; columnId: string } // add it to the column's words
  | { action: 'flag'; columnId: string } // keep it as an unknown, flagged word
  | { action: 'replace'; columnId: string; wordId: string } // use an existing word instead

export type WordChoices = Record<string, WordChoice>

export const wordKey = (text: string) => text.toLowerCase()

// ---------- matching ----------

export type MatchedCell = {
  columnId: string
  /** The text as it will appear in the name. */
  text: string
  /** `word`: already in the taxonomy. `add`, `flag`, `replace`: settled by a choice. `unknown`: no choice yet. */
  kind: 'word' | 'add' | 'flag' | 'replace' | 'unknown'
  wordId?: string
  /** A known word limited to other layers: it's added, and flagged. */
  misplaced?: boolean
  /** The word as pasted, before a replacement. */
  pasted: string
}

export type NameMatch = {
  /** The name as pasted. */
  input: string
  /** Namespace and layer name, which every name in the layer starts with. */
  prefix: string[]
  cells: MatchedCell[]
  /**
   * Unknown words with more than one column they could go in, keyed by word.
   * Only reported where no choice has fixed the column.
   */
  unclear: Record<string, string[]>
  /** Words with no column left for them. They would be dropped from the name. */
  dropped: string[]
  /** The resulting name. */
  name: string
  /** Another token in the project already has this name. */
  exists: boolean
  /** An earlier pasted name gives the same result. */
  duplicate: boolean
}

type Entry = { text: string; kind: MatchedCell['kind']; wordId?: string; /** Limited to other layers. */ misplaced?: boolean }

const KNOWN = 10 // per word part matched to a known word
const LONGER = 1 // per extra part in one known word, so the longest match wins
const MISPLACED = -2 // a known word limited to other layers, so a column that allows it wins
const UNKNOWN = -1 // a word the column doesn't have
const DROP = -20 // a word with nowhere to go

/**
 * Match pasted names to a layer's columns. `known`, when given for a name,
 * already says which word goes in which column (by column ID), as this tool's
 * own export data does; those names skip matching. `withValues` says the names
 * are tokens with values of their own (a JSON paste), not just names.
 */
export function matchNames(
  project: Project,
  layerId: string,
  names: string[],
  choices: WordChoices = {},
  known: (Record<string, string> | undefined)[] = [],
  withValues = false,
): NameMatch[] {
  const layer = project.layers.find((l) => l.id === layerId)
  if (!layer) return []
  const columns = layer.columns.filter((lc) => !lc.hidden).map((lc) => lc.columnId)
  const lexicon = buildLexicon(project, layerId, columns, choices)
  const prefix = namePrefix(project, layer)
  const index = indexProject(project)
  const existing = new Set(project.tokens.map((t) => tokenName(project, t, index)))
  const seen = new Set<string>()
  // Matching ignores case, so a new word pasted as both "BG" and "bg" is one
  // word: every name gets the spelling it first appears in, and it's added once.
  const spelling = new Map<string, string>()
  const firstSpelling = (c: MatchedCell): MatchedCell => {
    if (c.kind !== 'add') return c
    const key = `${c.columnId}\n${wordKey(c.text)}`
    const first = spelling.get(key)
    if (first === undefined) spelling.set(key, c.text)
    return first === undefined || first === c.text ? c : { ...c, text: first }
  }

  return names.map((input, i) => {
    const given = known[i]
    const matched = given ? place(given, columns, lexicon) : align(stripPrefix(splitName(input), prefix), columns, lexicon)
    const nameOf = (cells: MatchedCell[]) => [...prefix, ...cells.map((c) => c.text)].join(NAME_SEPARATOR)
    let cells = matched.cells.map(firstSpelling)
    // Pasted tokens (JSON) bring their own values, so two that differ only in
    // a word's case stay two tokens, each with its own spelling, rather than
    // the second becoming a repeat that can't be added. Pasted names are
    // plain text, so a repeat there is just the same name twice.
    if (withValues && seen.has(nameOf(cells)) && !seen.has(nameOf(matched.cells))) cells = matched.cells
    const dropped = matched.dropped
    const unclear = given ? {} : findUnclear(cells, columns)
    const name = nameOf(cells)
    const duplicate = seen.has(name)
    seen.add(name)
    return { input, prefix, cells, unclear, dropped, name, exists: existing.has(name), duplicate }
  })
}

/** Per column, the words it knows (by lower-case text), including words settled by a choice. */
function buildLexicon(project: Project, layerId: string, columns: string[], choices: WordChoices): Map<string, Map<string, Entry>> {
  const lexicon = new Map<string, Map<string, Entry>>()
  for (const columnId of columns) {
    const words = new Map<string, Entry>()
    for (const w of project.columns.find((c) => c.id === columnId)?.words ?? []) words.set(wordKey(w.text), { text: w.text, kind: 'word', wordId: w.id, misplaced: !wordAllowedIn(w, layerId) })
    lexicon.set(columnId, words)
  }
  for (const [key, choice] of Object.entries(choices)) {
    const words = lexicon.get(choice.columnId)
    if (!words || words.has(key)) continue
    if (choice.action === 'replace') {
      const w = project.columns.find((c) => c.id === choice.columnId)?.words.find((x) => x.id === choice.wordId)
      if (w) words.set(key, { text: w.text, kind: 'replace', wordId: w.id, misplaced: !wordAllowedIn(w, layerId) })
    } else {
      words.set(key, { text: '', kind: choice.action }) // text comes from the pasted word
    }
  }
  return lexicon
}

/** The namespace and, if the layer is in its names, the layer name: pasted names may start with them. */
function namePrefix(project: Project, layer: Layer): string[] {
  const prefix: string[] = []
  if (project.namespace?.trim()) prefix.push(project.namespace.trim())
  if (layer.includeInName && layer.name) prefix.push(layer.name)
  return prefix
}

function stripPrefix(parts: string[], prefix: string[]): string[] {
  let rest = parts
  for (const p of prefix) {
    const words = splitName(p)
    if (words.every((w, i) => wordKey(rest[i] ?? '') === wordKey(w))) rest = rest.slice(words.length)
  }
  return rest
}

/**
 * Best placement of the parts into the columns, in order. A column can take a
 * known word made of one or more parts, one unknown part, or nothing. A part
 * that can't be placed is dropped, at a high cost.
 */
function align(parts: string[], columns: string[], lexicon: Map<string, Map<string, Entry>>): { cells: MatchedCell[]; dropped: string[] } {
  const n = parts.length
  const m = columns.length
  type Step = { score: number; move: 'known' | 'unknown' | 'skip' | 'drop' | 'end'; take: number; entry?: Entry }
  const memo: Step[][] = Array.from({ length: n + 1 }, () => Array<Step>(m + 1))

  const best = (i: number, j: number): Step => {
    const hit = memo[i]![j]
    if (hit) return hit
    let result: Step = { score: 0, move: 'end', take: 0 }
    if (i < n) {
      const options: Step[] = []
      if (j < m) {
        const words = lexicon.get(columns[j]!)!
        // Longest known word first, so ties go to the longer word.
        for (let k = n; k > i; k--) {
          const entry = words.get(wordKey(parts.slice(i, k).join(NAME_SEPARATOR)))
          if (entry) options.push({ score: KNOWN * (k - i) + LONGER * (k - i - 1) + (entry.misplaced ? MISPLACED : 0) + best(k, j + 1).score, move: 'known', take: k - i, entry })
        }
        options.push({ score: UNKNOWN + best(i + 1, j + 1).score, move: 'unknown', take: 1 })
        options.push({ score: best(i, j + 1).score, move: 'skip', take: 0 })
      }
      options.push({ score: DROP + best(i + 1, j).score, move: 'drop', take: 1 })
      result = options.reduce((a, b) => (b.score > a.score ? b : a))
    }
    memo[i]![j] = result
    return result
  }

  const cells: MatchedCell[] = []
  const dropped: string[] = []
  let i = 0
  let j = 0
  while (i < n) {
    const step = best(i, j)
    const pasted = parts.slice(i, i + step.take).join(NAME_SEPARATOR)
    if (step.move === 'known') {
      const e = step.entry!
      cells.push({ columnId: columns[j]!, text: e.text || pasted, kind: e.kind, wordId: e.wordId, ...(e.misplaced ? { misplaced: true } : {}), pasted })
      j++
    } else if (step.move === 'unknown') {
      cells.push({ columnId: columns[j]!, text: pasted, kind: 'unknown', pasted })
      j++
    } else if (step.move === 'skip') j++
    else if (step.move === 'drop') dropped.push(pasted)
    else break
    i += step.take
  }
  return { cells, dropped }
}

/** Cells for words whose columns are already known. Words in columns the layer doesn't show are dropped. */
function place(given: Record<string, string>, columns: string[], lexicon: Map<string, Map<string, Entry>>): { cells: MatchedCell[]; dropped: string[] } {
  const cells: MatchedCell[] = []
  for (const columnId of columns) {
    const pasted = given[columnId]?.trim()
    if (!pasted) continue
    const e = lexicon.get(columnId)!.get(wordKey(pasted))
    cells.push(e ? { columnId, text: e.text || pasted, kind: e.kind, wordId: e.wordId, ...(e.misplaced ? { misplaced: true } : {}), pasted } : { columnId, text: pasted, kind: 'unknown', pasted })
  }
  const dropped = Object.entries(given)
    .filter(([id, text]) => !columns.includes(id) && text.trim())
    .map(([, text]) => text)
  return { cells, dropped }
}

/**
 * An unknown word is unclear when the gap it sits in, between the placed words
 * either side, has more free columns than unknown words.
 */
function findUnclear(cells: MatchedCell[], columns: string[]): Record<string, string[]> {
  const unclear: Record<string, string[]> = {}
  const at = cells.map((c) => columns.indexOf(c.columnId))
  for (let x = 0; x < cells.length; x++) {
    if (cells[x]!.kind !== 'unknown') continue
    let a = x - 1
    while (a >= 0 && cells[a]!.kind === 'unknown') a--
    let b = x + 1
    while (b < cells.length && cells[b]!.kind === 'unknown') b++
    const from = a >= 0 ? at[a]! + 1 : 0
    const to = b < cells.length ? at[b]! : columns.length
    const unknowns = b - a - 1
    if (to - from > unknowns) unclear[wordKey(cells[x]!.text)] = columns.slice(from, to)
  }
  return unclear
}

// ---------- review ----------

/** One unknown word across every pasted name, for the review list. */
export type PastedWord = {
  key: string
  text: string
  /** Names using the word. */
  count: number
  /** The column it was matched to most often. */
  columnId: string
  /** Columns it could go in, when at least one name left it unclear. */
  options?: string[]
}

/** The unknown words in a first match (made without choices), most used first. */
export function pastedWords(matches: NameMatch[]): PastedWord[] {
  type Tally = { text: string; count: number; columns: Map<string, number>; options?: Set<string> }
  const byKey = new Map<string, Tally>()
  for (const m of matches) {
    for (const c of m.cells) {
      if (c.kind !== 'unknown') continue
      const key = wordKey(c.text)
      const w: Tally = byKey.get(key) ?? { text: c.text, count: 0, columns: new Map() }
      w.count++
      w.columns.set(c.columnId, (w.columns.get(c.columnId) ?? 0) + 1)
      const options = m.unclear[key]
      if (options) w.options = new Set([...(w.options ?? []), ...options])
      byKey.set(key, w)
    }
  }
  return [...byKey.entries()]
    .map(([key, w]) => ({
      key,
      text: w.text,
      count: w.count,
      columnId: [...w.columns.entries()].sort((a, b) => b[1] - a[1])[0]![0],
      ...(w.options ? { options: [...w.options] } : {}),
    }))
    .sort((a, b) => b.count - a.count || a.text.localeCompare(b.text))
}

/** The starting choice for each word: add it to the column it was matched to. */
export function defaultChoices(words: PastedWord[]): WordChoices {
  return Object.fromEntries(words.map((w) => [w.key, { action: 'add', columnId: w.columnId } satisfies WordChoice]))
}

/** Whether a match can be added as is. Names that exist, repeat or lose words are left out by default. */
export const addableByDefault = (m: NameMatch) => !m.exists && !m.duplicate && m.dropped.length === 0 && m.cells.length > 0

/** Whether a match can be added at all. */
export const canAdd = (m: NameMatch) => !m.exists && !m.duplicate && m.cells.length > 0

// ---------- applying ----------

/**
 * Add the matches' new words to the taxonomy, then a draft token for each, at
 * the end of the layer. Values start as placeholders and types come from the
 * type rules. Returns the new project and the new token IDs.
 */
export function applyPaste(
  project: Project,
  layerId: string,
  matches: NameMatch[],
  newId: IdMaker = makeId,
): { project: Project; tokenIds: string[] } {
  // Only words a kept name uses are added. addWord leaves a word the column has alone.
  let p = project
  for (const m of matches) for (const c of m.cells) if (c.kind === 'add') p = addWord(p, c.columnId, c.text, newId).project

  const tokens: Token[] = matches.map((m) => {
    const cells: Record<string, Cell> = {}
    for (const c of m.cells) {
      if (c.wordId) cells[c.columnId] = { wordId: c.wordId }
      else {
        const word = c.kind === 'add' ? findWord(p, c.columnId, c.text) : undefined
        cells[c.columnId] = word ? { wordId: word.id } : { unknown: c.text }
      }
    }
    return { id: newId('tok'), layerId, cells, values: {}, status: 'draft' }
  })

  let at = -1
  p.tokens.forEach((t, i) => t.layerId === layerId && (at = i))
  const list = [...p.tokens]
  list.splice(at < 0 ? list.length : at + 1, 0, ...tokens)
  return { project: { ...p, tokens: list }, tokenIds: tokens.map((t) => t.id) }
}
