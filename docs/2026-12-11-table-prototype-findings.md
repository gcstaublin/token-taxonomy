# Table prototype: findings

Phase 1, step 2 began with a quick prototype to test whether React Aria can carry the
editable token table. The prototype is in `src/prototype/`; run `npm run dev`.

## Verdict

**Use React Aria Components' `Table`, in tab keyboard mode, with "swap" cells and a small
keyboard layer.** It gives us grid semantics, cell-to-cell arrow navigation, drag and keyboard
reorder, and accessible menus and autocomplete for free. What it doesn't give us is a
spreadsheet-style edit mode, and we add that ourselves in about 80 lines
(`editKeys.ts` and `EditableCell` in `swapCells.tsx`).

## What was tried

| Setup | Result |
|---|---|
| Inputs always in cells, **arrow** mode | Broken. Left arrow leaves the cell instead of moving the caret. Down arrow in an open suggestion list jumps to another row, so you can't pick a word by keyboard. |
| Inputs always in cells, **tab** mode | Arrows move between cells and stay inside inputs once you're in one. But Enter on a cell does nothing, Escape doesn't return to the cell, and Tab from an input leaves the whole table. |
| Inputs always in cells, plus our own keys layered on top | Fragile. React Aria tracks which cell has focus, and focusing inputs from outside confused it: Escape went back to the wrong cell, and typing landed in the row above. |
| **Swap cells** (text until edited), tab mode, our keys | Works. See below. |

## The pattern that works

A cell shows plain text and is itself the focus target, so React Aria owns all navigation.
Only one editor exists at a time.

| Key | On a cell | In an editor |
|---|---|---|
| Arrows | Move between cells (React Aria) | Move the caret or the suggestion list |
| Enter / F2 | Start editing | Commit, return to the cell (picks the highlighted word) |
| A character | Start editing with that character | Type |
| Tab / Shift+Tab | Leave the table | Commit, edit the next / previous cell in the row. A highlighted suggestion is accepted. |
| Escape | — | Cancel and return to the cell, even with the list open (changed 2026-12-12: closing only the list let a click away save the typed text) |
| Click | Start editing | — |
| Click elsewhere | — | Commit |

Cells holding a plain control (the Type menu, row buttons) get focus on Enter, and Escape
returns to the cell.

## Details that mattered

- **Render the editor synchronously** (`flushSync`) when editing starts. Otherwise a fast
  second keystroke arrives before the input exists and is lost.
- **Enter fires before React Aria picks the highlighted option**, so the editor waits a tick
  before deciding between the picked word and the typed text.
- **Escape must not commit.** A late blur after cancelling would otherwise save the text.
- Popovers render outside the table, so they need their own font and colors.
- Keyboard reorder (drag handle, Enter, arrows, Enter) works out of the box with
  `useDragAndDrop`.
- The core logic held up: names, rule types, flags and the export preview update live on
  every edit, and "add to taxonomy" fixes every row using that word at once.

## Not tested yet

- **Speed with hundreds of rows.** Swap cells help, since only text is rendered, but the
  table should be virtualized or measured before the community uses it.
- **Screen readers.** The structure is a proper grid, but the edit mode needs a pass with
  VoiceOver: announcing the edit state and the flags.
- **Width.** Eleven columns overflow a narrow window. Consider a sticky name column, or
  folding description, status and owner into a row detail panel.
- **Composite values.** Raw JSON in a single-line field is cramped, as expected.

## Carry into the real screens

1. The `EditableCell` / keyboard layer pattern, made into a proper component with tests.
2. Typing shortcuts in the value cell (`#ff8800`, `16px`, `200ms`, `{token-name}`), which
   felt natural. They're separate from the paste-JSON conversion of old formats.
3. A visible edit state: the focused cell currently looks like an empty input.
4. Undo, browser saving and the project file, which the prototype skips.
