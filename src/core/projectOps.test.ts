import { describe, expect, it } from 'vitest'
import {
  addColumn,
  addLayer,
  addLayerColumn,
  addToken,
  addWord,
  aliasesTo,
  analyze,
  blankProject,
  columnGroups,
  commit,
  copyLayer,
  createHistory,
  duplicateToken,
  duplicateTokens,
  duplicateTokensAs,
  layersUsingColumn,
  moveLayerColumn,
  moveLayerColumnTo,
  moveTokens,
  parseProject,
  redo,
  redoLabel,
  removeColumn,
  removeLayer,
  removeLayerColumn,
  removeTokens,
  removeWord,
  renameWord,
  resolveType,
  serializeProject,
  setCellText,
  setStatus,
  setLayerColumnGroup,
  setNamespace,
  splitGroups,
  tokenName,
  undo,
  undoLabel,
  updateLayer,
  updateLayerColumn,
  wordUsage,
  type IdMaker,
} from './index'
import { makeProject, tok, wordId } from './fixtures'

const ids = (): IdMaker => {
  let n = 0
  return (prefix) => `${prefix}-${++n}`
}

const names = (p: ReturnType<typeof makeProject>) => p.tokens.map((t) => tokenName(p, t))
const findWordId = (p: ReturnType<typeof makeProject>, columnId: string, text: string) => p.columns.find((c) => c.id === columnId)!.words.find((w) => w.text === text)!.id

describe('words', () => {
  it('adding a word clears matching unknown cells in that column only', () => {
    const p = makeProject({
      tokens: [
        tok('a', 'semantic', { category: 'color', variant: 'tertiary' }),
        tok('b', 'semantic', { category: 'color', state: 'tertiary' }),
      ],
    })
    const { project, wordId: id } = addWord(p, 'variant', ' tertiary ', ids())
    expect(id).toBe('word-1')
    expect(project.tokens[0]!.cells.variant).toEqual({ wordId: 'word-1' })
    expect(project.tokens[1]!.cells.state).toEqual({ unknown: 'tertiary' })
    expect(analyze(project).issues.filter((i) => i.tokenId === 'a' && i.code === 'unknown-word')).toEqual([])
  })

  it('does not add a word twice', () => {
    const p = makeProject()
    expect(addWord(p, 'variant', 'primary').project).toBe(p)
  })

  it('renames every token using a word, and refuses a clash', () => {
    const p = makeProject({ tokens: [tok('a', 'semantic', { category: 'color', variant: 'primary' })] })
    expect(names(renameWord(p, 'variant', wordId('variant', 'primary'), 'brand'))).toEqual(['color-brand'])
    expect(renameWord(p, 'variant', wordId('variant', 'primary'), 'secondary')).toBe(p)
  })

  it('removing a word keeps its text on tokens as an unknown word, and removes rules that depend on it', () => {
    const p = makeProject({ tokens: [tok('a', 'semantic', { category: 'border', property: 'width' })] })
    expect(wordUsage(p, 'property', wordId('property', 'width'))).toBe(1)
    const next = removeWord(p, 'property', wordId('property', 'width'))
    expect(next.tokens[0]!.cells.property).toEqual({ unknown: 'width' })
    expect(names(next)).toEqual(['border-width'])
    expect(next.typeRules.map((r) => r.id)).not.toContain('r-border-width')
    expect(resolveType(next, next.tokens[0]!).type).toBe('border')
  })
})

describe('columns and layers', () => {
  it('only removes a column no layer uses', () => {
    const p = makeProject()
    expect(layersUsingColumn(p, 'state').map((l) => l.id)).toEqual(['semantic', 'component'])
    expect(removeColumn(p, 'state')).toBe(p)
    const { project, columnId } = addColumn(p, 'density', ids())
    expect(removeColumn(project, columnId).columns).toHaveLength(p.columns.length)
  })

  it('reorders, hides and removes a layer column, changing names but keeping words', () => {
    const p = makeProject({ tokens: [tok('a', 'semantic', { category: 'color', variant: 'primary', state: 'hover' })] })
    expect(names(moveLayerColumn(p, 'semantic', 'state', -1))).toEqual(['color-primary-hover'])
    const moved = moveLayerColumn(moveLayerColumn(p, 'semantic', 'state', -1), 'semantic', 'state', -1)
    expect(names(moved)).toEqual(['color-hover-primary'])
    expect(names(updateLayerColumn(p, 'semantic', 'state', { hidden: true }))).toEqual(['color-primary'])
    const removed = removeLayerColumn(p, 'semantic', 'state')
    expect(names(removed)).toEqual(['color-primary'])
    expect(names(addLayerColumn(removed, 'semantic', 'state'))).toEqual(['color-primary-hover'])
  })

  it('moves a layer column to any place in one step', () => {
    const p = makeProject() // semantic: category, property, variant, surface, state
    const order = (q: typeof p) => q.layers[1]!.columns.map((c) => c.columnId)
    expect(order(moveLayerColumnTo(p, 'semantic', 'state', 'category', 'before'))).toEqual(['state', 'category', 'property', 'variant', 'surface'])
    expect(order(moveLayerColumnTo(p, 'semantic', 'category', 'state', 'after'))).toEqual(['property', 'variant', 'surface', 'state', 'category'])
    expect(order(moveLayerColumnTo(p, 'semantic', 'surface', 'property', 'after'))).toEqual(['category', 'property', 'surface', 'variant', 'state'])
    // The column keeps its settings, and other layers aren't touched.
    const moved = moveLayerColumnTo(p, 'semantic', 'category', 'state', 'after')
    expect(moved.layers[1]!.columns.at(-1)).toEqual(p.layers[1]!.columns[0])
    expect(moved.layers[2]).toBe(p.layers[2])
  })

  it('leaves the layer as it is for a column moved onto itself or to a column it lacks', () => {
    const p = makeProject()
    expect(moveLayerColumnTo(p, 'semantic', 'state', 'state', 'before')).toBe(p)
    expect(moveLayerColumnTo(p, 'semantic', 'state', 'ramp', 'before').layers[1]!.columns).toEqual(p.layers[1]!.columns)
    expect(moveLayerColumnTo(p, 'semantic', 'ramp', 'state', 'before').layers[1]!.columns).toEqual(p.layers[1]!.columns)
  })

  it('never makes a layer column both required and hidden', () => {
    const p = makeProject() // In the semantic layer, category is required and state isn't.
    const col = (q: typeof p, id: string) => q.layers[1]!.columns.find((c) => c.columnId === id)!
    expect(col(updateLayerColumn(p, 'semantic', 'category', { hidden: true }), 'category')).toMatchObject({ required: true, hidden: false })
    const hidden = updateLayerColumn(p, 'semantic', 'state', { hidden: true })
    expect(col(updateLayerColumn(hidden, 'semantic', 'state', { required: true }), 'state')).toMatchObject({ required: false, hidden: true })
    // Asking for both at once keeps Required.
    expect(col(updateLayerColumn(p, 'semantic', 'state', { required: true, hidden: true }), 'state')).toMatchObject({ required: true, hidden: false })
    // Swapping one for the other in one change is fine.
    expect(col(updateLayerColumn(p, 'semantic', 'category', { required: false, hidden: true }), 'category')).toMatchObject({ required: false, hidden: true })
  })

  it('lets a column saved as both required and hidden be fixed from either side', () => {
    const p = makeProject()
    Object.assign(p.layers[1]!.columns.find((c) => c.columnId === 'category')!, { required: true, hidden: true })
    const col = (q: typeof p) => q.layers[1]!.columns.find((c) => c.columnId === 'category')!
    expect(col(updateLayerColumn(p, 'semantic', 'category', { hidden: false }))).toMatchObject({ required: true, hidden: false })
    expect(col(updateLayerColumn(p, 'semantic', 'category', { required: false }))).toMatchObject({ required: false, hidden: true })
    // Changing something else leaves both as they are.
    expect(col(setLayerColumnGroup(p, 'semantic', 'category', 'g'))).toMatchObject({ required: true, hidden: true, group: 'g' })
  })

  it('copies a layer right after its source', () => {
    const p = makeProject()
    const { project, layerId } = copyLayer(p, 'semantic', 'brand', ids())
    expect(project.layers.map((l) => l.id)).toEqual(['base', 'semantic', layerId, 'component'])
    expect(project.layers[2]!.columns).toEqual(p.layers[1]!.columns)
    expect(project.layers[2]!.columns).not.toBe(p.layers[1]!.columns)
  })

  it('refuses a blank layer name when adding, copying or renaming', () => {
    const p = makeProject()
    expect(addLayer(p, '   ', ids())).toEqual({ project: p, layerId: '' })
    expect(copyLayer(p, 'semantic', '', ids())).toEqual({ project: p, layerId: '' })
    expect(updateLayer(p, 'semantic', { name: ' ' }).layers[1]!.name).toBe('semantic')
    // The rest of the change still applies.
    expect(updateLayer(p, 'semantic', { name: '', includeInName: true }).layers[1]).toMatchObject({ name: 'semantic', includeInName: true })
  })

  it('removes a layer with its tokens, but never the last layer', () => {
    const p = makeProject({ tokens: [tok('a', 'base', { category: 'color' }), tok('b', 'semantic', { category: 'color' })] })
    expect(removeLayer(p, 'base').tokens.map((t) => t.id)).toEqual(['b'])
    expect(removeLayer(blankProject(), blankProject().layers[0]!.id).layers).toHaveLength(1)
  })

  it('sets and clears the namespace', () => {
    const p = setNamespace(makeProject(), ' ds ')
    expect(p.namespace).toBe('ds')
    expect('namespace' in setNamespace(p, '')).toBe(false)
  })
})

describe('tokens', () => {
  it('adds and duplicates below the given row', () => {
    const p = makeProject({ tokens: [tok('a', 'semantic', {}), tok('b', 'semantic', {})] })
    const make = ids()
    const added = addToken(p, 'semantic', 'a', make)
    expect(added.project.tokens.map((t) => t.id)).toEqual(['a', 'tok-1', 'b'])
    const dup = duplicateToken({ ...p, tokens: [tok('a', 'semantic', { category: 'color' }, { status: 'approved' })] }, 'a', make)
    expect(dup.project.tokens[1]).toMatchObject({ id: 'tok-2', status: 'draft', cells: { category: { wordId: 'category:color' } } })
  })

  it('sets the status of several tokens and leaves the rest alone', () => {
    const p = makeProject({ tokens: ['a', 'b', 'c'].map((id) => tok(id, 'semantic', {})) })
    const approved = setStatus(p, ['a', 'c'], 'approved')
    expect(approved.tokens.map((t) => t.status)).toEqual(['approved', 'draft', 'approved'])
    expect(setStatus(approved, ['a'], 'draft').tokens.map((t) => t.status)).toEqual(['draft', 'draft', 'approved'])
  })

  it('duplicates several rows as a block after the last of them', () => {
    const p = makeProject({ tokens: ['a', 'b', 'c', 'd'].map((id) => tok(id, 'semantic', {}, { status: 'approved' })) })
    const dup = duplicateTokens(p, ['c', 'a'], ids())
    expect(dup.project.tokens.map((t) => t.id)).toEqual(['a', 'b', 'c', 'tok-1', 'tok-2', 'd'])
    expect(dup.tokenIds).toEqual(['tok-1', 'tok-2'])
    expect(dup.project.tokens.filter((t) => dup.tokenIds.includes(t.id)).map((t) => t.status)).toEqual(['draft', 'draft'])
  })

  describe('duplicate as another word', () => {
    const blue = (step: string) =>
      tok(`blue${step}`, 'base', { category: 'color', ramp: 'blue', step }, { value: { kind: 'literal', value: { colorSpace: 'srgb', components: [0, 0, 1] } } })
    const project = () => {
      const p = makeProject({ tokens: [blue('100'), blue('200'), tok('x', 'base', { category: 'color', ramp: 'orange', step: '100' })] })
      return addWord(p, 'ramp', 'red').project
    }

    it('repeats the set once per word, swapping only that column', () => {
      const p = project()
      const r = duplicateTokensAs(p, ['blue100', 'blue200'], { columnId: 'ramp', words: ['red', ' teal ', 'red'], values: 'clear' }, ids())
      expect(names(r.project)).toEqual(['color-blue-100', 'color-blue-200', 'color-red-100', 'color-red-200', 'color-teal-100', 'color-teal-200', 'color-orange-100'])
      const red = r.project.tokens.find((t) => t.id === r.tokenIds[0])!
      expect(red.cells.ramp).toEqual({ wordId: findWordId(r.project, 'ramp', 'red') })
      expect(r.project.tokens.find((t) => t.id === r.tokenIds[2])!.cells.ramp).toEqual({ unknown: 'teal' })
      expect(red.values).toEqual({})
      expect(red.status).toBe('draft')
    })

    it('keeps values and points aliases at the matching token for the new word', () => {
      const p = project()
      const withRed = duplicateTokensAs(p, ['blue100'], { columnId: 'ramp', words: ['red'], values: 'keep' }, (x) => `${x}-red`).project
      expect(withRed.tokens[1]!.values).toEqual(blue('100').values)
      // A set aliasing blue, copied with blue swapped for red: red-100 exists, red-200 doesn't.
      const sem = [
        tok('s1', 'base', { category: 'color', ramp: 'blue', step: '300' }, { value: { kind: 'alias', tokenId: 'blue100' } }),
        tok('s2', 'base', { category: 'color', ramp: 'blue', step: '400' }, { value: { kind: 'alias', tokenId: 'blue200' } }),
      ]
      const q = { ...withRed, tokens: [...withRed.tokens, ...sem] }
      const r = duplicateTokensAs(q, ['s1', 's2'], { columnId: 'ramp', words: ['red'], values: 'keep' }, ids())
      const red100 = q.tokens.find((t) => tokenName(q, t) === 'color-red-100')!.id
      expect(r.project.tokens.filter((t) => r.tokenIds.includes(t.id)).map((t) => t.values.default)).toEqual([
        { kind: 'alias', tokenId: red100 },
        { kind: 'alias', tokenId: 'blue200' },
      ])
      expect(r.repointed).toBe(1)
    })

    it('swaps the word only in the column being changed when matching an alias target', () => {
      // Targets with blue in two columns: the ramp, and the step column standing in for a theme.
      const targets = [
        tok('blueBlue', 'base', { category: 'color', ramp: 'blue', step: 'blue' }),
        tok('redBlue', 'base', { category: 'color', ramp: 'red', step: 'blue' }),
        tok('redRed', 'base', { category: 'color', ramp: 'red', step: 'red' }),
      ]
      const source = tok('s', 'base', { category: 'color', ramp: 'blue', step: '300' }, { value: { kind: 'alias', tokenId: 'blueBlue' } })
      const p = project()
      const q = { ...p, tokens: [...p.tokens, ...targets, source] }
      const r = duplicateTokensAs(q, ['s'], { columnId: 'ramp', words: ['red'], values: 'keep' }, ids())
      const copy = r.project.tokens.find((t) => t.id === r.tokenIds[0])!
      expect(copy.values.default).toEqual({ kind: 'alias', tokenId: 'redBlue' })
      expect(r.repointed).toBe(1)
    })

    it('points references inside literal values at the matching token for the new word', () => {
      const p = project()
      const withRed = duplicateTokensAs(p, ['blue100'], { columnId: 'ramp', words: ['red'], values: 'keep' }, (x) => `${x}-red`).project
      const red100 = withRed.tokens.find((t) => tokenName(withRed, t) === 'color-red-100')!.id
      // A border whose colour refers to blue-100, and another reference to blue-200, which has no red token.
      const border = tok(
        'b',
        'base',
        { category: 'color', ramp: 'blue', step: '300' },
        { value: { kind: 'literal', value: { color: '{@blue100}', width: '{@blue200}', style: 'solid' } } },
      )
      const q = { ...withRed, tokens: [...withRed.tokens, border] }
      const r = duplicateTokensAs(q, ['b'], { columnId: 'ramp', words: ['red'], values: 'keep' }, ids())
      const copy = r.project.tokens.find((t) => t.id === r.tokenIds[0])!
      expect(copy.values.default).toEqual({ kind: 'literal', value: { color: `{@${red100}}`, width: '{@blue200}', style: 'solid' } })
      expect(r.repointed).toBe(1)
      // The source keeps its own references.
      expect(r.project.tokens.find((t) => t.id === 'b')!.values).toEqual(border.values)
    })

    it('does nothing without rows or words', () => {
      const p = project()
      expect(duplicateTokensAs(p, [], { columnId: 'ramp', words: ['red'], values: 'keep' }).project).toBe(p)
      expect(duplicateTokensAs(p, ['blue100'], { columnId: 'ramp', words: [' '], values: 'keep' }).project).toBe(p)
    })
  })

  it('reorders', () => {
    const p = makeProject({ tokens: ['a', 'b', 'c', 'd'].map((id) => tok(id, 'semantic', {})) })
    expect(moveTokens(p, ['d'], 'b', 'before').tokens.map((t) => t.id)).toEqual(['a', 'd', 'b', 'c'])
    expect(moveTokens(p, ['a', 'b'], 'c', 'after').tokens.map((t) => t.id)).toEqual(['c', 'a', 'b', 'd'])
  })

  it('finds aliases before deleting, and forgets deleted export names', () => {
    const p = makeProject({
      tokens: [tok('a', 'base', {}), tok('b', 'semantic', {}, { value: { kind: 'alias', tokenId: 'a' } })],
      lastExportedNames: { a: 'x', b: 'y' },
    })
    expect(aliasesTo(p, ['a']).map((t) => t.id)).toEqual(['b'])
    expect(removeTokens(p, ['a']).lastExportedNames).toEqual({ b: 'y' })
  })

  it('sets a cell from text', () => {
    const p = makeProject({ tokens: [tok('a', 'semantic', {})] })
    expect(setCellText(p, 'a', 'variant', 'primary').tokens[0]!.cells.variant).toEqual({ wordId: 'variant:primary' })
    expect(setCellText(p, 'a', 'variant', 'brand').tokens[0]!.cells.variant).toEqual({ unknown: 'brand' })
    expect(setCellText(setCellText(p, 'a', 'variant', 'brand'), 'a', 'variant', ' ').tokens[0]!.cells).toEqual({})
  })
})

describe('project file', () => {
  it('accepts cells, aliases and optional fields of the right shape', () => {
    const p = makeProject({
      tokens: [
        tok('a', 'semantic', { category: 'color' }),
        {
          ...tok('b', 'semantic', {}),
          cells: { category: { unknown: 'colour' } },
          values: { default: { kind: 'alias', tokenId: 'a' } },
          typeOverride: 'color',
          description: 'Brand fill',
          deprecated: 'Use a',
        },
      ],
    })
    expect(parseProject(serializeProject(p))).toEqual({ ok: true, project: p })
  })

  it('round-trips', () => {
    const p = makeProject({ tokens: [tok('a', 'semantic', { category: 'color' })] })
    expect(parseProject(serializeProject(p))).toEqual({ ok: true, project: p })
  })

  it.each([
    ['not json', 'nope', 'valid JSON'],
    ['token json', JSON.stringify({ color: { $type: 'color', $value: '#fff' } }), 'token file'],
    ['missing layers', JSON.stringify({ kind: 'token-taxonomy-project', project: { formatVersion: 1, name: 'x' } }), 'token file'],
    ['bad token', serializeProject({ ...makeProject(), tokens: [{ id: 'a' } as never] }), 'token is malformed'],
    ['newer', serializeProject({ ...makeProject(), formatVersion: 99 }), 'newer version'],
  ])('rejects %s', (_, text, message) => {
    const r = parseProject(text)
    expect(r.ok).toBe(false)
    if (!r.ok) expect(r.error).toContain(message)
  })

  // Each passes the outer checks but used to crash the app once opened (#18).
  const withToken = (fields: Record<string, unknown>) =>
    serializeProject(makeProject({ tokens: [{ ...tok('a', 'semantic', { category: 'color' }), ...fields } as never] }))
  it.each([
    ['a cell that is plain text', withToken({ cells: { category: 'red' } }), 'cell in a token'],
    ['a cell with neither word nor text', withToken({ cells: { category: {} } }), 'cell in a token'],
    ['a cell with a numeric word id', withToken({ cells: { category: { wordId: 3 } } }), 'cell in a token'],
    ['a cell with a word id and non-text unknown', withToken({ cells: { category: { wordId: 'w', unknown: 5 } } }), 'cell in a token'],
    ['an alias with no token', withToken({ values: { default: { kind: 'alias' } } }), 'alias'],
    ['an unknown type override', withToken({ typeOverride: 'colour' }), 'unknown type'],
    ['a description that is not text', withToken({ description: 5 }), 'not text'],
    ['an owner that is not text', withToken({ owner: 1 }), 'not text'],
    ['notes that are not text', withToken({ notes: ['x'] }), 'not text'],
    ['a deprecation that is a number', withToken({ deprecated: 1 }), 'deprecation'],
    ['other extensions that are not an object', withToken({ otherExtensions: 'x' }), 'other extensions'],
    [
      'column help that is not text',
      serializeProject({ ...makeProject(), columns: makeProject().columns.map((c, i) => (i ? c : { ...c, help: 1 as never })) }),
      'column is malformed',
    ],
    [
      'a word description that is not text',
      serializeProject({
        ...makeProject(),
        columns: makeProject().columns.map((c, i) => (i ? c : { ...c, words: c.words.map((w, j) => (j ? w : { ...w, description: 1 as never })) })),
      }),
      'word in',
    ],
    [
      'a type rule condition without a word',
      serializeProject(makeProject({ typeRules: [{ id: 'r', type: 'color', when: [{ columnId: 'category' }] } as never] })),
      'condition in a type rule',
    ],
    [
      'a type rule condition that is text',
      serializeProject(makeProject({ typeRules: [{ id: 'r', type: 'color', when: ['category'] } as never] })),
      'condition in a type rule',
    ],
    ['an export history that is not text', serializeProject({ ...makeProject(), lastExportedNames: { a: 1 } as never }), 'export history'],
  ])('rejects %s', (_, text, message) => {
    const r = parseProject(text)
    expect(r.ok).toBe(false)
    if (!r.ok) expect(r.error).toContain(message)
  })
})

describe('history', () => {
  it('undoes and redoes with labels', () => {
    let h = createHistory(1)
    h = commit(h, 2, 'two')
    h = commit(h, 3, 'three')
    expect(undoLabel(h)).toBe('three')
    h = undo(h)
    expect(h.present).toBe(2)
    expect(redoLabel(h)).toBe('three')
    h = undo(h)
    expect(undoLabel(h)).toBeUndefined()
    h = redo(redo(h))
    expect(h.present).toBe(3)
    expect(commit(undo(h), 4, 'four').future).toEqual([])
  })

  it('ignores a change that changes nothing', () => {
    const h = createHistory({ a: 1 })
    expect(commit(h, h.present, 'noop')).toBe(h)
  })
})

describe('column groups', () => {
  it('stores a trimmed group name and drops an empty one', () => {
    const p = setLayerColumnGroup(makeProject(), 'semantic', 'property', '  Subject ')
    expect(p.layers.find((l) => l.id === 'semantic')!.columns.find((c) => c.columnId === 'property')!.group).toBe('Subject')
    const cleared = setLayerColumnGroup(p, 'semantic', 'property', ' ')
    expect('group' in cleared.layers.find((l) => l.id === 'semantic')!.columns.find((c) => c.columnId === 'property')!).toBe(false)
  })

  it('marks where each run of same-named columns starts', () => {
    const cols = [
      { columnId: 'a', required: false, hidden: false, group: 'Subject' },
      { columnId: 'b', required: false, hidden: false, group: 'Subject' },
      { columnId: 'c', required: false, hidden: false, group: 'State' },
      { columnId: 'd', required: false, hidden: false },
    ]
    expect(columnGroups(cols)).toEqual([
      { group: 'Subject', startsGroup: false },
      { group: 'Subject', startsGroup: false },
      { group: 'State', startsGroup: true },
      { group: undefined, startsGroup: true },
    ])
  })

  it("skips hidden columns, so one doesn't split a group", () => {
    // The token table leaves property out, so it shows one Subject band.
    const cols = [
      { columnId: 'category', required: false, hidden: false, group: 'Subject' },
      { columnId: 'property', required: false, hidden: true },
      { columnId: 'variant', required: false, hidden: false, group: 'Subject' },
      { columnId: 'state', required: false, hidden: false, group: 'State' },
    ]
    expect(columnGroups(cols).map((g) => g.startsGroup)).toEqual([false, false, false, true])
    // A hidden first column doesn't make the first shown one a start.
    expect(columnGroups([{ ...cols[1]! }, { ...cols[0]! }]).map((g) => g.startsGroup)).toEqual([false, false])
  })

  describe('joining a group', () => {
    type Col = { columnId: string; required: boolean; hidden: boolean; group?: string }
    const c = (columnId: string, group?: string, hidden = false): Col => ({ columnId, required: false, hidden, ...(group ? { group } : {}) })
    const join = (cols: Col[], columnId: string, group: string) => {
      const p = makeProject()
      const layers = p.layers.map((l) => (l.id === 'semantic' ? { ...l, columns: cols } : l))
      return setLayerColumnGroup({ ...p, layers }, 'semantic', columnId, group).layers.find((l) => l.id === 'semantic')!.columns
    }
    const order = (cols: Col[]) => cols.map((x) => x.columnId).join('')

    it('moves the column to the end of the group, from either side', () => {
      const after = join([c('a', 'N'), c('b', 'N'), c('x', 'B'), c('n')], 'n', 'N')
      expect(order(after)).toBe('abnx')
      expect(after[2]!.group).toBe('N')
      expect(splitGroups(after)).toEqual([])
      expect(order(join([c('n'), c('x', 'B'), c('a', 'N'), c('b', 'N')], 'n', 'N'))).toBe('xabn')
    })

    it('stays put when it is already next to the group, or the group is new', () => {
      expect(order(join([c('n'), c('a', 'N'), c('b', 'N')], 'n', 'N'))).toBe('nab')
      expect(order(join([c('n'), c('h', 'B', true), c('a', 'N')], 'n', 'N'))).toBe('nha')
      expect(order(join([c('a', 'N'), c('x', 'B'), c('n')], 'n', 'New'))).toBe('axn')
      expect(order(join([c('a', 'N'), c('n', 'N'), c('b', 'N')], 'n', ''))).toBe('anb')
    })

    it('follows the last column shown, not a hidden one further on', () => {
      const cols = join([c('a', 'N'), c('x', 'B'), c('h', 'N', true), c('y', 'B'), c('n')], 'n', 'N')
      expect(order(cols)).toBe('anxhy')
      expect(splitGroups(cols)).toEqual([])
      // Being next to the hidden one isn't being next to the group.
      expect(order(join([c('a', 'N'), c('x', 'B'), c('h', 'N', true), c('n')], 'n', 'N'))).toBe('anxh')
      // With none shown, the hidden ones are the group.
      expect(order(join([c('h', 'N', true), c('x', 'B'), c('n')], 'n', 'N'))).toBe('hnx')
    })

    it('lists each split group once, ignoring hidden columns', () => {
      expect(splitGroups([c('a', 'N'), c('x'), c('b', 'N'), c('y', 'B'), c('d', 'N'), c('z', 'B')])).toEqual(['N', 'B'])
      expect(splitGroups([c('a', 'N'), c('x', 'B', true), c('b', 'N')])).toEqual([])
      expect(splitGroups([c('a'), c('x', 'B'), c('b')])).toEqual([])
    })
  })

  it('survives a save and reopen', () => {
    const p = setLayerColumnGroup(makeProject(), 'base', 'ramp', 'Subject')
    const back = parseProject(serializeProject(p))
    expect(back.ok && back.project.layers[0]!.columns[1]!.group).toBe('Subject')
  })
})
