// Cells for the token table, using the pattern the prototype settled on:
// a cell shows plain text and is itself the focus target; Enter, F2, a typed
// character or a click swaps in an editor; Enter or Escape swaps it back and
// returns focus to the cell. See docs/2026-12-11-table-prototype-findings.md.

import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import { flushSync } from 'react-dom'
import { ComboBox, Input, ListBox, ListBoxItem, Popover, Text, TextField, type Key } from 'react-aria-components'
import { CANCEL_EDIT, START_EDIT } from './editKeys'
import shared from '../ui/shared.module.css'
import styles from './TokensScreen.module.css'

type Done = (refocusCell: boolean) => void
type Cancelled = () => boolean

export function EditableCell(props: {
  display: ReactNode
  editor: (done: Done, initialChar: string | undefined, cancelled: Cancelled) => ReactNode
  trailing?: ReactNode
  label: string
}) {
  const [editing, setEditing] = useState<false | { char?: string }>(false)
  const ref = useRef<HTMLSpanElement>(null)
  const cancelled = useRef(false)

  // Look the cell up when needed: React Aria may re-render it while editing.
  const cellEl = () => ref.current?.closest('td') ?? null
  const done: Done = (refocus) => {
    const cell = cellEl()
    setEditing(false)
    if (refocus) requestAnimationFrame(() => (cell?.isConnected ? cell : cellEl())?.focus())
  }

  useEffect(() => {
    const cell = cellEl()
    if (!cell) return
    const start = (e: Event) => {
      cancelled.current = false
      // Render and focus the editor before the next key arrives, so fast
      // typing lands in the input instead of on the cell.
      flushSync(() => setEditing({ char: (e as CustomEvent<string | undefined>).detail }))
    }
    const cancel = () => {
      cancelled.current = true
      setEditing(false)
      requestAnimationFrame(() => cellEl()?.focus())
    }
    cell.addEventListener(START_EDIT, start)
    cell.addEventListener(CANCEL_EDIT, cancel)
    return () => {
      cell.removeEventListener(START_EDIT, start)
      cell.removeEventListener(CANCEL_EDIT, cancel)
    }
  }, [])

  return (
    <span
      ref={ref}
      className={styles.cellInner}
      data-editable
      data-editing={editing ? '' : undefined}
      onClick={(e) => {
        if (editing || (e.target as HTMLElement).closest('button')) return
        cancelled.current = false
        setEditing({})
      }}
    >
      {/* The cell's own content stays in place, hidden, while the editor lies over
          it, so the column keeps its width and the table doesn't shift. */}
      <span className={styles.display}>{props.display}</span>
      {props.trailing}
      {editing && <span className={styles.editorOverlay}>{props.editor(done, editing.char, () => cancelled.current)}</span>}
    </span>
  )
}

export type Suggestion = { id: string; text: string; hint?: string }

/**
 * A text editor with optional suggestions. Enter or Tab on a highlighted
 * suggestion takes it; otherwise the typed text is committed.
 */
export function TextEditor(props: {
  label: string
  initial: string
  committed: string
  suggestions?: (text: string) => Suggestion[]
  /** What the field is for, shown above the suggestions: a column's help. */
  help?: string
  onCommit: (text: string) => void
  done: Done
  cancelled: Cancelled
  code?: boolean
}) {
  const [text, setText] = useState(props.initial)
  const latest = useRef(text)
  latest.current = text
  const closed = useRef(false)
  // Select the existing text when editing opens, so typing replaces it.
  // A layout effect runs before the keystroke that opened a typed edit lands,
  // so that first character is never selected and overwritten.
  const input = useRef<HTMLInputElement>(null)
  useLayoutEffect(() => {
    if (props.initial) input.current?.select()
  }, [])

  const finish = (refocus: boolean) => {
    if (closed.current || props.cancelled()) return
    closed.current = true
    if (latest.current.trim() !== props.committed) props.onCommit(latest.current.trim())
    props.done(refocus)
  }
  const inputClass = [styles.editor, props.code && styles.code].filter(Boolean).join(' ')

  if (!props.suggestions) {
    return (
      <TextField aria-label={props.label} value={text} onChange={setText} onBlur={() => finish(false)} autoFocus className={styles.editorWrap}>
        <Input
          ref={input}
          className={inputClass}
          data-cancel-on-escape
          onKeyDown={(e) => {
            if (e.key === 'Enter') finish(true)
          }}
        />
      </TextField>
    )
  }

  // Suggestions are passed in, so React Aria leaves filtering to us.
  // Matches at the start come first.
  const q = text.trim().toLowerCase()
  const all = props.suggestions(text)
  const items = q
    ? [...all.filter((s) => s.text.toLowerCase().startsWith(q)), ...all.filter((s) => !s.text.toLowerCase().startsWith(q) && s.text.toLowerCase().includes(q))]
    : all
  return (
    <ComboBox
      aria-label={props.label}
      allowsCustomValue
      menuTrigger="input"
      autoFocus
      items={items}
      inputValue={text}
      onInputChange={setText}
      onSelectionChange={(key: Key | null) => {
        const s = items.find((i) => i.id === key)
        if (!s || closed.current) return
        latest.current = s.text
        setText(s.text)
      }}
      onBlur={(e) => {
        const pick = (e.target as HTMLElement).dataset.pick
        if (pick) latest.current = pick
        finish(false)
      }}
      onKeyDown={(e) => {
        // Enter fires before React Aria picks the highlighted option.
        if (e.key === 'Enter') setTimeout(() => finish(true))
      }}
      className={styles.editorWrap}
    >
      <Input ref={input} className={inputClass} data-cancel-on-escape />
      {/* Read out with the field; the copy in the list below is for the eye only. */}
      {props.help && <Text slot="description" className={shared.srOnly}>{props.help}</Text>}
      <Popover className={props.help ? `${styles.popover} ${styles.popoverWithHelp}` : styles.popover} placement="bottom start">
        {props.help && (
          <p className={styles.suggestHelp} aria-hidden>
            <span className={styles.suggestHelpTitle}>{props.label}</span> {props.help}
          </p>
        )}
        <ListBox<Suggestion> className={styles.listbox}>
          {(s) => (
            <ListBoxItem id={s.id} textValue={s.text} className={styles.option}>
              <span data-suggestion-text>{s.text}</span>
              {s.hint && <span className={styles.hint}>{s.hint}</span>}
            </ListBoxItem>
          )}
        </ListBox>
      </Popover>
    </ComboBox>
  )
}
