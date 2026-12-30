import {
  addColumn,
  addLayer,
  addLayerColumn,
  addTypeRule,
  addWord,
  columnGroups,
  copyLayer,
  findWord,
  layersUsingColumn,
  moveColumn,
  moveLayer,
  moveLayerColumn,
  moveLayerColumnTo,
  moveWord,
  NAME_SEPARATOR,
  previewRenames,
  removeColumn,
  removeLayer,
  removeLayerColumn,
  removeTypeRule,
  removeWord,
  renameWord,
  setLayerColumnGroup,
  setNamespace,
  setWordDescription,
  setWordLayers,
  splitGroups,
  TOKEN_TYPES,
  tokenName,
  updateColumn,
  updateLayer,
  updateLayerColumn,
  updateTypeRule,
  wordAllowedIn,
  wordsForLayer,
  wordUsage,
  type Column,
  type Layer,
  type Project,
  type TokenType,
  type TypeRule,
  type Word,
} from '../../core'
import { useProject } from '../store'
import { useRef, useState, type DragEvent } from 'react'
import { useDrag, useDrop } from 'react-aria-components'
import { AddField } from '../ui/AddField'
import { Button } from '../ui/Button'
import { Checkbox } from '../ui/Checkbox'
import { InlineText } from '../ui/InlineText'
import { MenuButton } from '../ui/MenuButton'
import { ModalDialog } from '../ui/ModalDialog'
import { Select } from '../ui/Select'
import { useConfirm } from '../ui/useConfirm'
import { ArrowDownIcon, ArrowUpIcon, CloseIcon, GripIcon, MoreIcon } from '../ui/icons'
import { RenamePreview } from './RenamePreview'
import shared from '../ui/shared.module.css'
import styles from './TaxonomyScreen.module.css'

export function TaxonomyScreen() {
  const { project } = useProject()
  const [confirm, confirmDialog] = useConfirm()
  const change = useTaxonomyChange(confirm)

  return (
    <div className={styles.screen}>
      {/* First, so a shared prefix isn't typed into layer names or columns before this is found. */}
      <section className={styles.section} aria-labelledby="namespace-heading">
        <div className={styles.sectionHead}>
          <h2 id="namespace-heading">Namespace</h2>
          <p className={styles.help}>
            An optional prefix, such as <code>ds</code>, that starts every name in every layer. Set it here once, and leave it out of layer names and columns.
          </p>
        </div>
        <InlineText
          label="Namespace"
          code
          placeholder="none"
          className={styles.namespace}
          value={project.namespace ?? ''}
          validate={(v) => (/[{}.\s]|^\$/.test(v) ? "Can't contain spaces, {, } or ., or start with $" : undefined)}
          onCommit={(v) => change(v ? 'Set namespace' : 'Clear namespace', (p) => setNamespace(p, v))}
        />
      </section>

      <section className={styles.section} aria-labelledby="layers-heading">
        <div className={styles.sectionHead}>
          <h2 id="layers-heading">Layers</h2>
          <p className={styles.help}>Each layer picks columns from the shared pool below, in the order they appear in its names.</p>
        </div>
        <div className={`${styles.cards} ${styles.layerCards}`}>
          {project.layers.map((layer, i) => (
            <LayerCard key={layer.id} layer={layer} index={i} confirm={confirm} />
          ))}
        </div>
        <AddField
          label="New layer"
          placeholder="Add a layer…"
          validate={(v) => (project.layers.some((l) => l.name === v) ? 'There is already a layer with that name' : undefined)}
          onAdd={(name) => change(`Add layer "${name}"`, (p) => addLayer(p, name).project)}
        />
      </section>

      <section className={styles.section} aria-labelledby="columns-heading">
        <div className={styles.sectionHead}>
          <h2 id="columns-heading">Columns and words</h2>
          <p className={styles.help}>
            The shared pool. A word is defined once, and every layer using its column gets it, unless you limit the word to some layers. Renaming a word renames every token that uses it.
          </p>
        </div>
        <div className={styles.cards}>
          {project.columns.map((column, i) => (
            <ColumnCard key={column.id} column={column} index={i} confirm={confirm} />
          ))}
        </div>
        <AddField
          label="New column"
          placeholder="Add a column, such as category…"
          validate={(v) => (project.columns.some((c) => c.label === v) ? 'There is already a column with that name' : undefined)}
          onAdd={(label) => change(`Add column "${label}"`, (p) => addColumn(p, label).project)}
        />
      </section>

      <section className={styles.section} aria-labelledby="rules-heading">
        <div className={styles.sectionHead}>
          <h2 id="rules-heading">Type rules</h2>
          <p className={styles.help}>
            Suggest a type from the words in a row. The rule matching the most words wins; a tie with different types is flagged. A type set on a row always wins.
          </p>
        </div>
        <TypeRules />
      </section>
      {confirmDialog}
    </div>
  )
}

type Confirm = ReturnType<typeof useConfirm>[0]

/**
 * Apply a taxonomy change as one undoable step. When it would rename approved
 * tokens, show the old and new names (and any duplicates) first; drafts skip this.
 */
function useTaxonomyChange(confirm: Confirm) {
  const { project, change } = useProject()
  return async (label: string, fn: (p: Project) => Project) => {
    const preview = previewRenames(project, fn(project))
    if (preview.renames.length > 0) {
      const n = preview.renames.length
      const ok = await confirm({
        title: `Rename ${n} approved token${n === 1 ? '' : 's'}?`,
        message: <RenamePreview project={project} preview={preview} />,
        confirmLabel: 'Apply change',
        wide: true,
      })
      if (!ok) return
    }
    change(label, fn)
  }
}

/** An example name for the layer: its first token if it has one, otherwise the first word of each column that the layer allows. */
function exampleName(project: Project, layer: Layer): { text: string; fromToken: boolean } {
  const token = project.tokens.find((t) => t.layerId === layer.id && tokenName(project, t))
  if (token) return { text: tokenName(project, token), fromToken: true }
  const parts: string[] = []
  if (project.namespace) parts.push(project.namespace)
  if (layer.includeInName) parts.push(layer.name)
  for (const lc of layer.columns) {
    if (lc.hidden) continue
    const col = project.columns.find((c) => c.id === lc.columnId)
    if (col) parts.push(wordsForLayer(col, layer.id)[0]?.text ?? `{${col.label}}`)
  }
  return { text: parts.join(NAME_SEPARATOR), fromToken: false }
}

/** Why a column can't have this name, if it can't. */
function columnNameError(project: Project, columnId: string, name: string): string | undefined {
  if (!name) return 'Give the column a name'
  return project.columns.some((c) => c.id !== columnId && c.label === name) ? 'Another column has that name' : undefined
}

type DraggedColumn = { columnId: string; index: number; label: string } | undefined

/** Only rows of the same layer take a dragged column; browsers won't paste this type into text fields. */
const LAYER_COLUMN_DRAG_TYPE = 'application/x-token-taxonomy-layer-column'

/**
 * A row of a layer's column table. Drag its grip onto another row and the column
 * takes that row's place, in one step. With the keyboard: focus the grip, press
 * Enter, Tab to a row, and press Enter. Only the grip is draggable, so text in
 * the name and group fields can still be selected with the mouse, and Tab still moves
 * through every control.
 */
function LayerColumnRow({
  layer,
  lc,
  index,
  label,
  startsGroup,
  dragging,
  draggingRef,
  setDragging,
  edit,
}: {
  layer: Layer
  lc: Layer['columns'][number]
  index: number
  label: string
  startsGroup: boolean
  dragging: DraggedColumn
  draggingRef: { current: DraggedColumn }
  setDragging: (d: DraggedColumn) => void
  edit: (label: string, fn: (p: Project) => Project) => void
}) {
  const { project } = useProject()
  const inPool = project.columns.some((c) => c.id === lc.columnId)
  const alsoIn = layersUsingColumn(project, lc.columnId).filter((l) => l.id !== layer.id)
  const rowRef = useRef<HTMLTableRowElement>(null)
  const { dragProps, isDragging } = useDrag({
    getItems: () => [{ [LAYER_COLUMN_DRAG_TYPE]: lc.columnId }],
    getAllowedDropOperations: () => ['move'],
    onDragStart: () => setDragging({ columnId: lc.columnId, index, label }),
    onDragEnd: () => setDragging(undefined),
  })
  const { dropProps, isDropTarget } = useDrop({
    ref: rowRef,
    getDropOperation: (types) => {
      const d = draggingRef.current
      return d && d.columnId !== lc.columnId && types.has(LAYER_COLUMN_DRAG_TYPE) ? 'move' : 'cancel'
    },
    onDrop: () => {
      const d = draggingRef.current
      if (!d || d.columnId === lc.columnId) return
      // A keyboard drop leaves focus on this row, which stops taking focus once the drag ends.
      const tbody = document.activeElement === rowRef.current ? rowRef.current?.closest('tbody') : undefined
      // Taking this row's place: a column moving down goes after it, one moving up before it.
      edit('Reorder columns', (p) => moveLayerColumnTo(p, layer.id, d.columnId, lc.columnId, d.index < index ? 'after' : 'before'))
      if (tbody) requestAnimationFrame(() => tbody.querySelector<HTMLElement>(`[data-drag-column="${CSS.escape(d.columnId)}"]`)?.focus())
    },
  })
  // Show the whole row under the pointer while dragging, not just the grip.
  const onDragStart = (e: DragEvent<HTMLElement>) => {
    dragProps.onDragStart?.(e)
    if (rowRef.current) e.dataTransfer.setDragImage(rowRef.current, 16, rowRef.current.offsetHeight / 2)
  }
  const target = dragging && dragging.columnId !== lc.columnId
  const className = [
    lc.hidden && styles.hiddenColumn,
    startsGroup && styles.groupStart,
    isDragging && styles.dragging,
    isDropTarget && (dragging && dragging.index < index ? styles.dropAfter : styles.dropBefore),
  ]
    .filter(Boolean)
    .join(' ')
  return (
    <tr
      ref={rowRef}
      {...dropProps}
      // A keyboard drag moves focus from row to row, so rows take focus only then.
      tabIndex={target ? -1 : undefined}
      aria-label={target ? `Move ${dragging.label} to ${label}'s place` : undefined}
      className={className || undefined}
    >
      <td className={styles.dragColumn}>
        <span {...dragProps} onDragStart={onDragStart} role="button" tabIndex={0} aria-label={`Drag ${label} to reorder`} data-drag-column={lc.columnId} className={styles.drag}>
          <GripIcon />
        </span>
      </td>
      <td>
        {inPool ? (
          <InlineText
            label={`${label} name`}
            value={label}
            title={label}
            className={styles.columnName}
            hint={alsoIn.length ? `Also renames it in the ${new Intl.ListFormat('en').format(alsoIn.map((l) => l.name))} layer${alsoIn.length === 1 ? '' : 's'}.` : undefined}
            validate={(v) => columnNameError(project, lc.columnId, v)}
            onCommit={(v) => edit('Rename column', (p) => updateColumn(p, lc.columnId, { label: v }))}
          />
        ) : (
          label
        )}
      </td>
      <td>
        <InlineText
          label={`${label} group`}
          value={lc.group ?? ''}
          placeholder="—"
          className={styles.groupField}
          onCommit={(group) => edit(group ? 'Set column group' : 'Clear column group', (p) => setLayerColumnGroup(p, layer.id, lc.columnId, group))}
        />
      </td>
      <td>
        {/* Required and Hidden exclude each other; a box that is already ticked can always be unticked. */}
        <Checkbox
          isSelected={lc.required}
          isDisabled={lc.hidden && !lc.required}
          onChange={(v) => edit('Change required', (p) => updateLayerColumn(p, layer.id, lc.columnId, { required: v }))}
        >
          <span className={shared.srOnly}>{label} required{lc.hidden && !lc.required ? ' (not while hidden)' : ''}</span>
        </Checkbox>
      </td>
      <td>
        <Checkbox
          isSelected={lc.hidden}
          isDisabled={lc.required && !lc.hidden}
          onChange={(v) => edit(v ? 'Hide column' : 'Show column', (p) => updateLayerColumn(p, layer.id, lc.columnId, { hidden: v }))}
        >
          <span className={shared.srOnly}>{label} hidden{lc.required && !lc.hidden ? ' (not while required)' : ''}</span>
        </Checkbox>
      </td>
      <td className={styles.rowActions}>
        <Button size="small" variant="quiet" aria-label={`Move ${label} earlier`} isDisabled={index === 0} onPress={() => edit('Reorder columns', (p) => moveLayerColumn(p, layer.id, lc.columnId, -1))}>
          <ArrowUpIcon />
        </Button>
        <Button
          size="small"
          variant="quiet"
          aria-label={`Move ${label} later`}
          isDisabled={index === layer.columns.length - 1}
          onPress={() => edit('Reorder columns', (p) => moveLayerColumn(p, layer.id, lc.columnId, 1))}
        >
          <ArrowDownIcon />
        </Button>
        <Button size="small" variant="quiet" aria-label={`Remove ${label} from ${layer.name}`} onPress={() => edit('Remove column from layer', (p) => removeLayerColumn(p, layer.id, lc.columnId))}>
          <CloseIcon />
        </Button>
      </td>
    </tr>
  )
}

function LayerCard({ layer, index, confirm }: { layer: Layer; index: number; confirm: Confirm }) {
  const { project } = useProject()
  const change = useTaxonomyChange(confirm)
  const tokenCount = project.tokens.filter((t) => t.layerId === layer.id).length
  const example = exampleName(project, layer)
  const unused = project.columns.filter((c) => !layer.columns.some((lc) => lc.columnId === c.id))
  const groups = columnGroups(layer.columns)
  const split = splitGroups(layer.columns)
  const edit = (label: string, fn: (p: Project) => Project) => change(label, fn)

  // The column being dragged, if any. A ref as well as state: a keyboard drag asks
  // the rows whether they take the drop before React has re-rendered.
  const draggingRef = useRef<DraggedColumn>(undefined)
  const [dragging, setDraggingState] = useState<DraggedColumn>()
  const setDragging = (d: DraggedColumn) => {
    draggingRef.current = d
    setDraggingState(d)
  }

  const remove = async () => {
    const ok = await confirm({
      title: `Delete the ${layer.name} layer?`,
      message: tokenCount
        ? `Its ${tokenCount} token${tokenCount === 1 ? '' : 's'} will be deleted too. You can undo this.`
        : 'It has no tokens. You can undo this.',
      confirmLabel: 'Delete layer',
      danger: true,
    })
    if (ok) edit(`Delete layer "${layer.name}"`, (p) => removeLayer(p, layer.id))
  }

  return (
    <article className={styles.card} aria-label={`Layer ${layer.name}`}>
      <header className={styles.cardHead}>
        <InlineText
          label="Layer name"
          value={layer.name}
          placeholder="Name this layer"
          className={styles.cardTitle}
          validate={(v) => (!v ? 'Give the layer a name' : project.layers.some((l) => l.id !== layer.id && l.name === v) ? 'Another layer has that name' : undefined)}
          onCommit={(name) => edit('Rename layer', (p) => updateLayer(p, layer.id, { name }))}
        />
        <span className={styles.muted}>
          {tokenCount} token{tokenCount === 1 ? '' : 's'}
        </span>
        <MenuButton
          label={`${layer.name} layer actions`}
          size="small"
          items={[
            { id: 'copy', label: 'Copy layer', onAction: () => edit('Copy layer', (p) => copyLayer(p, layer.id, `${layer.name} copy`).project) },
            { id: 'up', label: 'Move up', disabled: index === 0, onAction: () => edit('Move layer', (p) => moveLayer(p, layer.id, -1)) },
            { id: 'down', label: 'Move down', disabled: index === project.layers.length - 1, onAction: () => edit('Move layer', (p) => moveLayer(p, layer.id, 1)) },
            { id: 'delete', label: 'Delete layer…', danger: true, disabled: project.layers.length === 1, onAction: remove },
          ]}
        >
          <MoreIcon />
        </MenuButton>
      </header>

      <p className={styles.example}>
        <span className={styles.muted}>{example.fromToken ? 'Example' : 'Pattern'}:</span> <code>{example.text || '—'}</code>
      </p>

      <Checkbox isSelected={layer.includeInName} onChange={(v) => edit(v ? 'Add layer name to names' : 'Remove layer name from names', (p) => updateLayer(p, layer.id, { includeInName: v }))}>
        Start names with {layer.name.trim() ? `“${layer.name}”` : 'the layer name (unnamed)'}
      </Checkbox>

      {layer.columns.length > 0 ? (
        <>
          <table className={styles.layerColumns}>
            <thead>
              <tr>
                <th className={styles.dragColumn}>
                  <span className={shared.srOnly}>Drag to reorder</span>
                </th>
                <th>Column, in name order</th>
                <th>Group</th>
                <th>Required</th>
                <th>Hidden</th>
                <th>
                  <span className={shared.srOnly}>Actions</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {layer.columns.map((lc, i) => {
                const column = project.columns.find((c) => c.id === lc.columnId)
                const label = column?.label ?? '(missing column)'
                return (
                  <LayerColumnRow
                    key={lc.columnId}
                    layer={layer}
                    lc={lc}
                    index={i}
                    label={label}
                    startsGroup={!!groups[i]?.startsGroup}
                    dragging={dragging}
                    draggingRef={draggingRef}
                    setDragging={setDragging}
                    edit={edit}
                  />
                )
              })}
            </tbody>
          </table>
          {split.length > 0 && (
            <p className={styles.splitGroup}>
              {split.length === 1 ? 'Group' : 'Groups'} split by other columns: {split.join(', ')}. Move each group's columns next to each other.
            </p>
          )}
          <p className={styles.groupHelp}>
            Columns with the same group are labelled together above the token table's headings. Give a column an existing group and it moves to the end of that group.
          </p>
          <p className={styles.groupHelp}>A required column can't be hidden, and a hidden column can't be required: hidden columns are left out of names and the token table, so a word couldn't be added there.</p>
        </>
      ) : (
        <p className={styles.muted}>No columns yet.</p>
      )}

      <div className={styles.addRow}>
        {unused.length > 0 && (
          <Select<string>
            label={`Add a column to ${layer.name}`}
            placeholder="Add a column…"
            value={null}
            options={unused.map((c) => ({ id: c.id, label: c.label }))}
            onChange={(id) => edit('Add column to layer', (p) => addLayerColumn(p, layer.id, id))}
          />
        )}
        <AddField
          label={`New column for ${layer.name}`}
          placeholder="New column…"
          validate={(v) => (project.columns.some((c) => c.label === v) ? 'Already in the pool; add it from the menu' : undefined)}
          onAdd={(label) =>
            edit(`Add column "${label}"`, (p) => {
              const { project: next, columnId } = addColumn(p, label)
              return addLayerColumn(next, layer.id, columnId)
            })
          }
        />
      </div>
    </article>
  )
}

function ColumnCard({ column, index, confirm }: { column: Column; index: number; confirm: Confirm }) {
  const { project } = useProject()
  const change = useTaxonomyChange(confirm)
  const usedBy = layersUsingColumn(project, column.id)
  const [describing, setDescribing] = useState<string>()
  const [limiting, setLimiting] = useState<string>()
  const limitedWord = column.words.find((w) => w.id === limiting)
  const describedWord = column.words.find((w) => w.id === describing)

  const deleteWord = async (wordId: string, text: string) => {
    const uses = wordUsage(project, column.id, wordId)
    const rules = project.typeRules.filter((r) => r.when.some((w) => w.wordId === wordId)).length
    if (uses || rules) {
      const parts = [
        uses && `${uses} token${uses === 1 ? ' uses' : 's use'} it and will keep “${text}” as a flagged word`,
        rules && `${rules} type rule${rules === 1 ? '' : 's'} that depend${rules === 1 ? 's' : ''} on it will be deleted`,
      ].filter(Boolean)
      const ok = await confirm({ title: `Remove “${text}”?`, message: parts.join('. ') + '. You can undo this.', confirmLabel: 'Remove word', danger: true })
      if (!ok) return
    }
    change(`Remove word "${text}"`, (p) => removeWord(p, column.id, wordId))
  }

  return (
    <article className={styles.card} aria-label={`Column ${column.label}`}>
      <header className={styles.cardHead}>
        <InlineText
          label="Column name"
          value={column.label}
          className={styles.cardTitle}
          validate={(v) => columnNameError(project, column.id, v)}
          onCommit={(label) => change('Rename column', (p) => updateColumn(p, column.id, { label }))}
        />
        <span className={styles.muted}>{usedBy.length ? `in ${usedBy.map((l) => l.name).join(', ')}` : 'not in any layer'}</span>
        <MenuButton
          label={`${column.label} column actions`}
          size="small"
          items={[
            { id: 'up', label: 'Move up', disabled: index === 0, onAction: () => change('Move column', (p) => moveColumn(p, column.id, -1)) },
            { id: 'down', label: 'Move down', disabled: index === project.columns.length - 1, onAction: () => change('Move column', (p) => moveColumn(p, column.id, 1)) },
            {
              id: 'delete',
              label: usedBy.length ? 'Delete (remove from layers first)' : 'Delete column',
              danger: true,
              disabled: usedBy.length > 0,
              onAction: () => change(`Delete column "${column.label}"`, (p) => removeColumn(p, column.id)),
            },
          ]}
        >
          <MoreIcon />
        </MenuButton>
      </header>
      <InlineText
        label={`Help for ${column.label}`}
        placeholder="What this column is for (optional)"
        value={column.help ?? ''}
        multiline
        className={styles.columnHelp}
        onCommit={(help) => change('Edit column help', (p) => updateColumn(p, column.id, { help }))}
      />
      <ul className={styles.words} aria-label={`${column.label} words`}>
        {column.words.map((w, i) => {
          const uses = wordUsage(project, column.id, w.id)
          const limitedTo = w.layerIds?.length ? project.layers.filter((l) => wordAllowedIn(w, l.id)).map((l) => l.name) : undefined
          return (
            <li key={w.id} className={styles.word}>
              <InlineText
                label={`Word ${w.text}`}
                title={w.description}
                value={w.text}
                code
                className={styles.wordText}
                validate={(v) => {
                  if (!v) return 'A word needs text'
                  if (/[{}.]|^\$/.test(v)) return "Can't contain {, } or ., or start with $"
                  const clash = findWord(project, column.id, v)
                  return clash && clash.id !== w.id ? 'Already a word here' : undefined
                }}
                onCommit={(text) => change(`Rename word "${w.text}"`, (p) => renameWord(p, column.id, w.id, text))}
              />
              {limitedTo && <span className={styles.limit}>{limitedTo.join(', ') || 'no layer'} only</span>}
              <span className={styles.uses} title={`${uses} token${uses === 1 ? '' : 's'} use this word`}>
                {uses}
              </span>
              <MenuButton
                label={`Actions for ${w.text}`}
                size="small"
                items={[
                  { id: 'up', label: 'Move earlier', disabled: i === 0, onAction: () => change('Move word', (p) => moveWord(p, column.id, w.id, -1)) },
                  { id: 'down', label: 'Move later', disabled: i === column.words.length - 1, onAction: () => change('Move word', (p) => moveWord(p, column.id, w.id, 1)) },
                  { id: 'describe', label: w.description ? 'Edit description…' : 'Add description…', onAction: () => setDescribing(w.id) },
                  // With one layer there is nothing to limit, but an existing limit can still be changed.
                  ...(usedBy.length > 1 || (limitedTo && usedBy.length) ? [{ id: 'limit', label: limitedTo ? 'Change layer limit…' : 'Limit to layers…', onAction: () => setLimiting(w.id) }] : []),
                  { id: 'delete', label: 'Remove…', danger: true, onAction: () => deleteWord(w.id, w.text) },
                ]}
              >
                <MoreIcon />
              </MenuButton>
            </li>
          )
        })}
        <li className={styles.addWord}>
          <AddField
            label={`Add a word to ${column.label}`}
            placeholder="Add word…"
            validate={(v) => (/[{}.]|^\$/.test(v) ? "Can't contain {, } or ., or start with $" : findWord(project, column.id, v) ? 'Already a word here' : undefined)}
            onAdd={(text) => change(`Add word "${text}"`, (p) => addWord(p, column.id, text).project)}
          />
        </li>
      </ul>
      <ModalDialog isOpen={!!describedWord} onClose={() => setDescribing(undefined)} title={`Describe “${describedWord?.text ?? ''}”`}>
        {describedWord && (
          <InlineText
            label="Description"
            showLabel
            autoFocus
            placeholder="Shown in suggestions while naming tokens"
            value={describedWord.description ?? ''}
            onCommit={(text) => change('Edit word description', (p) => setWordDescription(p, column.id, describedWord.id, text))}
          />
        )}
        <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
          <Button variant="primary" onPress={() => setDescribing(undefined)}>
            Done
          </Button>
        </div>
      </ModalDialog>
      <ModalDialog isOpen={!!limitedWord} onClose={() => setLimiting(undefined)} title={`Layers for “${limitedWord?.text ?? ''}”`}>
        {limitedWord && (
          <WordLayers
            project={project}
            column={column}
            word={limitedWord}
            layers={usedBy}
            onChange={(layerIds) => change(`Limit word "${limitedWord.text}"`, (p) => setWordLayers(p, column.id, limitedWord.id, layerIds))}
          />
        )}
        <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
          <Button variant="primary" onPress={() => setLimiting(undefined)}>
            Done
          </Button>
        </div>
      </ModalDialog>
    </article>
  )
}

/** Which of the layers using a column a word is meant for. */
function WordLayers(props: { project: Project; column: Column; word: Word; layers: Layer[]; onChange: (layerIds: string[]) => void }) {
  const { project, column, word, layers } = props
  const allowed = layers.filter((l) => wordAllowedIn(word, l.id))
  // A limit can name a layer that doesn't use the column right now. Keep it, in case the column goes back.
  const elsewhere = (word.layerIds ?? []).filter((id) => !layers.some((l) => l.id === id))
  const usesIn = (layerId: string) =>
    project.tokens.filter((t) => {
      const cell = t.cells[column.id]
      return t.layerId === layerId && cell && 'wordId' in cell && cell.wordId === word.id
    }).length
  return (
    <div className={styles.wordLayers}>
      <p className={styles.muted}>Unticked layers won't suggest this word, and tokens using it there are flagged. {word.layerIds?.length ? 'Layers added later are unticked.' : "It's open to every layer now, including ones added later."}</p>
      {layers.map((l) => {
        const on = allowed.includes(l)
        const uses = usesIn(l.id)
        // Hidden columns aren't checked, so nothing is flagged there.
        const flagged = !on && !l.columns.some((lc) => lc.columnId === column.id && lc.hidden)
        return (
          <div key={l.id} className={styles.wordLayer}>
            {/* At least one layer stays ticked: a word for no layer should be removed instead. */}
            <Checkbox
              isSelected={on}
              isDisabled={on && allowed.length === 1}
              onChange={(v) => props.onChange([...elsewhere, ...layers.filter((x) => (x === l ? v : allowed.includes(x))).map((x) => x.id)])}
            >
              {l.name}
            </Checkbox>
            {uses > 0 && (
              <span className={flagged ? styles.flag : styles.muted}>
                {uses} token{uses === 1 ? '' : 's'} {flagged ? 'flagged' : uses === 1 ? 'uses it' : 'use it'}
              </span>
            )}
          </div>
        )
      })}
      {!!word.layerIds?.length && (
        <div>
          <Button size="small" onPress={() => props.onChange([])}>
            Open to every layer
          </Button>
        </div>
      )}
    </div>
  )
}

function TypeRules() {
  const { project, change } = useProject()
  const typeOptions = TOKEN_TYPES.map((t) => ({ id: t, label: t }))
  const columnOptions = project.columns.map((c) => ({ id: c.id, label: c.label }))
  const editRule = (rule: TypeRule, when: TypeRule['when']) => change('Edit type rule', (p) => updateTypeRule(p, rule.id, { when }))

  return (
    <div className={styles.rules}>
      {project.typeRules.length === 0 && <p className={styles.muted}>No rules yet. Without rules, every row needs its type set by hand.</p>}
      {project.typeRules.map((rule) => (
        <div key={rule.id} className={styles.rule}>
          <span className={styles.ruleWord}>When</span>
          {rule.when.map((cond, i) => {
            const column = project.columns.find((c) => c.id === cond.columnId)
            return (
              <span key={i} className={styles.condition}>
                {i > 0 && <span className={styles.ruleWord}>and</span>}
                <Select<string>
                  label="Column"
                  value={cond.columnId}
                  options={columnOptions}
                  onChange={(columnId) => editRule(rule, rule.when.map((c, j) => (j === i ? { columnId, wordId: '' } : c)))}
                />
                <span className={styles.ruleWord}>is</span>
                <Select<string>
                  label="Word"
                  placeholder="word…"
                  value={cond.wordId || null}
                  options={(column?.words ?? []).map((w) => ({ id: w.id, label: w.text }))}
                  onChange={(wordId) => editRule(rule, rule.when.map((c, j) => (j === i ? { ...c, wordId } : c)))}
                />
                {rule.when.length > 1 && (
                  <Button size="small" variant="quiet" aria-label="Remove condition" onPress={() => editRule(rule, rule.when.filter((_, j) => j !== i))}>
                    <CloseIcon />
                  </Button>
                )}
              </span>
            )
          })}
          {project.columns.length > 0 && (
            <Button size="small" variant="quiet" onPress={() => editRule(rule, [...rule.when, { columnId: project.columns[0]!.id, wordId: '' }])}>
              + and
            </Button>
          )}
          <span className={styles.ruleWord}>gives</span>
          <Select<TokenType> label="Type" value={rule.type} options={typeOptions} onChange={(type) => change('Edit type rule', (p) => updateTypeRule(p, rule.id, { type }))} />
          {rule.when.some((c) => !c.wordId) && <span className={styles.flag}>Pick a word to finish this rule</span>}
          <Button size="small" variant="quiet" aria-label="Delete rule" className={styles.ruleDelete} onPress={() => change('Delete type rule', (p) => removeTypeRule(p, rule.id))}>
            Delete
          </Button>
        </div>
      ))}
      <div>
        <Button
          isDisabled={project.columns.length === 0}
          onPress={() => change('Add type rule', (p) => addTypeRule(p, { when: [{ columnId: p.columns[0]!.id, wordId: '' }], type: 'color' }))}
        >
          + Add rule
        </Button>
      </div>
    </div>
  )
}
