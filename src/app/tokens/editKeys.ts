// Keyboard layer over React Aria's Table in tab mode, for cells that swap
// between showing text and an editor (see swapCells.tsx).
//   Arrow keys on a cell           -> React Aria moves between cells
//   Enter / F2 on a cell           -> edit it
//   typing a character on a cell   -> edit it, replacing the text with what's typed
//   Escape in an editor (list shut) -> cancel and return to the cell
//   Tab / Shift+Tab in an editor   -> commit, move to the next / previous cell
// Cells that hold a plain control (type menu, buttons): Enter focuses it.
import type { KeyboardEvent } from 'react'

export const START_EDIT = 'tokentable:startedit'
export const CANCEL_EDIT = 'tokentable:canceledit'

const CELL = '[role=gridcell], [role=rowheader]'
const CONTROL = 'input, button, [role=combobox]'

const cellOf = (el: Element | null) => el?.closest(CELL) as HTMLElement | null
const isEditable = (cell: Element) => cell.querySelector('[data-editable]') !== null
const isInteractive = (cell: Element) => isEditable(cell) || cell.querySelector(CONTROL) !== null

function enter(cell: HTMLElement, char?: string) {
  if (isEditable(cell)) cell.dispatchEvent(new CustomEvent(START_EDIT, { detail: char }))
  else (cell.querySelector(CONTROL) as HTMLElement | null)?.focus()
}

export function onGridKeyDownCapture(e: KeyboardEvent<HTMLElement>) {
  const target = e.target as HTMLElement

  if (target.matches(CELL)) {
    if (e.key === 'Enter' || e.key === 'F2') {
      if (!isInteractive(target)) return
      e.preventDefault()
      e.stopPropagation()
      enter(target)
    } else if (e.key.length === 1 && e.key !== ' ' && !e.metaKey && !e.ctrlKey && !e.altKey && isEditable(target)) {
      // Open an empty editor and let this keystroke land in it as real typing,
      // so suggestion lists filter and open as they would for any typing.
      e.stopPropagation()
      enter(target, '')
    }
    return
  }

  const cell = cellOf(target)
  if (!cell) return

  if (e.key === 'Escape' && target.getAttribute('aria-expanded') !== 'true') {
    e.preventDefault()
    e.stopPropagation()
    if (target.hasAttribute('data-cancel-on-escape')) cell.dispatchEvent(new CustomEvent(CANCEL_EDIT))
    else cell.focus()
    return
  }

  if (e.key === 'Tab') {
    const row = cell.closest('[role=row]')
    if (!row) return
    const cells = [...row.querySelectorAll<HTMLElement>(CELL)].filter(isInteractive)
    const next = cells[cells.indexOf(cell) + (e.shiftKey ? -1 : 1)]
    if (!next) return // leave the table at the row's edges
    e.preventDefault()
    e.stopPropagation()
    // Tab accepts the highlighted suggestion, as in most autocompletes.
    const active = target.getAttribute('aria-activedescendant')
    const option = active ? document.getElementById(active) : null
    if (target.getAttribute('aria-expanded') === 'true' && option) target.dataset.pick = (option.querySelector('[data-suggestion-text]') ?? option).textContent ?? ''
    // Like a spreadsheet: land on the next cell, ready for typing (which
    // replaces) or Enter (which edits). The editor commits as it loses focus.
    next.focus()
  }
}
