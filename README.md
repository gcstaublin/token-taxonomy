# token-taxonomy

A web tool for defining your own design token naming taxonomy, creating
tokens that follow it, and exporting JSON that conforms to the Design Tokens
(DTCG 2025.10) spec.

The plan lives in `~/claude-work/notes/2026-12-10-token-taxonomy-tool-plan.md`.

## Status

Phase 1, steps 1 to 3 are built:

- **Core** (`src/core/`): naming, type rules, value checks, validation, DTCG export,
  project operations, the project file and undo history. Plain TypeScript with tests.
- **App** (`src/app/`): start screen and the Tokens, Taxonomy and Export screens, with
  undo, saving in the browser and the project file.
- **Style Dictionary check** (`src/integration/`): a test project with every token type,
  built to CSS by Style Dictionary 5 in the tests. Findings are in `docs/style-dictionary.md`.
- **Prototype** (`src/prototype/`): the throwaway table test. Findings are in
  `docs/2026-12-11-table-prototype-findings.md`. No longer loaded by the app.

Step 4 is under way. **Paste names** is built: "Paste names…" under the token table
opens a panel that matches pasted names to the layer's columns (`src/core/pasteNames.ts`),
lists the words the taxonomy doesn't have, and adds the names as draft tokens. Paste JSON
is next.

| Folder | What's there |
|---|---|
| `src/core/` | Logic with no UI. Start here. |
| `src/app/store.tsx` | Project state, undo, browser saving |
| `src/app/tokens/` | The token table: swap-to-edit cells and the keyboard layer |
| `src/app/taxonomy/` | Layers, columns and words, type rules, namespace |
| `src/app/export/` | Export options, problems to fix, JSON preview, download |
| `src/integration/` | Exports run through Style Dictionary, and a gradient transform |
| `src/app/ui/` | Styled React Aria wrappers |
| `src/styles/tokens.css` | The tool's own tokens, by hand until Style Dictionary generates them |

```bash
npm run dev        # the app
npm test
npm run typecheck
npm run build
```

## Keys in the token table

| Key | On a cell | While editing |
|---|---|---|
| Arrows | Move between cells | Move the caret, or through suggestions |
| Enter / F2 | Edit | Save and return to the cell |
| Typing | Replace the cell's text | Type (opening an edit selects the old text) |
| Tab | Leave the table | Save and move to the next cell |
| Escape | | Close suggestions, then cancel |
| Cmd/Ctrl+Z | Undo (outside text fields) | The field's own undo |
