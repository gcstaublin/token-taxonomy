import { useState, type KeyboardEvent } from 'react'
import { Input, Label, Text, TextArea, TextField } from 'react-aria-components'
import shared from './shared.module.css'
import styles from './InlineText.module.css'

/**
 * A text field that commits on Enter or blur and reverts on Escape, for
 * renaming things in place. Each commit is one undo step.
 */
export function InlineText(props: {
  value: string
  onCommit: (value: string) => void
  label: string
  showLabel?: boolean
  placeholder?: string
  /** Return a message to refuse the value, such as a duplicate word. */
  validate?: (value: string) => string | undefined
  className?: string
  code?: boolean
  autoFocus?: boolean
  title?: string
  /** A note shown under the field while it's being edited, such as what else the change affects. */
  hint?: string
  /**
   * Wrap long text and grow to show all of it. The value is still one
   * paragraph: Enter commits, and line breaks in pasted text become spaces then.
   */
  multiline?: boolean
}) {
  const [draft, setDraft] = useState<string | null>(null)
  const text = draft ?? props.value
  // Line breaks go on commit, not while typing: changing the text under the cursor would move it.
  const next = draft === null ? props.value : props.multiline ? draft.trim().replace(/\s*[\r\n]+\s*/g, ' ') : draft.trim()
  const error = next !== props.value ? props.validate?.(next) : undefined
  const finish = () => {
    if (!error && next !== props.value) props.onCommit(next)
    setDraft(null)
  }
  const field = {
    className: [shared.input, props.code && styles.code].filter(Boolean).join(' '),
    placeholder: props.placeholder,
    title: error ?? props.title,
    onKeyDown: (e: KeyboardEvent) => {
      // Keys an input method handles, such as Enter to pick a suggestion, aren't
      // for the field. Safari ends the composition first, but marks them 229.
      if (e.nativeEvent.isComposing || e.keyCode === 229) return
      if (e.key === 'Enter') {
        if (props.multiline) e.preventDefault()
        finish()
      }
      if (e.key === 'Escape') setDraft(null)
    },
  }
  return (
    <TextField
      aria-label={props.showLabel ? undefined : props.label}
      value={text}
      onChange={setDraft}
      onBlur={finish}
      isInvalid={!!error}
      autoFocus={props.autoFocus}
      className={[shared.inline, styles.field, props.className].filter(Boolean).join(' ')}
    >
      {props.showLabel && <Label className={shared.label}>{props.label}</Label>}
      {props.multiline ? (
        // The wrapper holds a hidden copy of the text, which sets the height.
        <span className={[styles.grow, props.code && styles.code].filter(Boolean).join(' ')} data-text={text || props.placeholder}>
          <TextArea rows={1} {...field} />
        </span>
      ) : (
        <Input {...field} />
      )}
      {props.hint && (
        <Text slot="description" className={styles.hint}>
          {props.hint}
        </Text>
      )}
      {error && <span className={shared.error}>{error}</span>}
    </TextField>
  )
}
