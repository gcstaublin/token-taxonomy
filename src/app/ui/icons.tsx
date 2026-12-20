// The tool's icons: one 16px grid, 1.5px square-capped strokes, currentColor.

import type { ReactNode, SVGProps } from 'react'

/** Sizes are given in px at the default font size, and drawn in rem so icons scale with the text. */
const rem = (px: number) => `${px / 16}rem`

function Icon({ children, size = 16, ...props }: SVGProps<SVGSVGElement> & { size?: number; children: ReactNode }) {
  return (
    <svg
      width={rem(size)}
      height={rem(size)}
      viewBox="0 0 16 16"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.5}
      strokeLinecap="square"
      aria-hidden
      focusable={false}
      {...props}
    >
      {children}
    </svg>
  )
}

export const UndoIcon = () => <Icon><path d="M5 3 2 6l3 3M2 6h8a4 4 0 0 1 0 8H7" /></Icon>
export const RedoIcon = () => <Icon><path d="m11 3 3 3-3 3M14 6H6a4 4 0 0 0 0 8h3" /></Icon>
export const ChevronDownIcon = ({ size = 16 }: { size?: number }) => <Icon size={size}><path d="m4 6 4 4 4-4" /></Icon>
export const ChevronUpIcon = () => <Icon><path d="m4 10 4-4 4 4" /></Icon>
export const ChevronRightIcon = () => <Icon><path d="m6 4 4 4-4 4" /></Icon>
export const CheckIcon = () => <Icon size={11} strokeWidth={2}><path d="m3 8.5 3.2 3L13 4.5" /></Icon>
export const ArrowUpIcon = () => <Icon><path d="M8 13V3M4 7l4-4 4 4" /></Icon>
export const ArrowDownIcon = () => <Icon><path d="M8 3v10M4 9l4 4 4-4" /></Icon>
export const PlusIcon = () => <Icon><path d="M8 3v10M3 8h10" /></Icon>
export const PasteIcon = () => <Icon><path d="M5.5 3H3v11h10V3h-2.5M6 2h4v2.5H6zM6 8h4M6 11h4" /></Icon>
export const CloseIcon = () => <Icon><path d="m4 4 8 8M12 4l-8 8" /></Icon>
export const DownloadIcon = () => <Icon><path d="M8 2v8M4.5 6.5 8 10l3.5-3.5M3 13.5h10" /></Icon>
export const CopyIcon = () => <Icon><rect x="5.5" y="5.5" width="7.5" height="7.5" /><path d="M3 10.5V3h7.5" /></Icon>
export const MoreIcon = () => (
  <Icon stroke="none" fill="currentColor">
    <rect x="2.5" y="7" width="2" height="2" />
    <rect x="7" y="7" width="2" height="2" />
    <rect x="11.5" y="7" width="2" height="2" />
  </Icon>
)
export const GripIcon = () => (
  <Icon stroke="none" fill="currentColor">
    {[3.5, 7, 10.5].flatMap((y) => [5, 9.5].map((x) => <rect key={`${x}-${y}`} x={x} y={y} width="1.6" height="1.6" />))}
  </Icon>
)

/** The mark: a token reference's braces around a value. */
export function Logo({ size = 24 }: { size?: number }) {
  return (
    <svg width={rem(size)} height={rem(size)} viewBox="0 0 26 26" fill="none" aria-hidden focusable={false} style={{ flex: 'none', display: 'block' }}>
      <path d="M8 3H6v8l-3 2 3 2v8h2M18 3h2v8l3 2-3 2v8h-2" stroke="var(--color-text-muted)" strokeWidth="2" strokeLinecap="square" />
      <rect x="9.5" y="9.5" width="7" height="7" fill="var(--color-text-accent)" />
    </svg>
  )
}
