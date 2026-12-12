// Presets: starting taxonomies written as plain data, turned into a project here.
// A definition refers to columns and words by text, so it stays readable; the
// project it builds uses IDs like any other.

import { makeId, PROJECT_FORMAT_VERSION, type IdMaker } from '../projectOps'
import type { Column, Layer, Project, Token, TokenType, TokenValue, TypeRule } from '../types'

/** A word as text, or as text with a description. */
export type PresetWord = string | readonly [text: string, description: string]

export type PresetDefinition = {
  id: string
  /** Shown on the start screen. */
  name: string
  summary: string
  /** Where the taxonomy comes from, shown with the preset. */
  credit: { text: string; url: string }
  projectName: string
  namespace?: string
  columns: readonly { id: string; label: string; help?: string; words: readonly PresetWord[] }[]
  layers: readonly {
    name: string
    includeInName?: boolean
    columns: readonly { column: string; required?: boolean; group?: string }[]
  }[]
  /** Each rule: column id → word text, all of which must match. */
  typeRules: readonly { when: Readonly<Record<string, string>>; type: TokenType }[]
  /**
   * A few draft tokens to show the taxonomy in use, in row order. Cells are
   * column id → word text. An alias names an earlier example by its key.
   */
  examples?: readonly {
    key: string
    layer: string
    cells: Readonly<Record<string, string>>
    value?: { alias: string } | { literal: unknown }
    description?: string
  }[]
}

const wordText = (w: PresetWord) => (typeof w === 'string' ? w : w[0])

/** Build a new project from a preset. Throws if the definition refers to a column or word it doesn't have. */
export function buildPreset(def: PresetDefinition, newId: IdMaker = makeId): Project {
  const columnIds = new Map<string, string>()
  const wordIds = new Map<string, Map<string, string>>()

  const columns: Column[] = def.columns.map((c) => {
    if (columnIds.has(c.id)) throw new Error(`Preset ${def.id}: column "${c.id}" appears twice`)
    const id = newId('col')
    columnIds.set(c.id, id)
    const ids = new Map<string, string>()
    wordIds.set(c.id, ids)
    return {
      id,
      label: c.label,
      ...(c.help ? { help: c.help } : {}),
      words: c.words.map((w) => {
        const text = wordText(w)
        if (ids.has(text)) throw new Error(`Preset ${def.id}: word "${text}" appears twice in column "${c.id}"`)
        const wordId = newId('word')
        ids.set(text, wordId)
        return typeof w === 'string' ? { id: wordId, text } : { id: wordId, text, description: w[1] }
      }),
    }
  })

  const column = (key: string) => {
    const id = columnIds.get(key)
    if (!id) throw new Error(`Preset ${def.id}: no column "${key}"`)
    return id
  }
  const word = (key: string, text: string) => {
    const id = wordIds.get(key)?.get(text)
    if (!id) throw new Error(`Preset ${def.id}: column "${key}" has no word "${text}"`)
    return id
  }

  const layers: Layer[] = def.layers.map((l) => ({
    id: newId('layer'),
    name: l.name,
    includeInName: l.includeInName ?? false,
    columns: l.columns.map((lc) => ({
      columnId: column(lc.column),
      required: lc.required ?? false,
      hidden: false,
      ...(lc.group ? { group: lc.group } : {}),
    })),
  }))

  const typeRules: TypeRule[] = def.typeRules.map((r) => ({
    id: newId('rule'),
    when: Object.entries(r.when).map(([key, text]) => ({ columnId: column(key), wordId: word(key, text) })),
    type: r.type,
  }))

  const layerIds = new Map(def.layers.map((l, i) => [l.name, layers[i]!.id]))
  const tokenIds = new Map<string, string>()
  const tokens: Token[] = (def.examples ?? []).map((ex) => {
    const layerId = layerIds.get(ex.layer)
    if (!layerId) throw new Error(`Preset ${def.id}: no layer "${ex.layer}"`)
    if (tokenIds.has(ex.key)) throw new Error(`Preset ${def.id}: example "${ex.key}" appears twice`)
    let value: TokenValue | undefined
    if (ex.value && 'alias' in ex.value) {
      const target = tokenIds.get(ex.value.alias)
      if (!target) throw new Error(`Preset ${def.id}: example "${ex.key}" aliases "${ex.value.alias}", which isn't an earlier example`)
      value = { kind: 'alias', tokenId: target }
    } else if (ex.value) {
      value = { kind: 'literal', value: ex.value.literal }
    }
    const id = newId('tok')
    tokenIds.set(ex.key, id)
    const values: Token['values'] = value ? { default: value } : {}
    return {
      id,
      layerId,
      cells: Object.fromEntries(Object.entries(ex.cells).map(([key, text]) => [column(key), { wordId: word(key, text) }])),
      values,
      status: 'draft' as const,
      ...(ex.description ? { description: ex.description } : {}),
    }
  })

  return {
    formatVersion: PROJECT_FORMAT_VERSION,
    name: def.projectName,
    ...(def.namespace ? { namespace: def.namespace } : {}),
    columns,
    layers,
    typeRules,
    tokens,
    lastExportedNames: {},
  }
}
