# Exports in Style Dictionary

Checked 2026-12-11 with Style Dictionary 5.8, `transformGroup: 'css'`,
`format: 'css/variables'`. The check runs in `src/integration/styleDictionary.test.ts`
against a project with one token of every DTCG type (`src/integration/allTypes.ts`).

## What works with no setup

- Color objects (`colorSpace`, `components`, `alpha`): written as hex, or `rgba()`
  with alpha. Display P3 is converted to sRGB hex, so it loses its wider gamut.
- Dimensions as `{ value, unit }`, in px and rem. Durations in ms become seconds.
- Font family lists, font weight, cubic bezier, number, stroke style.
- Border, transition, shadow and typography composites, written as CSS shorthand.
- Aliases, `$root` tokens, placeholders, and references inside composites.
- Flat names and nested groups give the same CSS variable names.
- `outputReferences: true` keeps aliases as `var(--…)`.
- The tool's `$extensions` data is ignored.

## What needs attention

- **Gradients** come out as `[object Object],[object Object]`. Style Dictionary has no
  gradient transform. `src/integration/gradientTransform.ts` is one to copy into a
  build: register it with `hooks.transforms` and add `gradient/css-linear` after the
  `css` group's transforms. It writes a 90° `linear-gradient`; the angle isn't part of
  a DTCG gradient token.
- **Typography letter spacing** is dropped from the `font` shorthand, with a warning,
  because CSS `font` has no letter spacing. Expected. Use a per-property transform if
  you need it.
- **Object stroke styles** (dash arrays) fall back to `dashed`.

## What changed in the tool because of this check

- References inside composites (a border's color) are stored by token ID and written as
  the target's path for the chosen structure and namespace. They used to be written
  as typed, so a namespace or flat export broke them.
- Nested exports can write a token that is also a group as `$root`.
