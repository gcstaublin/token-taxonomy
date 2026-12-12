// Based on GitHub Primer Primitives 11.10.1 (github.com/primer/primitives, commit e484b61).
// Word lists are taken from its token data, deprecated names left out.
// Primer Primitives: Copyright (c) 2018 GitHub Inc. MIT licence. See THIRD_PARTY_NOTICES.md.

import type { PresetDefinition } from './build'

const HUES_DISPLAY = [
  'auburn', 'blue', 'brown', 'coral', 'cyan', 'gray', 'green', 'indigo', 'lemon', 'lime',
  'olive', 'orange', 'pine', 'pink', 'plum', 'purple', 'red', 'teal', 'yellow',
] as const

const COLOR = 'color'
const DIMENSION = 'dimension'

/** A colour value from a hex string, as DTCG srgb with the hex kept. */
function hex(value: string) {
  const n = (i: number) => Math.round((parseInt(value.slice(i, i + 2), 16) / 255) * 1000) / 1000
  return { literal: { colorSpace: 'srgb', components: [n(1), n(3), n(5)], hex: value } }
}
const px = (value: number) => ({ literal: { value, unit: 'px' } })
const LIGHT = 'Example from Primer, light theme.'

export const primerPreset: PresetDefinition = {
  id: 'primer',
  name: 'GitHub Primer',
  summary: 'Three layers, base, functional and component, with names built from pattern, variant, property, variant and scale, as in bgColor-accent-emphasis and button-primary-bgColor-rest.',
  credit: { text: 'Based on Primer Primitives 11.10 by GitHub, MIT licence', url: 'https://github.com/primer/primitives' },
  projectName: 'Primer taxonomy',
  columns: [
    {
      id: 'pattern',
      label: 'Pattern',
      help: 'A shared UI pattern the token belongs to. Leave empty for global tokens such as bgColor-default.',
      words: [
        ['control', 'Buttons, inputs and other interactive controls'],
        'controlTrack', 'controlKnob',
        ['controlStack', 'Space between controls in a row'],
        ['stack', 'Space inside and between stacked layout'],
        'overlay', 'spinner',
        ['text', 'Type styles: size, line height, weight and shorthand'],
        ['motion', 'Timing, easing and transitions'],
        ['display', 'Decorative colour ramps, such as for labels and avatars'],
        ['data', 'Data visualisation colours'],
        ['selection', 'Text selection'],
      ],
    },
    {
      id: 'component',
      label: 'Component',
      help: 'The component a component token is for. Use these only in that component’s styles.',
      words: [
        'avatar', 'avatarStack', 'button', 'buttonCounter', 'buttonKeybindingHint', 'card', 'codeMirror',
        'contribution', 'counter', 'dashboard', 'diffBlob', 'focus', 'header', 'headerSearch', 'highlight',
        'label', 'menu', 'overlay', 'page', 'progressBar', 'reactionButton', 'selectMenu', 'sideNav',
        'skeletonLoader', 'timelineBadge', 'tooltip', 'topicTag', 'treeViewItem', 'underlineNav',
      ],
    },
    {
      id: 'patternVariant',
      label: 'Pattern variant',
      help: 'A variant of the pattern or component, before the property: control-medium-…, button-primary-…. Primer allows one variant per token, here or after the property.',
      words: [
        'xsmall', 'small', 'medium', 'large', 'xlarge',
        'default', 'primary', 'invisible', 'outline', 'danger', 'inactive', 'star', 'transparent', 'checked',
        'display', 'title', 'subtitle', 'body', 'caption', 'codeBlock', 'codeInline',
        'neutral', 'fade', 'backdrop', 'header', 'track', 'selected', 'leadingVisual', 'halloween', 'winter',
        'activeline', 'cursor', 'gutterMarker', 'gutters', 'lineNumber', 'lines', 'matchingBracket', 'selection', 'syntax',
        'additionLine', 'additionNum', 'additionWord', 'deletionLine', 'deletionNum', 'deletionWord',
        'emptyLine', 'emptyNum', 'expander', 'hunkLine', 'hunkNum',
        ...HUES_DISPLAY,
      ],
    },
    {
      id: 'property',
      label: 'Property',
      help: 'The CSS property or kind of value. Every Primer token has one, and it decides the type.',
      words: [
        ['bgColor', 'Background colour'],
        ['fgColor', 'Text and foreground colour'],
        'borderColor', 'iconColor', 'color',
        ['border', 'Border shorthand: width, style and colour'],
        'borderWidth', 'borderRadius',
        ['outline', 'Outline shorthand: width, style and colour'],
        'outline-color', 'outline-width', 'outline-offset',
        'shadow',
        ['size', 'A size step, or the font size for text tokens'],
        'width', 'height', 'minTarget', 'offset', 'space', 'gap', 'padding', 'paddingBlock', 'paddingInline',
        'strokeWidth', 'breakpoint',
        ['fontStack', 'Font family stack'],
        ['shorthand', 'A whole type style: family, size, weight and line height'],
        'lineHeight', 'weight',
        'duration', 'easing', 'transition', 'zIndex',
        ['scale', 'A step on a display colour ramp'],
      ],
    },
    {
      id: 'propertyVariant',
      label: 'Property variant',
      help: 'A variant of the property: a role such as accent or danger, a base colour hue, or a shadow kind.',
      words: [
        ['neutral', 'Default and secondary UI'],
        ['accent', 'Links, selection and focus'],
        ['success', 'Positive and completed'],
        ['attention', 'Warnings and pending'],
        ['severe', 'Severe, between attention and danger'],
        ['danger', 'Errors and destructive actions'],
        ['open', 'Open issues and pull requests'],
        ['closed', 'Closed issues and pull requests'],
        ['done', 'Merged and done'],
        ['draft', 'Drafts'],
        ['upsell', 'Upgrades and paid features'],
        ['sponsors', 'GitHub Sponsors'],
        'resting', 'floating',
        'black', 'white', 'blue', 'green', 'yellow', 'orange', 'red', 'purple', 'pink', 'coral', 'inset', 'transparent',
        ...HUES_DISPLAY.filter((h) => !['blue', 'green', 'yellow', 'orange', 'red', 'purple', 'pink', 'coral'].includes(h)),
      ],
    },
    {
      id: 'scale',
      label: 'Scale',
      help: 'The last step: an emphasis, a state, a size or a number.',
      words: [
        ['default', 'The usual value'],
        ['muted', 'Less emphasis (replaces subtle)'],
        ['emphasis', 'Strong emphasis'],
        'inset', 'inverse', 'onEmphasis', 'onInverse', 'white', 'black', 'transparent', 'translucent', 'link', 'placeholder', 'warning',
        ['rest', 'Interaction state: resting'],
        'hover', 'active', 'disabled', 'selected', 'checked',
        'xsmall', 'small', 'medium', 'large', 'xlarge', 'xxlarge',
        'xxs', 'xs', 'sm', 'md', 'lg', 'xl', '2xl',
        'condensed', 'normal', 'spacious', 'auto', 'fine', 'coarse',
        'thin', 'thick', 'thicker', 'full',
        'micro', 'short', 'long', 'enter', 'exit', 'move', 'stateChange',
        'linear', 'ease', 'easeIn', 'easeOut', 'easeInOut',
        'tight', 'snug', 'relaxed', 'loose', 'light', 'semibold',
        'behind', 'sticky', 'dropdown', 'overlay', 'modal', 'popover', 'skipLink',
        'system', 'sansSerif', 'sansSerifDisplay', 'monospace',
        'logo', 'divider',
        'comment', 'constant', 'entity', 'keyword', 'storage', 'string', 'support', 'variable',
        '0', '1', '2', '3', '4', '5', '6', '7', '8', '9', '10', '11', '12', '13',
        '16', '20', '24', '28', '32', '36', '40', '44', '48', '50', '64', '80', '96',
        '100', '112', '128', '200', '300', '400', '500', '600', '700', '800', '900', '1000',
        'negative-2', 'negative-4', 'negative-6', 'negative-8', 'negative-12', 'negative-16', 'negative-20',
        'negative-24', 'negative-28', 'negative-32', 'negative-36', 'negative-40', 'negative-44', 'negative-48',
      ],
    },
  ],
  layers: [
    {
      name: 'base',
      includeInName: true,
      columns: [
        { column: 'pattern' },
        { column: 'property', required: true },
        { column: 'propertyVariant' },
        { column: 'scale' },
      ],
    },
    {
      name: 'functional',
      columns: [
        { column: 'pattern', group: 'Pattern' },
        { column: 'patternVariant', group: 'Pattern' },
        { column: 'property', required: true, group: 'Property' },
        { column: 'propertyVariant', group: 'Property' },
        { column: 'scale' },
      ],
    },
    {
      name: 'component',
      columns: [
        { column: 'component', required: true, group: 'Component' },
        { column: 'patternVariant', group: 'Component' },
        { column: 'property', required: true, group: 'Property' },
        { column: 'propertyVariant', group: 'Property' },
        { column: 'scale' },
      ],
    },
  ],
  typeRules: [
    ...(['color', 'bgColor', 'fgColor', 'borderColor', 'iconColor', 'outline-color'] as const).map((p) => ({ when: { property: p }, type: COLOR }) as const),
    ...([
      'size', 'width', 'height', 'minTarget', 'offset', 'space', 'gap', 'padding', 'paddingBlock', 'paddingInline',
      'borderWidth', 'borderRadius', 'outline-width', 'outline-offset', 'strokeWidth', 'breakpoint',
    ] as const).map((p) => ({ when: { property: p }, type: DIMENSION }) as const),
    { when: { property: 'border' }, type: 'border' },
    { when: { property: 'outline' }, type: 'border' },
    { when: { property: 'shadow' }, type: 'shadow' },
    { when: { property: 'fontStack' }, type: 'fontFamily' },
    { when: { property: 'shorthand' }, type: 'typography' },
    { when: { property: 'lineHeight' }, type: 'number' },
    { when: { property: 'weight' }, type: 'fontWeight' },
    { when: { property: 'duration' }, type: 'duration' },
    { when: { property: 'easing' }, type: 'cubicBezier' },
    { when: { property: 'transition' }, type: 'transition' },
    { when: { property: 'zIndex' }, type: 'number' },
    { when: { pattern: 'display', property: 'scale' }, type: COLOR },
  ],
  examples: [
    { key: 'blue5', layer: 'base', cells: { property: 'color', propertyVariant: 'blue', scale: '5' }, value: hex('#0969da'), description: LIGHT },
    { key: 'size12', layer: 'base', cells: { property: 'size', scale: '12' }, value: px(12), description: LIGHT },
    { key: 'size16', layer: 'base', cells: { property: 'size', scale: '16' }, value: px(16), description: LIGHT },
    { key: 'accent', layer: 'functional', cells: { property: 'bgColor', propertyVariant: 'accent', scale: 'emphasis' }, value: { alias: 'blue5' }, description: LIGHT },
    { key: 'success', layer: 'functional', cells: { property: 'bgColor', propertyVariant: 'success', scale: 'emphasis' }, value: hex('#1f883d'), description: LIGHT },
    { key: 'spaceMd', layer: 'functional', cells: { property: 'space', scale: 'md' }, value: { alias: 'size12' }, description: LIGHT },
    {
      key: 'controlPadding',
      layer: 'functional',
      cells: { pattern: 'control', patternVariant: 'medium', property: 'paddingInline', scale: 'normal' },
      value: { alias: 'size12' },
      description: LIGHT,
    },
    {
      key: 'buttonRest',
      layer: 'component',
      cells: { component: 'button', patternVariant: 'primary', property: 'bgColor', scale: 'rest' },
      value: { alias: 'success' },
      description: LIGHT,
    },
    {
      key: 'buttonHover',
      layer: 'component',
      cells: { component: 'button', patternVariant: 'primary', property: 'bgColor', scale: 'hover' },
      value: hex('#1c8139'),
      description: LIGHT,
    },
  ],
}
