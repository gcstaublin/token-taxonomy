import type { ReactNode } from 'react'
import { Dialog, Heading, Modal, ModalOverlay } from 'react-aria-components'
import styles from './ModalDialog.module.css'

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
