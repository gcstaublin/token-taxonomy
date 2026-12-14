// Keyboard layer over React Aria's Table in tab mode, for cells that swap
// between showing text and an editor (see swapCells.tsx).
//   Arrow keys on a cell           -> React Aria moves between cells
//   Enter / F2 on a cell           -> edit it
//   typing a character on a cell   -> edit it, replacing the text with what's typed
//                                     (not Space, and not with Cmd, Ctrl or Alt held)
//   Escape in an editor            -> cancel and return to the cell, even with its list open
//   Tab / Shift+Tab in an editor   -> commit, move to the next / previous cell
//   Tab / Shift+Tab anywhere else  -> leave the table (it is one tab stop,
//                                     as in the WAI-ARIA grid pattern)
// Cells that hold a plain control (type menu, buttons): Enter focuses it.
// Row selection, handled first by onSelectionKeys in TokensScreen.tsx:
//   Space on a cell                -> select or deselect the row
//   Shift+Space on a cell          -> the same for the range from the last row toggled
//                                     (just this row if that one isn't on show)
//   Escape on a cell               -> clear the selection, if any rows are selected
//   Cmd/Ctrl+A on a cell           -> select every row on show
import type { KeyboardEvent } from 'react'

export const START_EDIT = 'tokentable:startedit'
export const CANCEL_EDIT = 'tokentable:canceledit'

const CELL = '[role=gridcell], [role=rowheader]'
const CONTROL = 'input, button, [role=combobox]'

const cellOf = (el: Element | null) => el?.closest(CELL) as HTMLElement | null
const isEditable = (cell: Element) => cell.querySelector('[data-editable]') !== null
const isInteractive = (cell: Element) => isEditable(cell) || cell.querySelector(CONTROL) !== null

const TABBABLE = 'a[href], button, input, select, textarea, [tabindex]'

// Safari before 17.4 has no checkVisibility; an element that isn't rendered has no offsetParent.
const isVisible = (el: HTMLElement) => (typeof el.checkVisibility === 'function' ? el.checkVisibility() : el.offsetParent !== null)

/**
 * Move focus to the first tab stop after the table (or the last one before it).
 * React Aria's own exit focuses the table's last control on the way out, which
 * selects the last row; this goes straight to the destination instead.
 */
function leaveGrid(from: HTMLElement, back: boolean): boolean {
  const grid = from.closest('[role=grid]')
  if (!grid) return false
  const stops = [...document.querySelectorAll<HTMLElement>(TABBABLE)].filter(
    (el) => el.tabIndex >= 0 && !el.matches(':disabled') && !grid.contains(el) && isVisible(el),
  )
  const isAfter = (el: HTMLElement) => (grid.compareDocumentPosition(el) & Node.DOCUMENT_POSITION_FOLLOWING) !== 0
  const target = back ? stops.filter((el) => !isAfter(el)).at(-1) : stops.find(isAfter)
  if (!target) return false
  target.focus()
  return true
}

function enter(cell: HTMLElement, char?: string) {
  if (isEditable(cell)) cell.dispatchEvent(new CustomEvent(START_EDIT, { detail: char }))
  else (cell.querySelector(CONTROL) as HTMLElement | null)?.focus()
}

export function onGridKeyDownCapture(e: KeyboardEvent<HTMLElement>) {
  const target = e.target as HTMLElement

  if (target.matches(CELL)) {
    if (e.key === 'Tab') {
      if (leaveGrid(target, e.shiftKey)) {
        e.preventDefault()
        e.stopPropagation()
      }
    } else if (e.key === 'Enter' || e.key === 'F2') {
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

  if (e.key === 'Escape') {
    // A cell editor cancels at once, suggestion list open or not, as in a
    // spreadsheet: closing only the list left the typed text to be saved on blur.
    if (target.hasAttribute('data-cancel-on-escape')) {
      e.preventDefault()
      e.stopPropagation()
      cell.dispatchEvent(new CustomEvent(CANCEL_EDIT))
    } else if (target.getAttribute('aria-expanded') !== 'true') {
      // A plain control (the type menu) closes its own menu first, then returns to the cell.
      e.preventDefault()
      e.stopPropagation()
      cell.focus()
    }
    return
  }

  if (e.key === 'Tab') {
    // A plain control in a cell (type menu, buttons) isn't an edit to commit.
    if (!target.hasAttribute('data-cancel-on-escape')) {
      if (leaveGrid(target, e.shiftKey)) {
        e.preventDefault()
        e.stopPropagation()
      }
      return
    }
    const row = cell.closest('[role=row]')
    if (!row) return
    const cells = [...row.querySelectorAll<HTMLElement>(CELL)].filter(isInteractive)
    const next = cells[cells.indexOf(cell) + (e.shiftKey ? -1 : 1)]
    if (!next) {
      // At the row's edges, leave the table; the editor commits as it loses focus.
      if (leaveGrid(target, e.shiftKey)) {
        e.preventDefault()
        e.stopPropagation()
      }
      return
    }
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
