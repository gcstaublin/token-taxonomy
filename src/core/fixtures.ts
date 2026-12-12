// Test helpers: a small project shaped like the plan's example taxonomy.
import type { Cell, Project, Token, TokenType, TokenValue } from './types'

const WORDS: Record<string, string[]> = {
  component: ['button'],
  category: ['color', 'space', 'border'],
  ramp: ['orange'],
  step: ['100', '200'],
  property: ['fill', 'width', 'radius'],
  variant: ['primary', 'secondary'],
  surface: ['bg'],
  state: ['idle', 'hover'],
}

export const wordId = (column: string, text: string) => `${column}:${text}`

export function makeProject(overrides: Partial<Project> = {}): Project {
  return {
    formatVersion: 1,
    name: 'Test',
    columns: Object.entries(WORDS).map(([id, words]) => ({
      id,
      label: id,
      words: words.map((text) => ({ id: wordId(id, text), text })),
    })),
    layers: [
      {
        id: 'base',
        name: 'base',
        includeInName: false,
        columns: ['category', 'ramp', 'step'].map((columnId) => ({ columnId, required: true, hidden: false })),
      },
      {
        id: 'semantic',
        name: 'semantic',
        includeInName: false,
        columns: ['category', 'property', 'variant', 'surface', 'state'].map((columnId) => ({
          columnId,
          required: columnId === 'category',
          hidden: false,
        })),
      },
      {
        id: 'component',
        name: 'component',
        includeInName: false,
        columns: ['component', 'category', 'property', 'variant', 'surface', 'state'].map((columnId) => ({
          columnId,
          required: false,
          hidden: false,
        })),
      },
    ],
    typeRules: [
      { id: 'r-color', when: [{ columnId: 'category', wordId: wordId('category', 'color') }], type: 'color' },
      { id: 'r-space', when: [{ columnId: 'category', wordId: wordId('category', 'space') }], type: 'dimension' },
      { id: 'r-border', when: [{ columnId: 'category', wordId: wordId('category', 'border') }], type: 'border' },
      {
        id: 'r-border-width',
        when: [
          { columnId: 'category', wordId: wordId('category', 'border') },
          { columnId: 'property', wordId: wordId('property', 'width') },
        ],
        type: 'dimension',
      },
      {
        id: 'r-border-radius',
        when: [
          { columnId: 'category', wordId: wordId('category', 'border') },
          { columnId: 'property', wordId: wordId('property', 'radius') },
        ],
        type: 'dimension',
      },
    ],
    tokens: [],
    lastExportedNames: {},
    ...overrides,
  }
}

/** Build a token from column → word text. Text not in the fixture's words becomes an unknown cell. */
export function tok(
  id: string,
  layerId: string,
  words: Record<string, string>,
  extra: Partial<Token> & { value?: TokenValue; type?: TokenType } = {},
): Token {
  const cells: Record<string, Cell> = {}
  for (const [column, text] of Object.entries(words)) {
    cells[column] = WORDS[column]?.includes(text) ? { wordId: wordId(column, text) } : { unknown: text }
  }
  const { value, type, ...rest } = extra
  return {
    id,
    layerId,
    cells,
    values: value ? { default: value } : {},
    status: 'draft',
    ...(type ? { typeOverride: type } : {}),
    ...rest,
  }
}

export const srgb = (r: number, g: number, b: number) => ({ colorSpace: 'srgb', components: [r, g, b] })
export const px = (value: number) => ({ value, unit: 'px' })
