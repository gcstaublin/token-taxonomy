// Small styled wrappers over React Aria Components. Behavior comes from
// React Aria; the look comes from ui.module.css and the token variables.

import { useState, type KeyboardEvent, type ReactNode } from 'react'
import {
  Button as AriaButton,
  Checkbox as AriaCheckbox,
  Dialog,
  Heading,
  Input,
  Label,
  ListBox,
  ListBoxItem,
  Menu,
  MenuItem,
  MenuTrigger,
  Modal,
  ModalOverlay,
  Popover,
  Select as AriaSelect,
  SelectValue,
  Text,
  TextArea,
  TextField,
  type ButtonProps,
  type Key,
} from 'react-aria-components'
import { CheckIcon, ChevronDownIcon } from './icons'
import styles from './ui.module.css'

type Variant = 'default' | 'primary' | 'quiet' | 'danger'

export function Button({
  variant = 'default',
  size,
  className,
  ...props
}: Omit<ButtonProps, 'className'> & { variant?: Variant; size?: 'small'; className?: string }) {
  return (
    <AriaButton
      {...props}
      className={[styles.button, styles[variant], size === 'small' && styles.small, className].filter(Boolean).join(' ')}
    />
  )
}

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
    className: [styles.input, props.code && styles.code].filter(Boolean).join(' '),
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
      className={[styles.inline, props.className].filter(Boolean).join(' ')}
    >
      {props.showLabel && <Label className={styles.label}>{props.label}</Label>}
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
      {error && <span className={styles.error}>{error}</span>}
    </TextField>
  )
}

/** A field for adding a new item: type, press Enter, and it clears for the next one. */
export function AddField(props: { label: string; placeholder: string; onAdd: (value: string) => void; validate?: (v: string) => string | undefined }) {
  const [text, setText] = useState('')
  const error = text.trim() ? props.validate?.(text.trim()) : undefined
  return (
    <TextField aria-label={props.label} value={text} onChange={setText} isInvalid={!!error} className={styles.inline}>
      <Input
        className={`${styles.input} ${styles.add}`}
        placeholder={props.placeholder}
        onKeyDown={(e) => {
          if (e.key === 'Enter' && text.trim() && !error) {
            props.onAdd(text.trim())
            setText('')
          }
        }}
      />
      {error && <span className={styles.error}>{error}</span>}
    </TextField>
  )
}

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
      {props.showLabel && <Label className={styles.label}>{props.label}</Label>}
      <AriaButton className={[styles.input, styles.selectButton, props.quiet && styles.quietSelect].filter(Boolean).join(' ')}>
        <SelectValue className={styles.selectValue} />
        <span aria-hidden className={styles.chevron}><ChevronDownIcon size={14} /></span>
      </AriaButton>
      <Popover className={styles.popover}>
        <ListBox className={styles.listbox}>
          {props.options.map((o) => (
            <ListBoxItem key={o.id} id={o.id} textValue={o.textValue ?? (typeof o.label === 'string' ? o.label : o.id)} className={styles.option}>
              {o.label}
            </ListBoxItem>
          ))}
        </ListBox>
      </Popover>
    </AriaSelect>
  )
}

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

export type MenuAction = { id: string; label: string; onAction: () => void; danger?: boolean; disabled?: boolean }

export function MenuButton(props: { label: string; children: ReactNode; items: MenuAction[]; variant?: Variant; size?: 'small' }) {
  return (
    <MenuTrigger>
      <Button aria-label={props.label} variant={props.variant ?? 'quiet'} size={props.size}>
        {props.children}
      </Button>
      <Popover className={styles.popover} placement="bottom end">
        <Menu
          className={styles.listbox}
          disabledKeys={props.items.filter((i) => i.disabled).map((i) => i.id)}
          onAction={(k) => props.items.find((i) => i.id === k)?.onAction()}
        >
          {props.items.map((i) => (
            <MenuItem key={i.id} id={i.id} className={[styles.option, i.danger && styles.dangerText].filter(Boolean).join(' ')}>
              {i.label}
            </MenuItem>
          ))}
        </Menu>
      </Popover>
    </MenuTrigger>
  )
}

export function ModalDialog(props: { isOpen: boolean; onClose: () => void; title: string; children: ReactNode; wide?: boolean }) {
  return (
    <ModalOverlay isOpen={props.isOpen} onOpenChange={(open) => !open && props.onClose()} isDismissable className={styles.overlay} data-modal>
      <Modal className={[styles.modal, props.wide && styles.wide].filter(Boolean).join(' ')}>
        <Dialog className={styles.dialog}>
          <Heading slot="title" className={styles.dialogTitle}>
            {props.title}
          </Heading>
          {props.children}
        </Dialog>
      </Modal>
    </ModalOverlay>
  )
}

type ConfirmOptions = { title: string; message: ReactNode; confirmLabel: string; danger?: boolean; wide?: boolean }

/** `const [confirm, confirmDialog] = useConfirm()`; render confirmDialog, then `if (await confirm({...}))`. */
export function useConfirm(): [(o: ConfirmOptions) => Promise<boolean>, ReactNode] {
  const [pending, setPending] = useState<(ConfirmOptions & { resolve: (v: boolean) => void }) | null>(null)
  const close = (v: boolean) => {
    pending?.resolve(v)
    setPending(null)
  }
  const dialog = (
    <ModalDialog isOpen={!!pending} onClose={() => close(false)} title={pending?.title ?? ''} wide={pending?.wide}>
      <div className={styles.dialogBody}>{pending?.message}</div>
      <div className={styles.dialogActions}>
        <Button onPress={() => close(false)}>Cancel</Button>
        <Button variant={pending?.danger ? 'danger' : 'primary'} onPress={() => close(true)} autoFocus>
          {pending?.confirmLabel}
        </Button>
      </div>
    </ModalDialog>
  )
  // Open after the current event finishes: when Enter commits a field and that
  // opens this dialog, the same key press must not reach the focused button.
  return [(o) => new Promise((resolve) => setTimeout(() => setPending({ ...o, resolve }))), dialog]
}

export { styles as uiStyles }
