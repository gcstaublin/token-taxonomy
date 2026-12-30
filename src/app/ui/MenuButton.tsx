import type { ReactNode } from 'react'
import { Menu, MenuItem, MenuTrigger, Popover } from 'react-aria-components'
import { Button, type Variant } from './Button'
import shared from './shared.module.css'
import styles from './MenuButton.module.css'

export type MenuAction = { id: string; label: string; onAction: () => void; danger?: boolean; disabled?: boolean }

export function MenuButton(props: { label: string; children: ReactNode; items: MenuAction[]; variant?: Variant; size?: 'small' }) {
  return (
    <MenuTrigger>
      <Button aria-label={props.label} variant={props.variant ?? 'quiet'} size={props.size}>
        {props.children}
      </Button>
      <Popover className={shared.popover} placement="bottom end">
        <Menu
          className={shared.listbox}
          disabledKeys={props.items.filter((i) => i.disabled).map((i) => i.id)}
          onAction={(k) => props.items.find((i) => i.id === k)?.onAction()}
        >
          {props.items.map((i) => (
            <MenuItem key={i.id} id={i.id} className={[shared.option, i.danger && styles.dangerText].filter(Boolean).join(' ')}>
              {i.label}
            </MenuItem>
          ))}
        </Menu>
      </Popover>
    </MenuTrigger>
  )
}
