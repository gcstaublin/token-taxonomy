// The data-grid pattern: a cell shows plain text and is itself the focus
// target. Enter, F2, a typed character or a click swaps in an editor; Enter
// or Escape swaps it back and returns focus to the cell. Only one editor
// exists at a time, so React Aria's table owns all other focus.

import { useEffect, useRef, useState, type ReactNode } from 'react'
import { flushSync } from 'react-dom'
import { Button, ComboBox, Input, ListBox, ListBoxItem, Popover, TextField, type Key } from 'react-aria-components'
import type { Cell as TokenCell, Column as TaxColumn, TokenType } from '../core'
import { START_EDIT, CANCEL_EDIT } from './editKeys'
import styles from './TablePrototype.module.css'

type Done = (refocusCell: boolean) => void
/** True once Escape cancelled the edit, so a late blur doesn't commit. */
type Cancelled = () => boolean

function EditableCell(props: {
  display: ReactNode
  editor: (done: Done, initialChar: string | undefined, cancelled: Cancelled) => ReactNode
  trailing?: ReactNode
}) {
  const [editing, setEditing] = useState<false | { char?: string }>(false)
  const ref = useRef<HTMLSpanElement>(null)
  const td = useRef<HTMLElement | null>(null)
  const cancelled = useRef(false)

  useEffect(() => {
    td.current = ref.current?.closest('td') ?? null
    const cell = td.current
    if (!cell) return
    const start = (e: Event) => {
      cancelled.current = false
      // Render and focus the editor before the next key arrives, so fast
      // typing lands in the input instead of on the cell.
      flushSync(() => setEditing({ char: (e as CustomEvent<string | undefined>).detail }))
    }
    const cancel = () => {
      cancelled.current = true
      done(true)
    }
    cell.addEventListener(START_EDIT, start)
    cell.addEventListener(CANCEL_EDIT, cancel)
    return () => {
      cell.removeEventListener(START_EDIT, start)
      cell.removeEventListener(CANCEL_EDIT, cancel)
    }
  }, [])

  const done: Done = (refocus) => {
    setEditing(false)
    if (refocus) requestAnimationFrame(() => td.current?.focus())
  }

  return (
    <span ref={ref} className={styles.wordCell} data-editable onClick={() => {
        if (editing) return
        cancelled.current = false
        setEditing({})
      }}>
      {editing ? props.editor(done, editing.char, () => cancelled.current) : <span className={styles.display}>{props.display}</span>}
      {!editing && props.trailing}
    </span>
  )
}

export function SwapWordCell(props: {
  column: TaxColumn
  cell: TokenCell | undefined
  onCommit: (cell: TokenCell | undefined) => void
  onAddWord: (text: string) => void
}) {
  const { column, cell } = props
  const text =
    cell === undefined ? '' : 'unknown' in cell ? cell.unknown : (column.words.find((w) => w.id === cell.wordId)?.text ?? '')
  const unknown = cell !== undefined && 'unknown' in cell
  return (
    <EditableCell
      display={<span className={unknown ? styles.unknown : undefined}>{text}</span>}
      trailing={
        unknown && (
          <Button className={styles.addWord} onPress={() => props.onAddWord(cell.unknown)} aria-label={`Add "${cell.unknown}" to ${column.label}`}>
            +
          </Button>
        )
      }
      editor={(done, char, cancelled) => (
        <WordEditor {...props} initial={char ?? text} committedText={text} done={done} cancelled={cancelled} />
      )}
    />
  )
}

function WordEditor(props: {
  column: TaxColumn
  initial: string
  committedText: string
  onCommit: (cell: TokenCell | undefined) => void
  done: Done
  cancelled: Cancelled
}) {
  const { column } = props
  const [text, setText] = useState(props.initial)
  const latest = useRef(text)
  latest.current = text
  const picked = useRef(false)
  const closed = useRef(false)

  const commitText = (value: string) => {
    const t = value.trim()
    if (t === props.committedText) return
    if (!t) return props.onCommit(undefined)
    const word = column.words.find((w) => w.text === t)
    props.onCommit(word ? { wordId: word.id } : { unknown: t })
  }
  const finish = (refocus: boolean, commit: boolean) => {
    if (closed.current || props.cancelled()) return
    closed.current = true
    if (commit) commitText(latest.current)
    props.done(refocus)
  }

  return (
    <ComboBox
      aria-label={column.label}
      allowsCustomValue
      menuTrigger="input"
      autoFocus
      inputValue={text}
      onInputChange={setText}
      onSelectionChange={(key: Key | null) => {
        const word = column.words.find((w) => w.id === key)
        if (!word || closed.current) return
        picked.current = true
        latest.current = word.text
        setText(word.text)
      }}
      onBlur={(e) => {
        const pick = (e.target as HTMLElement).dataset.pick
        if (pick) latest.current = pick
        finish(false, true)
      }}
      onKeyDown={(e) => {
        if (e.key !== 'Enter') return
        picked.current = false
        // Enter fires before React Aria picks the highlighted option.
        setTimeout(() => finish(true, true))
      }}
      className={styles.combo}
    >
      <Input className={styles.input} data-cancel-on-escape />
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
  )
}

export function SwapValueCell(props: { initial: string; type?: TokenType; onCommit: (text: string) => void }) {
  const swatch = props.type === 'color' && /^#[0-9a-f]{6}$/i.test(props.initial) ? props.initial : undefined
  return (
    <EditableCell
      display={
        <span className={styles.valueCell}>
          {props.type === 'color' && <span className={styles.swatch} style={{ background: swatch ?? '#ff00ff' }} aria-hidden />}
          {props.initial || <span className={styles.placeholderText}>{props.type ? `placeholder.${props.type}` : 'needs a type'}</span>}
        </span>
      }
      editor={(done, char, cancelled) => (
        <ValueEditor initial={char ?? props.initial} committed={props.initial} onCommit={props.onCommit} done={done} cancelled={cancelled} />
      )}
    />
  )
}

function ValueEditor(props: { initial: string; committed: string; onCommit: (text: string) => void; done: Done; cancelled: Cancelled }) {
  const [text, setText] = useState(props.initial)
  const closed = useRef(false)
  const finish = (refocus: boolean) => {
    if (closed.current || props.cancelled()) return
    closed.current = true
    if (text !== props.committed) props.onCommit(text)
    props.done(refocus)
  }
  return (
    <TextField aria-label="Value" value={text} onChange={setText} onBlur={() => finish(false)} autoFocus>
      <Input
        className={styles.input}
        data-cancel-on-escape
        onKeyDown={(e) => {
          if (e.key === 'Enter') finish(true)
        }}
      />
    </TextField>
  )
}
