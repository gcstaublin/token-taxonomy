// A project with one token of every type, plus aliases, placeholders, a $root
// token and references inside composites, for checking real tools against.
import { makeProject, px, srgb, tok } from '../core/fixtures'
import type { Project, TokenType } from '../core'

const ms = (value: number) => ({ value, unit: 'ms' })

export function allTypesProject(): Project {
  const lit = (value: unknown) => ({ value: { kind: 'literal' as const, value } })
  const t = (id: string, variant: string, type: TokenType, extra: Parameters<typeof tok>[3] = {}) =>
    tok(id, 'semantic', { category: 'space', variant }, { type, ...extra })
  return makeProject({
    name: 'All types',
    tokens: [
      tok('blue', 'base', { category: 'color', ramp: 'orange', step: '100' }, lit(srgb(0.2, 0.4, 1))),
      tok('blue-alpha', 'base', { category: 'color', ramp: 'orange', step: '200' }, lit({ ...srgb(0.2, 0.4, 1), alpha: 0.5 })),
      tok('p3', 'semantic', { category: 'color', variant: 'secondary', state: 'idle' }, lit({ colorSpace: 'display-p3', components: [1, 0, 0] })),
      tok('fill', 'semantic', { category: 'color', property: 'fill', variant: 'primary', state: 'idle' }, { value: { kind: 'alias', tokenId: 'blue' } }),
      tok('fill-root', 'semantic', { category: 'color', property: 'fill', variant: 'secondary' }, lit(srgb(1, 0, 0))),
      tok('fill-root-hover', 'semantic', { category: 'color', property: 'fill', variant: 'secondary', state: 'hover' }, { value: { kind: 'alias', tokenId: 'fill-root' } }),
      tok('todo', 'semantic', { category: 'color', property: 'fill', variant: 'primary', state: 'hover' }),
      t('dim', 'small', 'dimension', lit(px(4))),
      t('dim-rem', 'medium', 'dimension', lit({ value: 1.5, unit: 'rem' })),
      t('family', 'family', 'fontFamily', lit(['Inter', 'sans-serif'])),
      t('weight', 'weight', 'fontWeight', lit(600)),
      t('dur', 'duration', 'duration', lit(ms(200))),
      t('ease', 'ease', 'cubicBezier', lit([0.4, 0, 0.2, 1])),
      t('num', 'ratio', 'number', lit(1.5)),
      t('stroke', 'stroke', 'strokeStyle', lit('dashed')),
      t('stroke-obj', 'stroke-custom', 'strokeStyle', lit({ dashArray: [px(2), px(4)], lineCap: 'round' })),
      t('border', 'border', 'border', lit({ color: '{@blue}', width: px(1), style: 'solid' })),
      t('transition', 'transition', 'transition', lit({ duration: ms(200), delay: ms(0), timingFunction: [0.4, 0, 0.2, 1] })),
      t('shadow', 'shadow', 'shadow', lit([{ color: { ...srgb(0, 0, 0), alpha: 0.2 }, offsetX: px(0), offsetY: px(2), blur: px(4), spread: px(0) }])),
      t('gradient', 'gradient', 'gradient', lit([{ color: srgb(1, 0, 0), position: 0 }, { color: srgb(0, 0, 1), position: 1 }])),
      t('type', 'body', 'typography', lit({ fontFamily: 'Inter', fontSize: px(16), fontWeight: 400, letterSpacing: px(0), lineHeight: 1.5 })),
      t('todo-dim', 'large', 'dimension'),
    ],
  })
}
