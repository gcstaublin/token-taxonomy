import type { ReactNode } from 'react'
import {
  Button as AriaButton,
  Label,
  ListBox,
  ListBoxItem,
  Popover,
  Select as AriaSelect,
  SelectValue,
  type Key,
} from 'react-aria-components'
import { ChevronDownIcon } from './icons'
import shared from './shared.module.css'
import styles from './Select.module.css'

export function Select<T extends string>(props: {
  label: string
  showLabel?: boolean
  value: T | null
  options: { id: T; label: ReactNode; textValue?: string }[]
  onChange: (value: T) => void
  placeholder?: string
  className?: string
  quiet?: boolean
}) {
  return (
    <AriaSelect
      aria-label={props.showLabel ? undefined : props.label}
      selectedKey={props.value}
      onSelectionChange={(k: Key | null) => k !== null && props.onChange(k as T)}
      placeholder={props.placeholder}
      className={[styles.select, props.className].filter(Boolean).join(' ')}
    >
      {props.showLabel && <Label className={shared.label}>{props.label}</Label>}
      <AriaButton className={[shared.input, styles.selectButton, props.quiet && styles.quietSelect].filter(Boolean).join(' ')}>
        <SelectValue className={styles.selectValue} />
        <span aria-hidden className={styles.chevron}><ChevronDownIcon size={14} /></span>
      </AriaButton>
      <Popover className={shared.popover}>
        <ListBox className={shared.listbox}>
          {props.options.map((o) => (
            <ListBoxItem key={o.id} id={o.id} textValue={o.textValue ?? (typeof o.label === 'string' ? o.label : o.id)} className={shared.option}>
              {o.label}
            </ListBoxItem>
          ))}
        </ListBox>
      </Popover>
    </AriaSelect>
  )
}
