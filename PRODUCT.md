# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

Design system maintainers who already know design tokens: Grant first, then two coworkers, then a design system community of about 20 people. They work on a laptop or desktop, usually alongside Figma and a code editor, each in their own copy of a project shared by link. Onboarding can stay light.

## Product Purpose

A web tool where a maintainer defines their own token naming taxonomy, names tokens that follow it, and exports JSON that conforms to the Design Tokens spec (DTCG 2025.10). The first version succeeds if someone in the community can define a taxonomy and export valid tokens without help.

## Positioning

The taxonomy belongs to the user. The tool holds no opinion on which taxonomy is right; it only checks tokens against rules the maintainer wrote, and those rules can change at any time. Names come before values, so a full set can be named before a single value is known.

## Operating Context

Three screens, used about equally: **Tokens** (one editable table per layer, spreadsheet-style keyboard editing), **Taxonomy** (layers, the shared pool of columns and words, type rules, namespace) and **Export** (structure options, problems to fix, JSON preview, download). Work saves automatically in the browser; a project file backs it up and shares it. Exports feed Style Dictionary.

## Capabilities and Constraints

- Built with React 19, React Aria Components and CSS modules; the tool's own tokens live in `src/styles/tokens.css` (hand-written until Style Dictionary generates them).
- Keep the three-screen structure and flows for now. Structural alternatives (navigation, panels, layout) are shown as explorations first, before anything changes in the app.
- The token table's keyboard model (swap-to-edit cells, arrows, Enter/F2, Tab, Escape, undo) is settled and must keep working.
- Validation vocabulary: flags (don't stop export) vs blocking problems (stop export); placeholders are loud magenta by design.
- Terminology: layer, column, word, token, type rule, namespace, placeholder, flag, blocking.

## Brand Commitments

Name: "Token taxonomy". The logo mark (token braces around a three-step ramp) exists but isn't yet a binding commitment.

## Evidence on Hand

The example project (`src/app/example.ts`) and the fixtures in `src/core/fixtures.ts`. No testimonials, users or metrics yet; don't invent any.

## Product Principles

1. The taxonomy belongs to the user.
2. Flag, don't block: only spec-invalid problems stop an export.
3. Names before values.
4. The tool disappears into the task: precise and calm, never decorative or gimmicky, never spreadsheet-cramped.

## Accessibility & Inclusion

Full keyboard operation and proper grid semantics in the table; a screen reader pass on edit mode is still owed. Respect reduced motion.
