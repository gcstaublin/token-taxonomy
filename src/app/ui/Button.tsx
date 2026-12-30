import { Button as AriaButton, type ButtonProps } from 'react-aria-components'
import styles from './Button.module.css'

export type Variant = 'default' | 'primary' | 'quiet' | 'danger'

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
