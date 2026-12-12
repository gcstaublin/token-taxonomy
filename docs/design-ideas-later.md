# Design ideas for later

Ideas from the Forme redesign (December 2026) that we set aside, so they can be picked up in a later session. The look the app ships today is in `src/styles/tokens.css`. The sketches it came from are in `.impeccable/mocks/decision/`, and `r5-*` is the one we agreed on.

## Open questions

- **Download position on Export.** The Download button sits in the options column. One option was a framed footer under the preview, with the filename in the file bar. We didn't decide.
- **Tabs or a button group for the screens.** We went with the button group (segmented control). Tabs are still an option if the nav gets more items.
- **New word vs flag.** A word typed early on is usually just new, not wrong. A neutral "new word" status, separate from the amber flag, could cut down the noise at the start of a project.
- **A clickable name bar.** For now the name bar is read-only. Clicking a word could jump to its cell, or open that word in the Taxonomy screen.

## Visual refinements

- **Lower the blue's chroma**, from 0.15 to about 0.11, if the accent still feels loud after real use.
- **Colour per column**, from the "Type case" sketch: each column gets a faint hue, shown in the name bar and the column headers.
- **Light mode.** Every token has a semantic name, so a light theme only needs a second set of values.
- **Favicon.** Check that the `{■}` mark still reads at 16px, and make a simpler version if it doesn't.

## Layout

- **Columns jump when a cell is edited.** Opening a cell's editor widens its column, so every column in the table shifts, then shifts back when the edit closes. The table sizes columns to their content, and the editor's field is wider than the text it replaces. Options: give the token table fixed column widths (`table-layout: fixed`, set from the column type), or lay the editor over the cell without changing its size. This makes the app feel unfinished, so do it soon.
- **Narrow windows.** At around 1100px the token table gets wide, and the Problems column scrolls out of view. Try a pinned Name column, or collapse Description and Status.
- **Sketch the Taxonomy screen** in the Forme style. So far it has only been restyled, not redesigned.
