// Throwaway prototype: can React Aria's Table carry an editable token table?
// Things to try: arrow vs tab keyboard modes, autocomplete inside cells,
// typing an unknown word, drag (and keyboard) reorder, live names and flags.

import { useMemo, useRef, useState } from 'react'
import {
  Button,
  Cell,
  Column,
  ComboBox,
  Input,
  ListBox,
  ListBoxItem,
  Popover,
  Row,
  Select,
  SelectValue,
  Tab,
  Table,
  TableBody,
  TableHeader,
  TabList,
  Tabs,
  TextField,
  useDragAndDrop,
  type Key,
} from 'react-aria-components'
import {
  analyze,
  exportTokens,
  TOKEN_TYPES,
  type Cell as TokenCell,
  type Column as TaxColumn,
  type Issue,
  type Project,
  type Token,
  type TokenType,
} from '../core'
import { sampleProject } from './sampleProject'
import { formatValue, parseValueText } from './valueText'
import { onGridKeyDownCapture } from './editKeys'
import { SwapValueCell, SwapWordCell } from './swapCells'
import styles from './TablePrototype.module.css'

type Nav = 'arrow' | 'tab'

let nextId = 1
const newId = () => `new-${nextId++}`

export function TablePrototype() {
  const [project, setProject] = useState<Project>(sampleProject)
  const [layerId, setLayerId] = useState<string>('semantic')
  const [nav, setNav] = useState<Nav>('tab')
  const [editLayer, setEditLayer] = useState(true)
  const [structure, setStructure] = useState<'nested' | 'flat'>('nested')

  const analysis = useMemo(() => analyze(project, { structure, includeToolData: true }), [project, structure])
  const issuesByToken = useMemo(() => {
    const m = new Map<string, Issue[]>()
    for (const i of analysis.issues) m.set(i.tokenId, [...(m.get(i.tokenId) ?? []), i])
    return m
  }, [analysis])

  const layer = project.layers.find((l) => l.id === layerId)!
  const columns = layer.columns
    .filter((lc) => !lc.hidden)
    .map((lc) => ({ ...lc, column: project.columns.find((c) => c.id === lc.columnId)! }))
  const rows = project.tokens.filter((t) => t.layerId === layerId)

  const nameForId = (id: string) => analysis.tokens.get(id)?.name
  const idForName = (name: string) => [...analysis.tokens.values()].find((t) => t.name === name)?.token.id

  const updateToken = (id: string, change: (t: Token) => Token) =>
    setProject((p) => ({ ...p, tokens: p.tokens.map((t) => (t.id === id ? change(t) : t)) }))

  const setCell = (tokenId: string, columnId: string, cell: TokenCell | undefined) =>
    updateToken(tokenId, (t) => {
      const cells = { ...t.cells }
      if (cell) cells[columnId] = cell
      else delete cells[columnId]
      return { ...t, cells }
    })

  /** "Add to taxonomy": turn an unknown word into a real one, everywhere it's used. */
  const addWord = (columnId: string, text: string) =>
    setProject((p) => {
      const id = `${columnId}:${text}`
      return {
        ...p,
        columns: p.columns.map((c) => (c.id === columnId ? { ...c, words: [...c.words, { id, text }] } : c)),
        tokens: p.tokens.map((t) => {
          const cell = t.cells[columnId]
          return cell && 'unknown' in cell && cell.unknown === text
            ? { ...t, cells: { ...t.cells, [columnId]: { wordId: id } } }
            : t
        }),
      }
    })

  const addRow = (after?: Token) =>
    setProject((p) => {
      const token: Token = after
        ? { ...structuredClone(after), id: newId(), status: 'draft' }
        : { id: newId(), layerId, cells: {}, values: {}, status: 'draft' }
      const tokens = [...p.tokens]
      tokens.splice(after ? tokens.indexOf(after) + 1 : tokens.length, 0, token)
      return { ...p, tokens }
    })

  const deleteRow = (id: string) => setProject((p) => ({ ...p, tokens: p.tokens.filter((t) => t.id !== id) }))

  const { dragAndDropHooks } = useDragAndDrop({
    getItems: (keys) => [...keys].map((key) => ({ 'text/plain': String(key) })),
    onReorder(e) {
      setProject((p) => {
        const moving = p.tokens.filter((t) => e.keys.has(t.id))
        const rest = p.tokens.filter((t) => !e.keys.has(t.id))
        let at = rest.findIndex((t) => t.id === e.target.key)
        if (e.target.dropPosition === 'after') at++
        rest.splice(at, 0, ...moving)
        return { ...p, tokens: rest }
      })
    },
  })

  const result = useMemo(() => exportTokens(project, { structure, includeToolData: false }), [project, structure])
  const blocks = analysis.issues.filter((i) => i.severity === 'block')

  return (
    <div className={styles.page}>
      <header className={styles.header}>
        <h1>Token table prototype</h1>
        <label>
          Keyboard mode{' '}
          <select value={nav} onChange={(e) => setNav(e.target.value as Nav)}>
            <option value="arrow">arrow (grid)</option>
            <option value="tab">tab (form-like)</option>
          </select>
        </label>
        <label>
          <input type="checkbox" checked={editLayer} onChange={(e) => setEditLayer(e.target.checked)} /> Swap cells (text until edited) + edit keys
        </label>
      </header>

      <Tabs selectedKey={layerId} onSelectionChange={(k) => setLayerId(String(k))}>
        <TabList aria-label="Layers" className={styles.tabs}>
          {project.layers.map((l) => (
            <Tab key={l.id} id={l.id} className={styles.tab}>
              {l.name} <span className={styles.count}>{project.tokens.filter((t) => t.layerId === l.id).length}</span>
            </Tab>
          ))}
        </TabList>
      </Tabs>

      <div className={styles.tableWrap} onKeyDownCapture={editLayer ? onGridKeyDownCapture : undefined}>
        <Table
          aria-label={`${layer.name} tokens`}
          className={styles.table}
          dragAndDropHooks={dragAndDropHooks}
          keyboardNavigationBehavior={nav}
        >
          <TableHeader>
            <Column className={styles.th} width={28}>
              <span className={styles.srOnly}>Reorder</span>
            </Column>
            {columns.map((c, i) => (
              <Column key={c.columnId} id={c.columnId} isRowHeader={i === 0} className={styles.th}>
                {c.column.label}
                {c.required ? ' *' : ''}
              </Column>
            ))}
            <Column className={styles.th}>Name</Column>
            <Column className={styles.th}>Type</Column>
            <Column className={styles.th}>Value</Column>
            <Column className={styles.th}>Flags</Column>
            <Column className={styles.th}>
              <span className={styles.srOnly}>Actions</span>
            </Column>
          </TableHeader>
          <TableBody renderEmptyState={() => <p className={styles.empty}>No tokens in this layer yet.</p>}>
            {rows.map((token) => {
              const a = analysis.tokens.get(token.id)
              const issues = issuesByToken.get(token.id) ?? []
              const blocked = issues.some((i) => i.severity === 'block')
              return (
                <Row key={token.id} id={token.id} className={blocked ? `${styles.row} ${styles.blocked}` : styles.row}>
                  <Cell className={styles.td}>
                    <Button slot="drag" className={styles.drag} aria-label="Drag to reorder">
                      ⠿
                    </Button>
                  </Cell>
                  {columns.map((c) => (
                    <Cell key={c.columnId} className={styles.td}>
                      {editLayer ? (
                        <SwapWordCell
                          column={c.column}
                          cell={token.cells[c.columnId]}
                          onCommit={(cell) => setCell(token.id, c.columnId, cell)}
                          onAddWord={(text) => addWord(c.columnId, text)}
                        />
                      ) : (
                      <WordCell
                        column={c.column}
                        cell={token.cells[c.columnId]}
                        onCommit={(cell) => setCell(token.id, c.columnId, cell)}
                        onAddWord={(text) => addWord(c.columnId, text)}
                      />
                      )}
                    </Cell>
                  ))}
                  <Cell className={`${styles.td} ${styles.name}`}>{a?.name || '—'}</Cell>
                  <Cell className={styles.td}>
                    <TypeCell
                      override={token.typeOverride}
                      suggested={a?.type.source === 'rule' ? a.type.type : undefined}
                      onChange={(type) => updateToken(token.id, (t) => ({ ...t, typeOverride: type }))}
                    />
                  </Cell>
                  <Cell className={styles.td}>
                    {editLayer ? (
                      <SwapValueCell
                        initial={formatValue(token.values.default, nameForId)}
                        type={a?.type.type}
                        onCommit={(text) =>
                          updateToken(token.id, (t) => ({ ...t, values: { default: parseValueText(text, idForName) } }))
                        }
                      />
                    ) : (
                    <ValueCell
                      key={formatValue(token.values.default, nameForId)}
                      initial={formatValue(token.values.default, nameForId)}
                      type={a?.type.type}
                      onCommit={(text) =>
                        updateToken(token.id, (t) => ({ ...t, values: { default: parseValueText(text, idForName) } }))
                      }
                    />
                    )}
                  </Cell>
                  <Cell className={styles.td}>
                    <Flags issues={issues} />
                  </Cell>
                  <Cell className={styles.td}>
                    <span className={styles.actions}>
                      <Button className={styles.small} onPress={() => addRow(token)} aria-label="Duplicate row">
                        Dup
                      </Button>
                      <Button className={styles.small} onPress={() => deleteRow(token.id)} aria-label="Delete row">
                        Del
                      </Button>
                    </span>
                  </Cell>
                </Row>
              )
            })}
          </TableBody>
        </Table>
      </div>
      <Button className={styles.button} onPress={() => addRow()}>
        Add token
      </Button>

      <section className={styles.export}>
        <h2>Export</h2>
        <label>
          <input type="radio" checked={structure === 'nested'} onChange={() => setStructure('nested')} /> Nested
        </label>{' '}
        <label>
          <input type="radio" checked={structure === 'flat'} onChange={() => setStructure('flat')} /> Flat
        </label>
        <p>
          {analysis.placeholderCount} placeholder{analysis.placeholderCount === 1 ? '' : 's'} ·{' '}
          {result.ok ? 'Ready to export' : `${blocks.length} problem${blocks.length === 1 ? '' : 's'} to fix first`}
        </p>
        {result.ok ? (
          <pre className={styles.json}>{JSON.stringify(result.json, null, 2)}</pre>
        ) : (
          <ul>
            {blocks.map((i, n) => (
              <li key={n}>
                <code>{analysis.tokens.get(i.tokenId)?.name || i.tokenId}</code>: {i.message}
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  )
}

function WordCell(props: {
  column: TaxColumn
  cell: TokenCell | undefined
  onCommit: (cell: TokenCell | undefined) => void
  onAddWord: (text: string) => void
}) {
  const { column, cell } = props
  const committedText =
    cell === undefined ? '' : 'unknown' in cell ? cell.unknown : (column.words.find((w) => w.id === cell.wordId)?.text ?? '')
  const [text, setText] = useState(committedText)
  const [lastCommitted, setLastCommitted] = useState(committedText)
  if (committedText !== lastCommitted) {
    // The project changed underneath (word renamed, row duplicated): follow it.
    setLastCommitted(committedText)
    setText(committedText)
  }

  // Enter fires before React Aria picks the highlighted option, so wait a tick
  // and only commit the typed text if no option was picked.
  const picked = useRef(false)
  const latestText = useRef(text)
  latestText.current = text

  const commitText = (value: string) => {
    const t = value.trim()
    if (t === committedText) return
    if (!t) return props.onCommit(undefined)
    const word = column.words.find((w) => w.text === t)
    props.onCommit(word ? { wordId: word.id } : { unknown: t })
  }

  const unknown = cell !== undefined && 'unknown' in cell
  return (
    <span className={styles.wordCell}>
      <ComboBox
        aria-label={column.label}
        allowsCustomValue
        menuTrigger="focus"
        inputValue={text}
        onInputChange={setText}
        selectedKey={cell && 'wordId' in cell ? cell.wordId : null}
        onSelectionChange={(key: Key | null) => {
          if (key === null) return
          const word = column.words.find((w) => w.id === key)
          if (word) {
            picked.current = true
            setText(word.text)
            props.onCommit({ wordId: word.id })
          }
        }}
        onBlur={() => commitText(latestText.current)}
        onKeyDown={(e) => {
          if (e.key !== 'Enter') return
          picked.current = false
          setTimeout(() => {
            if (!picked.current) commitText(latestText.current)
          })
        }}
        className={styles.combo}
      >
        <Input className={unknown ? `${styles.input} ${styles.unknown}` : styles.input} />
        <Popover className={styles.popover}>
          <ListBox items={column.words} className={styles.listbox}>
            {(w) => (
              <ListBoxItem id={w.id} textValue={w.text} className={styles.option}>
                {w.text}
              </ListBoxItem>
            )}
          </ListBox>
        </Popover>
      </ComboBox>
      {unknown && (
        <Button className={styles.addWord} onPress={() => props.onAddWord(cell.unknown)} aria-label={`Add "${cell.unknown}" to ${column.label}`}>
          +
        </Button>
      )}
    </span>
  )
}

function TypeCell(props: { override?: TokenType; suggested?: TokenType; onChange: (t: TokenType | undefined) => void }) {
  const AUTO = '__auto'
  return (
    <Select
      aria-label="Type"
      selectedKey={props.override ?? AUTO}
      onSelectionChange={(k) => props.onChange(k === AUTO ? undefined : (k as TokenType))}
      className={styles.select}
    >
      <Button className={props.override ? styles.input : `${styles.input} ${styles.suggested}`}>
        <SelectValue />
      </Button>
      <Popover className={styles.popover}>
        <ListBox className={styles.listbox}>
          <ListBoxItem id={AUTO} textValue="auto" className={styles.option}>
            {props.suggested ? `${props.suggested} (from rules)` : 'none (no rule)'}
          </ListBoxItem>
          {TOKEN_TYPES.map((t) => (
            <ListBoxItem key={t} id={t} className={styles.option}>
              {t}
            </ListBoxItem>
          ))}
        </ListBox>
      </Popover>
    </Select>
  )
}

function ValueCell(props: { initial: string; type?: TokenType; onCommit: (text: string) => void }) {
  const [text, setText] = useState(props.initial)
  const swatch = props.type === 'color' && /^#[0-9a-f]{6}$/i.test(text) ? text : undefined
  return (
    <span className={styles.valueCell}>
      {(swatch || (props.type === 'color' && !text)) && (
        <span className={styles.swatch} style={{ background: swatch ?? '#ff00ff' }} aria-hidden />
      )}
      <TextField aria-label="Value" value={text} onChange={setText} onBlur={() => text !== props.initial && props.onCommit(text)}>
        <Input
          className={styles.input}
          placeholder={props.type ? `placeholder.${props.type}` : 'needs a type'}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && text !== props.initial) props.onCommit(text)
          }}
        />
      </TextField>
    </span>
  )
}

function Flags({ issues }: { issues: Issue[] }) {
  if (!issues.length) return <span className={styles.ok}>✓</span>
  const blocks = issues.filter((i) => i.severity === 'block').length
  return (
    <span
      className={blocks ? styles.flagBlock : styles.flag}
      title={issues.map((i) => `${i.severity === 'block' ? '⛔' : '⚑'} ${i.message}`).join('\n')}
    >
      {blocks ? `⛔ ${blocks}` : ''} {issues.length - blocks ? `⚑ ${issues.length - blocks}` : ''}
    </span>
  )
}
