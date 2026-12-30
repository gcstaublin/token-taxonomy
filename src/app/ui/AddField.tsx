import { useState } from 'react'
import { Input, TextField } from 'react-aria-components'
import shared from './shared.module.css'
import styles from './AddField.module.css'

/** A field for adding a new item: type, press Enter, and it clears for the next one. */
export function AddField(props: { label: string; placeholder: string; onAdd: (value: string) => void; validate?: (v: string) => string | undefined }) {
  const [text, setText] = useState('')
  const error = text.trim() ? props.validate?.(text.trim()) : undefined
  return (
    <TextField aria-label={props.label} value={text} onChange={setText} isInvalid={!!error} className={shared.inline}>
      <Input
        className={`${shared.input} ${styles.add}`}
        placeholder={props.placeholder}
        onKeyDown={(e) => {
          if (e.key === 'Enter' && text.trim() && !error) {
            props.onAdd(text.trim())
            setText('')
          }
        }}
      />
      {error && <span className={shared.error}>{error}</span>}
    </TextField>
  )
}
