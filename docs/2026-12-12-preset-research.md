# Preset research: Curtis, Spectrum and Primer

Step 6 adds presets: starting taxonomies to choose on the start screen, besides the
worksheet. The plan listed Nathan Curtis's naming article and one or two public design
systems as candidates, "each needs checking against its source". This doc is that check
for three sources: Curtis, Adobe Spectrum 2 and GitHub Primer.

Each source was researched separately against the same brief (our model: layers, ordered
columns, words, type rules), then spot-checked against the source. All sources were read
on 2026-12-12. Claims marked *inferred* are our reading, not something the source states.

## Verdict

**All three fit the model well enough to ship, and each teaches something different.**

| | Curtis / EightShapes | Adobe Spectrum 2 | GitHub Primer |
|---|---|---|---|
| What it is | A framework with example words | Published token data with a naming spec | Published token data with naming ADRs |
| Layers | generic, semantic, component (2022 article) | primitive, semantic, component | base, functional, component |
| Layer word in the name | No | No | `base` only |
| Columns (largest layer) | 13 levels in 4 bands | 13 in the default order | 5 |
| Word lists | Partly examples, to be replaced | Real and large (e.g. 170 anatomy, 69 property) | Real and moderate |
| Casing | kebab-case | kebab-case | camelCase words, `-` between them |
| Names that don't fit one column order | Some of the article's own examples | 275 of ~2,700, listed by Spectrum itself | Very few (`ansi-*`, syntax tokens) |
| Modes | In the name (`on-dark`), so already supported | Separate axes with a default, never in the name | 14 themes, never in the name |
| Type rules | None given; all inferred | From the data's `$schema`, mapped to DTCG | From the data's `$type`, already DTCG |
| Licence | Article prose, no licence; use words only, credit the author | Apache-2.0 | MIT |

**Recommendation for step 6:**

1. **Primer first.** It is the cleanest fit: few columns, one word per segment, real
   word lists, DTCG types straight from its data. It makes a good "a real system" preset.
2. **Curtis second, as the teaching preset.** Its bands (Namespace, Object, Base,
   Modifier) map straight onto our column groups and explain *why* a name is built the
   way it is. Its word lists are examples, which the preset should say.
3. **Spectrum third, trimmed.** It is the closest to our own model in thinking (it
   separates taxonomy, vocabulary and formatting, as we do), but it is large and about
   10% of its published names can't come from any one column order. Trim the anatomy
   and property lists and say in the help text that some Spectrum names won't reproduce.

## What this means for the app

These came up in more than one source and affect step 6 or later work.

- **Words with hyphens are normal.** All three use them: `on-dark`, `1-x` (Curtis);
  `2x-large`, `keyboard-focus`, `action-button` (Spectrum); `negative-4`,
  `outline-color` (Primer). Joining and pasting both handle them: `pasteNames.ts` splits
  pasted names on `-`, then rejoins parts to match the longest known word, so a pasted
  `button-on-dark` finds `on-dark`. (An earlier draft of this doc said otherwise; the
  preset tests now paste every Primer name and the Curtis article's names to confirm it.)
  A hyphenated word the taxonomy doesn't have yet still comes in as separate parts.
- **Words should carry descriptions and help.** Curtis's synonym lists (`font` aka
  type, typography, text) and the presets' explanations belong in `Word.description`
  and `Column.help`. That is also the inline help step 6 adds.
- **One column order per layer is enough for a preset**, with help text for the
  exceptions. None of the sources needs a varying order to be useful.
- **Modes (Phase 2) need named axes with a default and fallback, not name columns.**
  Spectrum declares three axes (colour scheme, scale, contrast), each with a default.
  Primer's 14 themes are combinations of three axes (lightness, vision, contrast) and
  fall back to a parent theme (`dark-high-contrast` falls back to `dark`). Curtis puts
  mode in the name, which works today as an ordinary column. Until Phase 2, the
  Spectrum and Primer presets export only the default mode (light, desktop).
- **Deprecated aliases (Phase 2)** exist in both Spectrum (`deprecated`, `renamed`) and
  Primer (`$deprecated`, `removed.json`). The presets leave deprecated names out.
- **Credits.** The app needs an attribution line per preset, and the Apache and MIT
  licence notices for Spectrum and Primer word lists. Name presets as "based on" the
  system, not as the system itself.
- **Don't link eightshapes.com.** The old article address there now serves an unrelated
  site. Link Curtis's own Substack instead.

## Nathan Curtis, "Naming Tokens in Design Systems"

Published October 2020 in the EightShapes publication on Medium. Medium blocks automated
reading, so this was read from the author's own Substack copy. His 2022 follow-up,
"Reimagining a Token Taxonomy", keeps the same levels and names three token types:
**generic, semantic, component**. It also adds a `palette` word to generic colours
(`esds-color-palette-neutral-90`).

**Structure.** 13 levels in four families, in this order: namespace (system, theme,
domain), object (component group, component, element), base (category, concept,
property) and modifier (variant, state, scale, mode). The article says this order is one
option among several, and that no token uses every level.

| Column | Words (examples unless marked) |
|---|---|
| category | **List:** color, font, space, size, elevation, breakpoints, shadow, touch, time; `shape` in examples |
| concept | feedback, action, visualization, commerce, heading, body, eyebrow, lead |
| property | text, background, border, fill, size, weight, line-height, letter-spacing, family, corner-radius |
| variant | primary, secondary, tertiary, success, error, information, warning, new, neutral |
| state | **List:** default, hover, press, active, focus, disabled, visited, error |
| scale | 1–5; 50–900; 0–100; 1-x, 2-x, 4-x, half-x, quarter-x; xs–xl |
| mode | **List:** on-light, on-dark, on-brand |
| component | button, input, select, checkbox, radio, tooltip, popover, menu, marquee, tile |

Examples: `esds-color-neutral-42` (category, variant, scale; the article's own
labelling), `color-action-background-secondary-hover-on-dark` (category, concept,
property, variant, state, mode), `esds-input-left-icon-color-fill` (component, element,
category, property).

**Draft preset.** Namespace `esds`, to be replaced. Layers: *generic* (category,
variant, scale), *semantic* and *component*, both grouped under the article's own bands.
Every column is optional except category. Type rules are all inferred, e.g.
category `color` → color, `space` → dimension, `time` → duration, category `font` +
property `weight` → fontWeight.

**Doesn't fit:** the article's own examples break its order in places (e.g.
`esds-shape-tile-corner-radius` puts category before component), and some names chain two
category-and-scale pairs. Themes and domains become optional columns, since our namespace
is one string.

## Adobe Spectrum 2

Data in [`adobe/spectrum-design-data`](https://github.com/adobe/spectrum-design-data)
(renamed from `adobe/spectrum-tokens`, which is now a redirect stub), Apache-2.0, read at
commit `77e7bd6`. Spectrum 2 is current: `@adobe/spectrum-tokens` 13.0.0 was its general
release, and 15.9.1 (22 Nov 2026) is the latest.

The repo now holds three things: canonical tokens stored as **name objects** (one field
per concept), a draft naming spec (`design-data-spec/spec/taxonomy.md`) with word lists in
`registry/*.json`, and the familiar flat names, now "generated legacy output". Spectrum
separates taxonomy, vocabulary and formatting, which is our own split.

**Structure.** Three tiers, never written in the name: primitive, semantic, component.
`property` is the only required field. Default order:

`variant-component-structure-substructure-anatomy-object-property-orientation-position-size-density-shape-state`

Primitive names use colour family, font family, weight and a numeric scale
(`blue-100`, `spacing-100`, `bold-font-weight`).

| Column | Words (checked counts) |
|---|---|
| variant | 53, e.g. accent, negative, primary, secondary, quiet, positive, notice, informative |
| structure | 10: base, container, list, accessory, group, banner, table, body, drop-shadow, drop-target |
| anatomy | 170, e.g. text, control, icon, label, track, thumb (trim for the preset) |
| object | 5: background, border, edge, visual, content |
| property | 69, e.g. color, background-color, padding, gap, corner-radius, font-size (trim) |
| position | 13, e.g. affixed, top, bottom, start, end |
| size | 10: 3x-small, 2x-small, extra-small, small, medium, large, extra-large, 2x-large, 3x-large, 4x-large |
| state | 12: default, hover, active, focus, keyboard-focus, disabled, down, pending, selected, drag-and-drop, collapsed, expanded |
| colour family | 38, e.g. blue, celery, seafoam, transparent-black |
| component | 94 in the registry |

Examples: `accent-background-color-default`, `container-padding-medium` (an alias of
`spacing-300`), `checkbox-control-size-medium`, `slider-track-height-medium`.

**Word lists are advisory, not locked.** The spec treats a word outside the lists as a
warning, not an error, which matches our unlocked lists. (The research said every list
sets `allowCustom: true`; in fact only the states list does.)

**Draft preset.** No namespace. Layers *primitive* (font family, weight, colour family,
property, scale), *semantic* (the default order, property required) and *component*
(component and property required). Optional bands "What?", "Where?" and "When/Why?",
which the spec's own category table uses. Type rules from the data, mapped to DTCG:
colour properties → color, sizes and spacing → dimension, opacity and multipliers →
number, font-weight → fontWeight, typography → typography. Some Spectrum types have no
DTCG match (font-style, text-transform, alignment, angle, gradient-stop); leave those out.

**Doesn't fit:** Spectrum lists 275 names its own order can't produce: 185 put the
state first (`disabled-border-color`), 27 have two states, 53 break up anatomy
differently. "X-to-Y" spacing names (`field-top-to-validation-icon-small`) need two
fields and a literal `to`. Modes (light, dark, wireframe; desktop, mobile; regular,
high contrast) are never in the name. The component tier is being retired in favour of
relationship data, so it should be optional in the preset. The spec is a draft that
changes often; pin the preset to the commit above.

## GitHub Primer

[`primer/primitives`](https://github.com/primer/primitives), MIT, version 11.10.1
(7 Dec 2026). Source tokens are DTCG-style JSON5. Naming is set out in ADR-006 and on
[primer.style](https://primer.style/product/primitives/token-names/), but several doc
examples are out of date (`base-fontWeight-semibold` is now `base-text-weight-semibold`),
so the preset follows the data.

**Structure.** `prefix-namespace-pattern-variant-property-variant-scale`. Property is
required, and only one variant is allowed, before or after the property. Three tiers:

- **Base** (`base` in the name): property, optional sub-property, variant, scale.
  `base-color-green-5`, `base-size-4`, `base-text-weight-semibold`.
- **Functional** (no marker): often a pattern first, then property, role, scale.
  `bgColor-accent-emphasis`, `fgColor-default`, `control-medium-paddingInline-condensed`.
- **Component** (no marker): component, variant, property, role, scale.
  `button-primary-bgColor-rest`, `underlineNav-borderColor-active`.

| Column | Words (lists checked against `src/tokens`) |
|---|---|
| property (base) | color, size, duration, easing, zIndex, text |
| property (functional, component) | bgColor, fgColor, borderColor, iconColor, border, borderWidth, borderRadius, shadow, space, gap, padding, size, fontStack, shorthand, duration, easing, … |
| role | neutral, accent, success, open, attention, severe, danger, closed, draft, done, upsell, sponsors |
| scale | default, muted, emphasis; rest, hover, active, disabled, selected; xsmall–xxlarge; condensed, normal, spacious; numeric steps |
| component | 29, e.g. avatar, button, buttonCounter, card, counter, label, tooltip, underlineNav |

**Draft preset.** No namespace (`brand` is Primer Brand's prefix). Layers *base*
(layer name in the name), *functional* and *component*, each with pattern, pattern
variant, property, role and scale columns. Type rules straight from the data's `$type`,
e.g. bgColor, fgColor, borderColor → color; space, gap, padding → dimension;
shorthand → typography; fontStack → fontFamily.

**Doesn't fit:** themes (14, from light and dark through high contrast and colour-blind
variants) are value swaps, never names. A coarse and fine pointer swap acts as a second
mode. Component-specific words (diff-line parts, code-editor parts) appear for every
component in a flat column; trim them or explain them in help text. `ansi-*` and syntax
tokens have no property, and `boxShadow` and `viewportRange` use Primer's own types;
leave these out.

## Sources

All read on 2026-12-12.

- Nathan Curtis, "Naming Tokens in Design Systems" (2020):
  https://nathanacurtis.substack.com/p/naming-tokens-in-design-systems-9e86c7444676
  (original on Medium: https://medium.com/eightshapes-llc/naming-tokens-in-design-systems-9e86c7444676)
- Nathan Curtis, "Reimagining a Token Taxonomy" (2022):
  https://nathanacurtis.substack.com/p/reimagining-a-token-taxonomy-462d35b2b033
- Spectrum naming spec:
  https://github.com/adobe/spectrum-design-data/blob/main/packages/design-data-spec/spec/taxonomy.md
- Spectrum mode sets:
  https://github.com/adobe/spectrum-design-data/blob/main/packages/design-data-spec/spec/mode-sets.md
- Spectrum word lists, tokens and naming exceptions:
  https://github.com/adobe/spectrum-design-data/tree/main/packages/design-data
- Spectrum design tokens docs: https://spectrum.adobe.com/page/design-tokens/
- Primer token names: https://primer.style/product/primitives/token-names/
- Primer naming ADR:
  https://github.com/primer/primitives/blob/main/contributor-docs/adrs/adr-006-naming-design-tokens.md
- Primer tokens and themes: https://github.com/primer/primitives/tree/main/src/tokens,
  `scripts/themes.config.ts`

**Spot-checked here:** the Spectrum repo rename, licence, version, word-list counts and
the 275 exceptions by category; the Primer licence, version, 14 themes, component files
and base text tokens. The Curtis word lists come from one reading of the article and
were not re-read here.
