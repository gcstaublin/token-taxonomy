import { makeProject, px, srgb, tok } from '../core/fixtures'
import type { Project } from '../core'

/** A small example to explore, with a few problems left in on purpose. Real presets come in phase 1, step 6. */
export function exampleProject(): Project {
  return makeProject({
    name: 'Example taxonomy',
    tokens: [
      tok('o100', 'base', { category: 'color', ramp: 'orange', step: '100' }, { value: { kind: 'literal', value: srgb(1, 0.85, 0.7) } }),
      tok('o200', 'base', { category: 'color', ramp: 'orange', step: '200' }, { value: { kind: 'literal', value: srgb(1, 0.6, 0.3) } }),
      tok('s1', 'semantic', { category: 'color', property: 'fill', variant: 'primary', surface: 'bg', state: 'idle' }, {
        value: { kind: 'alias', tokenId: 'o100' },
        description: 'Primary background',
      }),
      tok('s2', 'semantic', { category: 'color', property: 'fill', variant: 'primary', surface: 'bg', state: 'hover' }, {
        value: { kind: 'alias', tokenId: 'o200' },
      }),
      tok('s3', 'semantic', { category: 'color', property: 'fill', variant: 'tertiary', surface: 'bg', state: 'idle' }),
      tok('s4', 'semantic', { category: 'border', property: 'width' }, { value: { kind: 'literal', value: px(1) } }),
      tok('s5', 'semantic', { category: 'space', variant: 'extra-small' }, { value: { kind: 'literal', value: { value: 50, unit: '%' } } }),
      tok('c1', 'component', { component: 'button', category: 'color', property: 'fill', variant: 'primary', surface: 'bg', state: 'idle' }, {
        value: { kind: 'alias', tokenId: 's1' },
      }),
    ],
  })
}
