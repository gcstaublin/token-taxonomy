// Based on Nathan Curtis, "Naming Tokens in Design Systems" (EightShapes, 2020):
// https://nathanacurtis.substack.com/p/naming-tokens-in-design-systems-9e86c7444676
// Layer names follow his 2022 follow-up, "Reimagining a Token Taxonomy".
// The article is a framework: most word lists are its examples, to replace with your own.
// It gives no token types, so the type rules here are ours.

import type { PresetDefinition } from './build'

const FROM_ARTICLE = 'Example name from the article.'

export const curtisPreset: PresetDefinition = {
  id: 'curtis',
  name: 'Nathan Curtis (EightShapes)',
  summary:
    'The general framework from “Naming Tokens in Design Systems”: namespace, object, base and modifier levels, as in color-action-background-secondary-hover-on-dark. Most words are the article’s examples, to replace with your own.',
  credit: {
    text: 'Based on “Naming Tokens in Design Systems” by Nathan Curtis, 2020',
    url: 'https://nathanacurtis.substack.com/p/naming-tokens-in-design-systems-9e86c7444676',
  },
  projectName: 'Curtis taxonomy',
  columns: [
    // Namespace. The system prefix itself (esds, aads) goes in the project's namespace.
    {
      id: 'theme',
      label: 'Theme',
      help: 'Namespace level: a visual variation, such as a sub-brand, that overrides or extends tokens. Not the same as light or dark mode. Example words from the article.',
      words: ['ocean', 'sands', 'mountain', 'sunset'],
    },
    {
      id: 'domain',
      label: 'Domain',
      help: 'Namespace level: a business unit that makes its own tokens. The article notes this is rare. Example words from the article.',
      words: ['consumer', 'retail', 'credit-card', 'bank', 'loan', 'sales', 'servicing', 'business', 'public', 'partner', 'internal'],
    },
    // Object
    {
      id: 'group',
      label: 'Component group',
      help: 'Object level: a cluster of related components that share decisions. Example words from the article.',
      words: [['forms', 'Also called ui-controls or form-controls'], 'ui-controls'],
    },
    {
      id: 'component',
      label: 'Component',
      help: 'Object level: one component. Keep a token local to its component until about three components need it. The article says its level order is one option among several, and some of its examples put the category first (shape-tile-corner-radius); this preset keeps object levels before base levels. Example words from the article.',
      words: ['button', 'input', 'select', 'checkbox', 'radio-button', 'marquee', 'tooltip', 'popover', 'menu', 'tile'],
    },
    {
      id: 'element',
      label: 'Element',
      help: 'Object level: a part inside a component. Rarely needed. Example words from the article.',
      words: ['icon', 'left-icon', 'link', 'inline-link'],
    },
    // Base
    {
      id: 'category',
      label: 'Category',
      help: 'Base level: the broad area of style. The article’s common categories; the first word is the preferred term and the description lists other names in use.',
      words: [
        'color',
        ['font', 'Also: type, typography, text'],
        ['space', 'Also: units, dimension, spacing'],
        ['size', 'Also: sizing'],
        ['elevation', 'Also: z-index, layer, layering'],
        ['breakpoints', 'Also: media-query, responsive'],
        ['shadow', 'Also: depth'],
        'touch',
        ['time', 'Also: animation, duration'],
        ['shape', 'Used in the article’s examples, such as shape-tile-corner-radius'],
      ],
    },
    {
      id: 'concept',
      label: 'Concept',
      help: 'Base level: a grouping within a category, such as feedback or action colours, or heading and body type. Example words from the article.',
      words: [
        'action', 'feedback', 'visualization', 'commerce', 'promo', 'alert',
        'heading', 'body', 'eyebrow', 'lead',
      ],
    },
    {
      id: 'property',
      label: 'Property',
      help: 'Base level: the aspect being styled. Text, background, border and fill for colour; size, weight, line height and letter spacing for type.',
      words: [
        'text', 'background', 'border', 'fill',
        'family', 'size', 'weight', 'line-height', 'letter-spacing',
        'inset', 'corner-radius', 'shadow-offset',
      ],
    },
    // Modifier
    {
      id: 'variant',
      label: 'Variant',
      help: 'Modifier level: an alternative use, such as primary or secondary, or success and error. Example words from the article.',
      words: [
        'primary', 'secondary', 'tertiary',
        'success', 'error', 'warning', 'information', 'info', 'new',
        'label', 'value', 'helper-text',
        'sale', 'clearance', 'inventory', 'timing',
        'positive', 'accent', 'serif',
        ['neutral', 'A colour ramp, as in color-neutral-42'],
        ['slate', 'A colour ramp, as in color-slate-90'],
        ['red', 'A colour ramp, as in color-red-36'],
      ],
    },
    {
      id: 'state',
      label: 'State',
      help: 'Modifier level: an interactive state. The article’s examples.',
      words: ['default', 'hover', 'press', 'active', 'focus', 'disabled', 'visited', 'error'],
    },
    {
      id: 'scale',
      label: 'Scale',
      help: 'Modifier level: a step on a scale. The article names five kinds: enumerated (1–5), ordered (50–900), bounded (0–100), proportion (1-x, 2-x, half-x) and t-shirt sizes. Prefer proportion for space.',
      words: [
        '1', '2', '3', '4', '5',
        '50', '100', '200', '300', '400', '500', '600', '700', '800', '900',
        '36', '42', '70', '90', '95',
        ['1-x', 'The base unit'], '2-x', '4-x', 'half-x', 'quarter-x',
        'xs', 's', 'm', 'l', 'xl', 'xxxl', 'small', 'medium', 'large',
      ],
    },
    {
      id: 'mode',
      label: 'Mode',
      help: 'Modifier level, usually last: the surface a token sits on. A common choice is to treat light as the default and add on-dark only where a token differs.',
      words: ['on-light', 'on-dark', 'on-brand', 'light', 'dark'],
    },
  ],
  layers: [
    {
      name: 'generic',
      columns: [
        { column: 'category', required: true },
        { column: 'variant' },
        { column: 'scale' },
      ],
    },
    {
      name: 'semantic',
      columns: [
        { column: 'theme', group: 'Namespace' },
        { column: 'domain', group: 'Namespace' },
        { column: 'category', required: true, group: 'Base' },
        { column: 'concept', group: 'Base' },
        { column: 'property', group: 'Base' },
        { column: 'variant', group: 'Modifier' },
        { column: 'state', group: 'Modifier' },
        { column: 'scale', group: 'Modifier' },
        { column: 'mode', group: 'Modifier' },
      ],
    },
    {
      name: 'component',
      columns: [
        { column: 'theme', group: 'Namespace' },
        { column: 'domain', group: 'Namespace' },
        { column: 'group', group: 'Object' },
        { column: 'component', group: 'Object' },
        { column: 'element', group: 'Object' },
        { column: 'category', required: true, group: 'Base' },
        { column: 'concept', group: 'Base' },
        { column: 'property', group: 'Base' },
        { column: 'variant', group: 'Modifier' },
        { column: 'state', group: 'Modifier' },
        { column: 'scale', group: 'Modifier' },
        { column: 'mode', group: 'Modifier' },
      ],
    },
  ],
  typeRules: [
    { when: { category: 'color' }, type: 'color' },
    { when: { category: 'space' }, type: 'dimension' },
    { when: { category: 'size' }, type: 'dimension' },
    { when: { category: 'breakpoints' }, type: 'dimension' },
    { when: { category: 'touch' }, type: 'dimension' },
    { when: { category: 'time' }, type: 'duration' },
    { when: { category: 'shadow' }, type: 'shadow' },
    { when: { category: 'elevation' }, type: 'number' },
    { when: { category: 'font', property: 'family' }, type: 'fontFamily' },
    { when: { category: 'font', property: 'size' }, type: 'dimension' },
    { when: { category: 'font', property: 'weight' }, type: 'fontWeight' },
    { when: { category: 'font', property: 'line-height' }, type: 'number' },
    { when: { category: 'font', property: 'letter-spacing' }, type: 'dimension' },
    { when: { category: 'shape', property: 'corner-radius' }, type: 'dimension' },
    { when: { category: 'shape', property: 'shadow-offset' }, type: 'dimension' },
  ],
  examples: [
    // The article's chain: a component token aliases a semantic one, which aliases a generic colour.
    {
      key: 'red36',
      layer: 'generic',
      cells: { category: 'color', variant: 'red', scale: '36' },
      value: { literal: { colorSpace: 'srgb', components: [0.725, 0, 0], hex: '#b90000' } },
      description: 'From the article: color-feedback-error is #B90000.',
    },
    { key: 'neutral42', layer: 'generic', cells: { category: 'color', variant: 'neutral', scale: '42' }, description: FROM_ARTICLE },
    { key: 'space1x', layer: 'generic', cells: { category: 'space', scale: '1-x' }, description: FROM_ARTICLE },
    {
      key: 'feedbackError',
      layer: 'semantic',
      cells: { category: 'color', concept: 'feedback', variant: 'error' },
      value: { alias: 'red36' },
      description: FROM_ARTICLE,
    },
    {
      key: 'actionHoverDark',
      layer: 'semantic',
      cells: { category: 'color', concept: 'action', property: 'background', variant: 'secondary', state: 'hover', mode: 'on-dark' },
      description: FROM_ARTICLE,
    },
    { key: 'headingSize', layer: 'semantic', cells: { category: 'font', concept: 'heading', property: 'size', scale: '1' }, description: FROM_ARTICLE },
    {
      key: 'uiControlsError',
      layer: 'component',
      cells: { group: 'ui-controls', category: 'color', property: 'text', variant: 'error' },
      value: { alias: 'feedbackError' },
      description: FROM_ARTICLE,
    },
    {
      key: 'inputIconFill',
      layer: 'component',
      cells: { component: 'input', element: 'left-icon', category: 'color', property: 'fill' },
      description: FROM_ARTICLE,
    },
  ],
}
