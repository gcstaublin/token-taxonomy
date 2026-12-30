import type { ReactNode } from 'react'
import { Checkbox as AriaCheckbox } from 'react-aria-components'
import { CheckIcon } from './icons'
import styles from './Checkbox.module.css'

export function Checkbox(props: {
  isSelected: boolean
  onChange: (v: boolean) => void
  children: ReactNode
  className?: string
  isDisabled?: boolean
  isIndeterminate?: boolean
  'aria-label'?: string
}) {
  return (
    <AriaCheckbox
      // Opt out of a surrounding table's selection checkbox slot: rows are selected by our own state.
      slot={null}
      isSelected={props.isSelected}
      isIndeterminate={props.isIndeterminate}
      onChange={props.onChange}
      isDisabled={props.isDisabled}
      aria-label={props['aria-label']}
      className={[styles.checkbox, props.className].filter(Boolean).join(' ')}
    >
      <span className={styles.box} aria-hidden>
        {props.isIndeterminate ? <span className={styles.dash} /> : props.isSelected ? <CheckIcon /> : null}
      </span>
      {props.children}
    </AriaCheckbox>
  )
}
