import { useEffect, useMemo, useRef, useState, type KeyboardEvent } from 'react'
import {
  Button as AriaButton,
  Cell,
  Column,
  Dialog,
  DialogTrigger,
  Popover,
  Row,
  Tab,
  Table,
  TableBody,
  TableHeader,
  TabList,
  Tabs,
  TextArea,
  TextField,
  Label,
  useDragAndDrop,
} from 'react-aria-components'
import {
  addToken,
  addWord,
  aliasesTo,
  analyze,
  cellText,
  DEFAULT_MODE,
  duplicateToken,
  duplicateTokens,
  duplicateTokensAs,
  makeId,
  columnGroups,
  indexProject,
  moveTokens,
  colorText,
  NAME_SEPARATOR,
  removeTokens,
  setCellText,
  setStatus,
  setValue,
  TOKEN_TYPES,
  updateToken,
  wordsForLayer,
  type Analysis,
  type DuplicateAs,
  type Column as TaxColumn,
  type Issue,
  type Layer,
  type Project,
  type Token,
  type TokenType,
} from '../../core'
import { useProject } from '../store'
import { Button } from '../ui/Button'
import { Checkbox } from '../ui/Checkbox'
import { InlineText } from '../ui/InlineText'
import { MenuButton } from '../ui/MenuButton'
import { ModalDialog } from '../ui/ModalDialog'
import { Select } from '../ui/Select'
import { useConfirm } from '../ui/useConfirm'
import { EditableCell, TextEditor, type Suggestion } from './cells'
import { onGridKeyDownCapture } from './editKeys'
import { formatValue, parseValueText } from './valueText'
import { AllowWordButton, focusCell, NameBar } from './NameBar'
import { CheckIcon, CloseIcon, CopyIcon, GripIcon, MoreIcon, PasteIcon, PlusIcon } from '../ui/icons'
import { DuplicateAsDialog } from './DuplicateAsDialog'
import { keepShown, toggleRows } from './selection'
import { PastePanel } from './PastePanel'
import shared from '../ui/shared.module.css'
import styles from './TokensScreen.module.css'

export type Filter = 'all' | 'attention' | 'blocking' | 'placeholders'

const FILTERS: { id: Filter; label: string }[] = [
  { id: 'all', label: 'All tokens' },
  { id: 'attention', label: 'Flagged or blocking' },
  { id: 'blocking', label: 'Blocking export' },
  { id: 'placeholders', label: 'Placeholders' },
]

function issuesByToken(analysis: Analysis) {
  const m = new Map<string, Issue[]>()
  for (const i of analysis.issues) m.set(i.tokenId, [...(m.get(i.tokenId) ?? []), i])
  return m
}

/** A link to the table, opened on a layer and filter: `#tokens?layer=…&filter=blocking`. */
export function tokensLink(layerId?: string, filter?: Filter) {
  const q = new URLSearchParams()
  if (layerId) q.set('layer', layerId)
  if (filter) q.set('filter', filter)
  return `#tokens${q.size ? `?${q}` : ''}`
}

export function TokensScreen({ params = '' }: { params?: string }) {
  const { project, change } = useProject()
  const query = new URLSearchParams(params)
  const [layerId, setLayerId] = useState(query.get('layer') ?? project.layers[0]!.id)
  const [filter, setFilter] = useState<Filter>(FILTERS.some((f) => f.id === query.get('filter')) ? (query.get('filter') as Filter) : 'all')
  const [detailsFor, setDetailsFor] = useState<string>()
  const [selectedId, setSelectedId] = useState<string>()
  const [pasting, setPasting] = useState(false)
  const [checked, setChecked] = useState<ReadonlySet<string>>(new Set())
  const [duplicatingAs, setDuplicatingAs] = useState(false)
  const [confirm, confirmDialog] = useConfirm()

  const layer = project.layers.find((l) => l.id === layerId) ?? project.layers[0]!
  const analysis = useMemo(() => analyze(project), [project])
  const issues = useMemo(() => issuesByToken(analysis), [analysis])

  const matches = (t: Token) => {
    const list = issues.get(t.id) ?? []
    switch (filter) {
      case 'all':
        return true
      case 'attention':
        return list.length > 0
      case 'blocking':
        return list.some((i) => i.severity === 'block')
      case 'placeholders':
        return list.some((i) => i.code === 'placeholder')
    }
  }
  const layerTokens = project.tokens.filter((t) => t.layerId === layer.id)
  const rows = layerTokens.filter(matches)
  // Selection covers the rows on show: switching layers, filtering, or an edit
  // that takes a row out of the filter drops the rest, so a hidden row can't be
  // deleted or duplicated later by surprise.
  const selection = rows.filter((t) => checked.has(t.id)).map((t) => t.id)
  useEffect(() => setChecked(new Set()), [layer.id])
  // Keyed on the ids as one string, so the effect runs only when the rows on show change.
  const shownKey = JSON.stringify(rows.map((t) => t.id))
  useEffect(() => setChecked((c) => keepShown(c, new Set(JSON.parse(shownKey) as string[]))), [shownKey])

  const blocking = new Set(analysis.issues.filter((i) => i.severity === 'block').map((i) => i.tokenId)).size
  const flagged = new Set(analysis.issues.filter((i) => i.severity === 'flag' && i.code !== 'placeholder').map((i) => i.tokenId)).size

  const deleteTokens = async (ids: string[]) => {
    const many = ids.length > 1
    const dependents = aliasesTo(project, ids)
    if (dependents.length) {
      const ok = await confirm({
        title: many ? `Delete ${ids.length} tokens?` : 'Delete this token?',
        message: (
          <>
            <p>
              {dependents.length} token{dependents.length === 1 ? ' points' : 's point'} to {many ? 'them' : 'it'} and will block export until you change{' '}
              {dependents.length === 1 ? 'it' : 'them'}:
            </p>
            <ul>
              {dependents.map((t) => (
                <li key={t.id}>
                  <code>{analysis.tokens.get(t.id)?.name || '(no name)'}</code>
                </li>
              ))}
            </ul>
          </>
        ),
        confirmLabel: 'Delete',
        danger: true,
      })
      if (!ok) return
    }
    change(many ? `Delete ${ids.length} tokens` : 'Delete token', (p) => removeTokens(p, ids))
    setChecked((c) => new Set([...c].filter((id) => !ids.includes(id))))
  }

  // Ids are made up front, so the change gives the same copies however often it runs.
  const newIds = (n: number) => Array.from({ length: n }, () => makeId('tok'))
  const fromPool = (pool: string[]) => {
    let i = 0
    return () => pool[i++]!
  }
  // One button for both: approve while any selected token is a draft, otherwise back to draft.
  const nextStatus = rows.some((t) => checked.has(t.id) && t.status === 'draft') ? 'approved' : 'draft'
  const markSelection = () =>
    change(`Mark ${selection.length} token${selection.length === 1 ? '' : 's'} ${nextStatus}`, (p) => setStatus(p, selection, nextStatus))
  const duplicateSelection = () => {
    const pool = newIds(selection.length)
    change(`Duplicate ${selection.length} tokens`, (p) => duplicateTokens(p, selection, fromPool(pool)).project)
    setChecked(new Set(pool))
  }
  const duplicateSelectionAs = (as: DuplicateAs, label: string, count: number) => {
    const pool = newIds(count)
    change(label, (p) => duplicateTokensAs(p, selection, as, fromPool(pool)).project)
    setChecked(new Set(pool))
    setDuplicatingAs(false)
  }

  return (
    <div className={styles.screen}>
      {layer.columns.length > 0 && (
        <NameBar
          project={project}
          layer={layer}
          analysis={analysis}
          issues={issues}
          tokenId={selectedId}
          rowNumber={layerTokens.findIndex((t) => t.id === selectedId) + 1}
          rowCount={layerTokens.length}
        />
      )}
      <div className={styles.toolbar}>
        <Tabs selectedKey={layer.id} onSelectionChange={(k) => setLayerId(String(k))}>
          <TabList aria-label="Layers" className={styles.tabs}>
            {project.layers.map((l) => {
              const count = project.tokens.filter((t) => t.layerId === l.id).length
              return (
                <Tab key={l.id} id={l.id} className={styles.tab}>
                  {l.name || '(unnamed layer)'} <span className={styles.count}>{count}</span>
                </Tab>
              )
            })}
          </TabList>
        </Tabs>
        <div className={styles.summary}>
          <span className={styles.total}>{project.tokens.length} tokens</span>
          {blocking > 0 && (
            <span className={styles.chip}>
              <span className="sev sev-block" aria-hidden /> {blocking} blocking export
            </span>
          )}
          {flagged > 0 && (
            <span className={styles.chip}>
              <span className="sev sev-flag" aria-hidden /> {flagged} flagged
            </span>
          )}
          {analysis.placeholderCount > 0 && (
            <span className={styles.chip}>
              <span className="sev sev-placeholder" aria-hidden /> {analysis.placeholderCount}{' '}
              placeholder{analysis.placeholderCount === 1 ? '' : 's'}
            </span>
          )}
          <Select label="Show" value={filter} options={FILTERS} onChange={setFilter} />
        </div>
      </div>

      {layer.columns.length === 0 ? (
        <div className={styles.emptyLayer}>
          <p>
            The <strong>{layer.name}</strong> layer has no columns yet, so its tokens can't have names.
          </p>
          <p>
            <a href="#taxonomy">Add columns on the Taxonomy screen</a>, then come back to add tokens.
          </p>
        </div>
      ) : (
        <>
          <TokenTable
            project={project}
            layer={layer}
            rows={rows}
            analysis={analysis}
            issues={issues}
            onDetails={setDetailsFor}
            onDelete={(id) => deleteTokens([id])}
            checked={checked}
            onCheck={setChecked}
            onSelect={setSelectedId}
            selectedId={selectedId}
            filtered={filter !== 'all'}
          />
          {selection.length > 0 ? (
            <SelectionBar
              count={selection.length}
              nextStatus={nextStatus}
              onMark={markSelection}
              onDuplicate={duplicateSelection}
              onDuplicateAs={() => setDuplicatingAs(true)}
              onDelete={() => deleteTokens(selection)}
              onClear={() => setChecked(new Set())}
            />
          ) : (
          <div className={styles.below}>
            <Button variant="quiet" onPress={() => change('Add token', (p) => addToken(p, layer.id, layerTokens.at(-1)?.id).project)}>
              <PlusIcon />
              Add token
            </Button>
            <Button variant="quiet" onPress={() => setPasting(true)}>
              <PasteIcon />
              Paste tokens…
            </Button>
            {filter !== 'all' && rows.length < layerTokens.length && (
              <span className={styles.muted}>
                Showing {rows.length} of {layerTokens.length}.{' '}
                <AriaButton className={styles.linkButton} onPress={() => setFilter('all')}>
                  Show all
                </AriaButton>
              </span>
            )}
          </div>
          )}
        </>
      )}
      {duplicatingAs && selection.length > 0 && (
        <DuplicateAsDialog project={project} layer={layer} tokenIds={selection} onClose={() => setDuplicatingAs(false)} onDuplicate={duplicateSelectionAs} />
      )}

      {detailsFor && project.tokens.some((t) => t.id === detailsFor) && (
        <DetailsDialog tokenId={detailsFor} analysis={analysis} issues={issues.get(detailsFor) ?? []} onClose={() => setDetailsFor(undefined)} />
      )}
      {pasting && (
        <PastePanel
          layer={layer}
          isOpen
          onClose={() => setPasting(false)}
          onAdded={(ids) => {
            setFilter('all')
            if (ids[0]) setSelectedId(ids[0])
          }}
        />
      )}
      {confirmDialog}
    </div>
  )
}

function TokenTable(props: {
  project: Project
  layer: Layer
  rows: Token[]
  analysis: Analysis
  issues: Map<string, Issue[]>
  onDetails: (id: string) => void
  onDelete: (id: string) => void
  onSelect: (id: string) => void
  selectedId?: string
  filtered: boolean
  checked: ReadonlySet<string>
  onCheck: (ids: ReadonlySet<string>) => void
}) {
  const { project, layer, analysis } = props
  const { change } = useProject()
  const index = useMemo(() => indexProject(project), [project])
  const columns = layer.columns
    .filter((lc) => !lc.hidden)
    .map((lc) => ({ ...lc, column: index.columns.get(lc.columnId) }))
    .filter((c): c is typeof c & { column: TaxColumn } => !!c.column)
  // Column groups, drawn as a band above the headings once the layer has any.
  // The token's own details get a band of their own, so the name parts and the
  // rest of the row read as two halves.
  const groups = columnGroups(columns)
  const banded = columns.some((c) => c.group)
  const cls = (...names: (string | false | undefined)[]) => names.filter(Boolean).join(' ')
  const band = (label?: string) => banded && <span className={styles.band} aria-hidden>{label}</span>

  const { dragAndDropHooks } = useDragAndDrop({
    getItems: (keys) => [...keys].map((key) => ({ 'text/plain': String(key) })),
    onReorder: (e) => change('Reorder tokens', (p) => moveTokens(p, [...e.keys].map(String), String(e.target.key), e.target.dropPosition === 'before' ? 'before' : 'after')),
  })

  // Row selection: a checkbox per row, Shift for a range from the last one
  // clicked, Space on a cell to toggle its row, Escape to clear.
  const rowIds = props.rows.map((t) => t.id)
  const checkedCount = rowIds.filter((id) => props.checked.has(id)).length
  const anchor = useRef<string>(undefined)
  const shift = useRef(false)
  const check = (id: string, on: boolean) => {
    const next = toggleRows(props.checked, rowIds, anchor.current, id, on, shift.current)
    anchor.current = id
    // Shift counts for this press only. A later toggle with no pointer or key
    // event, such as a screen reader's virtual click, mustn't reuse it.
    shift.current = false
    props.onCheck(next)
  }
  const onSelectionKeys = (e: KeyboardEvent<HTMLElement>) => {
    const target = e.target as HTMLElement
    if (!target.matches('[role=gridcell], [role=rowheader]')) return
    const id = target.closest<HTMLElement>('[data-token-id]')?.dataset.tokenId
    if (e.key === ' ' && id) {
      e.preventDefault()
      e.stopPropagation()
      shift.current = e.shiftKey
      check(id, !props.checked.has(id))
    } else if (e.key === 'Escape' && checkedCount > 0) {
      e.stopPropagation()
      props.onCheck(new Set())
    } else if (e.key === 'a' && (e.metaKey || e.ctrlKey)) {
      e.preventDefault()
      e.stopPropagation()
      props.onCheck(new Set(rowIds))
    }
  }

  const nameForId = (id: string) => analysis.tokens.get(id)?.name
  const idForName = (name: string) => [...analysis.tokens.values()].find((t) => t.name === name)?.token.id

  return (
    <div
      className={cls(styles.tableWrap, banded && styles.banded)}
      onKeyDownCapture={(e) => {
        onSelectionKeys(e)
        if (!e.isPropagationStopped()) onGridKeyDownCapture(e)
      }}
      onFocus={() => {
        // Read where focus ended up, not the event's target: entering the table
        // with Shift+Tab lands on the last row's last control first, and React
        // Aria moves focus on to the remembered cell inside that same event.
        const id = (document.activeElement as HTMLElement | null)?.closest<HTMLElement>('[data-token-id]')?.dataset.tokenId
        if (id) props.onSelect(id)
      }}
    >
      <Table aria-label={`${layer.name} tokens`} className={styles.table} dragAndDropHooks={dragAndDropHooks} keyboardNavigationBehavior="tab">
        <TableHeader>
          <Column className={cls(styles.th, styles.selectColumn)}>
            {band()}
            <span className={styles.selectCell}>
              {/* Holds the grip's place, so the header checkbox lines up with the rows'. */}
              <span className={cls(styles.drag, styles.gripSpace)} aria-hidden>
                <GripIcon />
              </span>
              <Checkbox
                aria-label="Select all rows"
                isSelected={rowIds.length > 0 && checkedCount === rowIds.length}
                isIndeterminate={checkedCount > 0 && checkedCount < rowIds.length}
                isDisabled={rowIds.length === 0}
                onChange={() => props.onCheck(checkedCount === rowIds.length ? new Set() : new Set(rowIds))}
              >
                {null}
              </Checkbox>
              <span className={shared.srOnly}>Select and reorder</span>
            </span>
          </Column>
          {columns.map((c, i) => {
            const g = groups[i]!
            const labelsGroup = !!c.group && (i === 0 || g.startsGroup)
            return (
              <Column
                key={c.columnId}
                id={c.columnId}
                isRowHeader={i === 0}
                className={cls(styles.th, g.startsGroup && styles.groupEdge, labelsGroup && styles.labelsGroup)}
              >
                {band(labelsGroup ? c.group : undefined)}
                <span title={c.column.help}>
                  {c.group && <span className={shared.srOnly}>{c.group}: </span>}
                  {c.column.label}
                  {c.required && <span className={styles.required} aria-label="required"> *</span>}
                </span>
              </Column>
            )
          })}
          <Column className={cls(styles.th, banded && styles.split, banded && styles.labelsGroup)}>
            {band('Token')}
            Name
          </Column>
          {['Type', 'Value', 'Description', 'Problems'].map((label) => (
            <Column key={label} className={styles.th}>
              {band()}
              {label}
            </Column>
          ))}
          <Column className={styles.th}>
            {band()}
            <span className={shared.srOnly}>Actions</span>
          </Column>
        </TableHeader>
        <TableBody
          renderEmptyState={() => (
            <p className={styles.empty}>{props.filtered ? 'Nothing matches this filter.' : 'No tokens in this layer yet. Add one below.'}</p>
          )}
        >
          {props.rows.map((token) => {
            const a = analysis.tokens.get(token.id)
            const rowIssues = props.issues.get(token.id) ?? []
            const type = a?.type.type
            const value = token.values[DEFAULT_MODE]
            const valueText = formatValue(value, nameForId)
            return (
              <Row
                key={token.id}
                id={token.id}
                data-token-id={token.id}
                className={cls(styles.row, props.selectedId === token.id && styles.selected, props.checked.has(token.id) && styles.checked)}
              >
                <Cell className={cls(styles.td, styles.selectColumn)}>
                  <span
                    className={styles.selectCell}
                    onPointerDownCapture={(e) => (shift.current = e.shiftKey)}
                    onKeyDownCapture={(e) => (shift.current = e.shiftKey)}
                    // A virtual click (VoiceOver) comes with neither event above. A real
                    // click arrives after the toggle, so it mustn't undo check()'s reset.
                    onClickCapture={(e) => {
                      if (e.detail === 0) shift.current = e.shiftKey
                    }}
                  >
                    <AriaButton slot="drag" className={styles.drag} aria-label="Drag to reorder">
                      <GripIcon />
                    </AriaButton>
                    <Checkbox aria-label={`Select ${a?.name || 'row'}`} isSelected={props.checked.has(token.id)} onChange={(on) => check(token.id, on)}>
                      {null}
                    </Checkbox>
                  </span>
                </Cell>
                {columns.map((c, i) => {
                  const cell = token.cells[c.columnId]
                  const text = cellText(cell, index) ?? ''
                  const flagged = (cell !== undefined && 'unknown' in cell) || rowIssues.some((i) => i.code === 'word-not-in-layer' && i.columnId === c.columnId)
                  return (
                    <Cell key={c.columnId} className={cls(styles.td, groups[i]!.startsGroup && styles.groupEdge)} textValue={text} data-column-id={c.columnId}>
                      <EditableCell
                        label={c.column.label}
                        display={<span className={flagged ? styles.unknown : undefined}>{text}</span>}
                        editor={(done, char, cancelled) => (
                          <TextEditor
                            label={c.column.label}
                            initial={char ?? text}
                            committed={text}
                            done={done}
                            cancelled={cancelled}
                            suggestions={() => wordsForLayer(c.column, token.layerId).map((w) => ({ id: w.id, text: w.text, hint: w.description }))}
                            help={c.column.help}
                            onCommit={(t) => change(`Edit ${c.column.label}`, (p) => setCellText(p, token.id, c.columnId, t))}
                          />
                        )}
                      />
                    </Cell>
                  )
                })}
                <Cell className={cls(styles.td, styles.nameCell, banded && styles.split)} textValue={a?.name}>
                  <span className={token.deprecated ? styles.deprecated : undefined} title={typeof token.deprecated === 'string' ? `Deprecated: ${token.deprecated}` : undefined}>
                    {a?.name ? <TokenName path={a.path} /> : <span className={styles.faint}>—</span>}
                  </span>
                  {token.status === 'approved' && (
                    <span className={styles.approved} title="Approved. You'll be asked before a taxonomy change renames it.">
                      <CheckIcon />
                      <span className={shared.srOnly}>Approved</span>
                    </span>
                  )}
                </Cell>
                <Cell className={styles.td}>
                  <TypeSelect
                    token={token}
                    suggested={a?.type.source === 'rule' ? a.type.type : undefined}
                    conflict={a?.type.source === 'conflict' ? a.type.candidates : undefined}
                  />
                </Cell>
                <Cell className={styles.td} textValue={valueText}>
                  <EditableCell
                    label="Value"
                    display={
                      <span className={rowIssues.some((i) => VALUE_PROBLEMS.has(i.code)) ? styles.badValue : undefined}>
                        <ValueDisplay token={token} type={type} text={valueText} />
                      </span>
                    }
                    editor={(done, char, cancelled) => (
                      <TextEditor
                        label="Value"
                        code
                        initial={char ?? valueText}
                        committed={valueText}
                        done={done}
                        cancelled={cancelled}
                        suggestions={(t) => (t.trim().startsWith('{') ? aliasSuggestions(analysis, token.id, type) : [])}
                        onCommit={(t) => change('Edit value', (p) => setValue(p, token.id, parseValueText(t, idForName)))}
                      />
                    )}
                  />
                </Cell>
                <Cell className={`${styles.td} ${styles.descriptionCell}`} textValue={token.description}>
                  <EditableCell
                    label="Description"
                    display={<span className={styles.description}>{token.description}</span>}
                    editor={(done, char, cancelled) => (
                      <TextEditor
                        label="Description"
                        initial={char ?? token.description ?? ''}
                        committed={token.description ?? ''}
                        done={done}
                        cancelled={cancelled}
                        onCommit={(t) => change('Edit description', (p) => updateToken(p, token.id, (x) => withOptional(x, 'description', t)))}
                      />
                    )}
                  />
                </Cell>
                <Cell className={styles.td}>
                  <IssuesButton token={token} issues={rowIssues} />
                </Cell>
                <Cell className={styles.td}>
                  <MenuButton
                    label="Token actions"
                    size="small"
                    items={[
                      { id: 'details', label: 'Details…', onAction: () => props.onDetails(token.id) },
                      {
                        id: 'status',
                        label: token.status === 'approved' ? 'Mark draft' : 'Mark approved',
                        onAction: () => change('Change status', (p) => setStatus(p, [token.id], token.status === 'approved' ? 'draft' : 'approved')),
                      },
                      { id: 'below', label: 'Add token below', onAction: () => change('Add token', (p) => addToken(p, layer.id, token.id).project) },
                      { id: 'dup', label: 'Duplicate', onAction: () => change('Duplicate token', (p) => duplicateToken(p, token.id).project) },
                      { id: 'delete', label: 'Delete', danger: true, onAction: () => props.onDelete(token.id) },
                    ]}
                  >
                    <MoreIcon />
                  </MenuButton>
                </Cell>
              </Row>
            )
          })}
        </TableBody>
      </Table>
    </div>
  )
}

/** Takes the place of the bar below the table while rows are selected. */
function SelectionBar(props: {
  count: number
  nextStatus: Token['status']
  onMark: () => void
  onDuplicate: () => void
  onDuplicateAs: () => void
  onDelete: () => void
  onClear: () => void
}) {
  return (
    <div className={styles.selectionBar} role="toolbar" aria-label="Selected tokens">
      <span className={styles.selectionCount} aria-live="polite">
        {props.count} selected
      </span>
      <Button variant="quiet" onPress={props.onMark}>
        <CheckIcon />
        Mark {props.nextStatus}
      </Button>
      <Button variant="quiet" onPress={props.onDuplicate}>
        <CopyIcon />
        Duplicate
      </Button>
      <Button variant="quiet" onPress={props.onDuplicateAs}>
        <CopyIcon />
        Duplicate as…
      </Button>
      <Button variant="quiet" onPress={props.onDelete}>
        Delete
      </Button>
      <span className={styles.selectionHint}>Shift-click a checkbox to select a range. Space selects the focused row.</span>
      <Button variant="quiet" onPress={props.onClear} aria-label="Clear selection">
        <CloseIcon />
        Clear
      </Button>
    </div>
  )
}

/** Problems that live in the value cell, marked there with a red underline. */
const VALUE_PROBLEMS = new Set<Issue['code']>(['invalid-value', 'alias-missing', 'alias-circular', 'alias-type-mismatch', 'reference-missing'])

function withOptional<T extends object, K extends keyof T>(obj: T, key: K, text: string): T {
  const next = { ...obj }
  if (text.trim()) (next as Record<K, unknown>)[key] = text.trim()
  else delete next[key]
  return next
}

function aliasSuggestions(analysis: Analysis, selfId: string, type: TokenType | undefined): Suggestion[] {
  const out: Suggestion[] = []
  for (const t of analysis.tokens.values()) {
    if (t.token.id === selfId || !t.name) continue
    if (type && t.type.type && t.type.type !== type) continue
    out.push({ id: t.token.id, text: `{${t.name}}`, hint: t.type.type })
  }
  return out
}

function ValueDisplay({ token, type, text }: { token: Token; type?: TokenType; text: string }) {
  const value = token.values[DEFAULT_MODE]
  if (!value || value.kind === 'placeholder') {
    return (
      <span className={styles.placeholderValue}>

        {type ? `placeholder.${type}` : 'needs a type'}
      </span>
    )
  }
  const swatch = type === 'color' && value.kind === 'literal' ? colorText(value.value) : undefined
  return (
    <span className={styles.value}>
      {swatch && <span className={styles.swatch} style={{ background: swatch }} aria-hidden />}
      {value.kind === 'alias' ? <span className={styles.alias}>{text}</span> : text}
    </span>
  )
}

function TypeSelect(props: { token: Token; suggested?: TokenType; conflict?: TokenType[] }) {
  const { change } = useProject()
  const AUTO = '__auto'
  const autoLabel = props.conflict ? `rules disagree: ${props.conflict.join(' / ')}` : props.suggested ? `${props.suggested} (from rules)` : 'none (no rule)'
  return (
    <Select<string>
      label="Type"
      quiet
      className={props.token.typeOverride ? undefined : styles.autoType}
      value={props.token.typeOverride ?? AUTO}
      options={[{ id: AUTO, label: autoLabel, textValue: 'auto' }, ...TOKEN_TYPES.map((t) => ({ id: t, label: t }))]}
      onChange={(v) =>
        change('Change type', (p) =>
          updateToken(p, props.token.id, (t) => {
            const { typeOverride: _o, ...rest } = t
            return v === AUTO ? rest : { ...rest, typeOverride: v as TokenType }
          }),
        )
      }
    />
  )
}

/**
 * A token name with its separators dimmed, so the words that build it stand
 * out. Set from those words, so one like "on-primary" stays whole.
 */
function TokenName({ path }: { path: string[] }) {
  return (
    <>
      {path.map((part, i) => (
        <span key={i}>
          {i > 0 && <span className={styles.sep}>{NAME_SEPARATOR}</span>}
          {part}
        </span>
      ))}
    </>
  )
}

function IssuesButton({ token, issues }: { token: Token; issues: Issue[] }) {
  const { change, project } = useProject()
  if (!issues.length) return <span className={shared.srOnly}>No problems</span>
  const blocks = issues.filter((i) => i.severity === 'block')
  // A placeholder already shows in its value cell, so it isn't counted here.
  const flags = issues.filter((i) => i.severity === 'flag' && i.code !== 'placeholder')
  if (!blocks.length && !flags.length) return <span className={shared.srOnly}>No problems</span>
  const label = [blocks.length && `${blocks.length} blocking`, flags.length && `${flags.length} flagged`].filter(Boolean).join(', ')
  return (
    <DialogTrigger>
      <AriaButton className={styles.issuesButton} aria-label={`Problems: ${label}`}>
        {blocks.length > 0 && (
          <span className={styles.sevCount}>
            <span className="sev sev-block" aria-hidden />
            {blocks.length} blocking
          </span>
        )}
        {flags.length > 0 && (
          <span className={styles.sevCount}>
            <span className="sev sev-flag" aria-hidden />
            {flags.length} flagged
          </span>
        )}
      </AriaButton>
      <Popover className={styles.popover} placement="bottom end">
        <Dialog className={styles.issuesDialog} aria-label="Problems">
          <ul className={styles.issueList}>
            {issues.map((i, n) => {
              const cell = i.columnId ? token.cells[i.columnId] : undefined
              const unknownText = i.code === 'unknown-word' && cell && 'unknown' in cell ? cell.unknown : undefined
              const column = project.columns.find((c) => c.id === i.columnId)
              const layer = project.layers.find((l) => l.id === token.layerId)
              return (
                <li key={n}>
                  <span className={`sev ${i.severity === 'block' ? 'sev-block' : 'sev-flag'}`} aria-hidden />
                  <span>
                    {i.message}
                    {unknownText && column && (
                      <>
                        {' '}
                        <Button size="small" onPress={() => change(`Add word "${unknownText}"`, (p) => addWord(p, column.id, unknownText).project)}>
                          Add to {column.label}
                        </Button>
                      </>
                    )}{' '}
                    {layer && <AllowWordButton token={token} layer={layer} issue={i} onAllowed={() => focusCell(token.id, i.columnId!)} />}
                  </span>
                </li>
              )
            })}
          </ul>
        </Dialog>
      </Popover>
    </DialogTrigger>
  )
}

function DetailsDialog(props: { tokenId: string; analysis: Analysis; issues: Issue[]; onClose: () => void }) {
  const { project, change } = useProject()
  const token = project.tokens.find((t) => t.id === props.tokenId)!
  const a = props.analysis.tokens.get(token.id)
  const edit = (label: string, fn: (t: Token) => Token) => change(label, (p) => updateToken(p, token.id, fn))
  const deprecated = token.deprecated !== undefined && token.deprecated !== false
  return (
    <ModalDialog isOpen onClose={props.onClose} title={a?.name || 'Token details'} wide>
      <div className={styles.details}>
        <DescriptionField value={token.description ?? ''} onCommit={(t) => edit('Edit description', (x) => withOptional(x, 'description', t))} />
        <div className={styles.detailRow}>
          <Checkbox
            isSelected={deprecated}
            onChange={(on) =>
              edit(on ? 'Deprecate token' : 'Undeprecate token', (x) => {
                const { deprecated: _d, ...rest } = x
                return on ? { ...rest, deprecated: true } : rest
              })
            }
          >
            Deprecated
          </Checkbox>
          {deprecated && (
            <InlineText
              label="Reason (optional)"
              showLabel
              placeholder="Use color-primary-idle instead"
              value={typeof token.deprecated === 'string' ? token.deprecated : ''}
              onCommit={(t) => edit('Edit deprecation reason', (x) => ({ ...x, deprecated: t || true }))}
            />
          )}
        </div>
        <div className={styles.detailRow}>
          <Select
            label="Status"
            showLabel
            value={token.status}
            options={[
              { id: 'draft', label: 'Draft' },
              { id: 'approved', label: 'Approved' },
            ]}
            onChange={(status) => edit('Change status', (x) => ({ ...x, status }))}
          />
          <InlineText label="Owner" showLabel placeholder="Who looks after it" value={token.owner ?? ''} onCommit={(t) => edit('Edit owner', (x) => withOptional(x, 'owner', t))} />
        </div>
        <InlineText label="Notes" showLabel placeholder="Anything else worth knowing" value={token.notes ?? ''} onCommit={(t) => edit('Edit notes', (x) => withOptional(x, 'notes', t))} />
        {props.issues.length > 0 && (
          <div>
            <h3 className={styles.detailHeading}>Problems</h3>
            <ul className={styles.issueList}>
              {props.issues.map((i, n) => (
                <li key={n}>
                  <span className={`sev ${i.severity === 'block' ? 'sev-block' : 'sev-flag'}`} aria-hidden />
                  <span>{i.message}</span>
                </li>
              ))}
            </ul>
          </div>
        )}
        <div className={styles.dialogActions}>
          <Button variant="primary" onPress={props.onClose}>
            Done
          </Button>
        </div>
      </div>
    </ModalDialog>
  )
}

function DescriptionField(props: { value: string; onCommit: (v: string) => void }) {
  const [draft, setDraft] = useState<string | null>(null)
  return (
    <TextField
      value={draft ?? props.value}
      onChange={setDraft}
      onBlur={() => {
        if (draft !== null && draft.trim() !== props.value) props.onCommit(draft)
        setDraft(null)
      }}
      className={styles.field}
    >
      <Label className={styles.fieldLabel}>Description</Label>
      <TextArea className={styles.textarea} rows={3} />
    </TextField>
  )
}
