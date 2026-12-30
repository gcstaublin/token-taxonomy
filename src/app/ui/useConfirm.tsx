import { useState, type ReactNode } from 'react'
import { Button } from './Button'
import { ModalDialog } from './ModalDialog'
import shared from './shared.module.css'
import styles from './useConfirm.module.css'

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
      <div className={shared.dialogActions}>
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
