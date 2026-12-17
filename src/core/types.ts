// Data model for the token taxonomy tool.
// Cells, aliases and rules refer to IDs, not text, so renaming a word
// updates every name and alias without find and replace.

export const TOKEN_TYPES = [
  'color',
  'dimension',
  'fontFamily',
  'fontWeight',
  'duration',
  'cubicBezier',
  'number',
  'strokeStyle',
  'border',
  'transition',
  'shadow',
  'gradient',
  'typography',
] as const

export type TokenType = (typeof TOKEN_TYPES)[number]

export type TokenId = string

export type Project = {
  formatVersion: number
  name: string
  namespace?: string
  columns: Column[] // the shared pool
  layers: Layer[]
  typeRules: TypeRule[]
  tokens: Token[] // array order is row order
  lastExportedNames: Record<TokenId, string>
}

export type Column = { id: string; label: string; help?: string; words: Word[] }
export type Word = {
  id: string
  text: string
  description?: string
  /** The layers this word is meant for. Left out when it's open to every layer, which is the default. */
  layerIds?: string[]
}

export type LayerColumn = {
  columnId: string
  required: boolean
  hidden: boolean
  /** Group name, shown above the token table's headings. Neighbouring columns with the same name form one group. */
  group?: string
}

export type Layer = {
  id: string
  name: string
  includeInName: boolean // false by default
  columns: LayerColumn[]
}

export type TypeRule = {
  id: string
  when: { columnId: string; wordId: string }[]
  type: TokenType
}

export type Cell = { wordId: string } | { unknown: string }

export type Token = {
  id: TokenId
  layerId: string
  cells: Record<string, Cell> // keyed by columnId
  typeOverride?: TokenType
  values: Record<string, TokenValue> // only "default" until modes exist
  description?: string
  deprecated?: boolean | string
  status: 'draft' | 'approved'
  owner?: string
  notes?: string
  otherExtensions?: Record<string, unknown>
}

export type TokenValue =
  | { kind: 'placeholder' }
  | { kind: 'alias'; tokenId: TokenId }
  | { kind: 'literal'; value: unknown }

export const DEFAULT_MODE = 'default'

export type ExportOptions = {
  /** Nested groups (default) or flat top-level names. */
  structure: 'nested' | 'flat'
  /** Include this tool's own data in $extensions. A clean export leaves it out. */
  includeToolData: boolean
  /**
   * In nested JSON, when a token's path is also a group (`background-primary`
   * next to `background-primary-hover`), write it as the group's `$root` token
   * instead of blocking the export.
   */
  rootTokens?: boolean
}

export const DEFAULT_EXPORT_OPTIONS: ExportOptions = {
  structure: 'nested',
  includeToolData: true,
  rootTokens: false,
}

/** The spec's name for a token that sits at a group's own path. */
export const ROOT_TOKEN = '$root'

/** The $extensions key for this tool's data. Swap for a real domain once there is one. */
export const EXTENSION_KEY = 'com.example.token-tool'

/** Top-level group that holds generated placeholder tokens. */
export const PLACEHOLDER_GROUP = 'placeholder'

export const NAME_SEPARATOR = '-'
