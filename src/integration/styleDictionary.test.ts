// Runs real exports through Style Dictionary 5, to check the files we write
// work in the tool most people will feed them to.
import { describe, expect, it } from 'vitest'
import StyleDictionary from 'style-dictionary'
import { exportTokens, type ExportOptions } from '../core'
import { allTypesProject } from './allTypes'
import { gradientTransform } from './gradientTransform'

async function css(options: Partial<ExportOptions>, { refs = false, namespace = '', gradients = false } = {}) {
  const r = exportTokens({ ...allTypesProject(), ...(namespace ? { namespace } : {}) }, options)
  if (!r.ok) throw new Error(JSON.stringify(r.analysis.issues.filter((i) => i.severity === 'block')))
  const sd = new StyleDictionary({
    tokens: r.json as never,
    log: { verbosity: 'silent', warnings: 'disabled' },
    hooks: { transforms: { [gradientTransform.name]: gradientTransform } },
    platforms: {
      css: {
        transformGroup: gradients ? undefined : 'css',
        transforms: gradients ? [...StyleDictionary.hooks.transformGroups.css!, gradientTransform.name] : undefined,
        files: [{ destination: 'vars.css', format: 'css/variables', options: { outputReferences: refs } }],
      },
    },
  })
  const [file] = await sd.formatPlatform('css')
  return String(file!.output)
}

describe('Style Dictionary 5', () => {
  it('reads every type from a nested export', async () => {
    const out = await css({ includeToolData: true, rootTokens: true })
    expect(out).toContain('--color-orange-100: #3366ff;')
    expect(out).toContain('--color-orange-200: rgba(51, 102, 255, 0.5);')
    expect(out).toContain('--space-small: 4px;')
    expect(out).toContain('--space-medium: 1.5rem;')
    expect(out).toContain('--space-family: Inter, sans-serif;')
    expect(out).toContain('--space-duration: 0.2s;')
    expect(out).toContain('--space-ease: cubic-bezier(0.4, 0, 0.2, 1);')
    expect(out).toContain('--space-border: 1px solid #3366ff;')
    expect(out).toContain('--space-shadow: 0px 2px 4px 0px rgb(0% 0% 0% / 0.2);')
    expect(out).toContain('--space-body: 400 16px/1.5 Inter;')
  })

  it('resolves aliases, $root tokens and placeholders', async () => {
    const out = await css({ includeToolData: false, rootTokens: true })
    expect(out).toContain('--color-fill-primary-idle: #3366ff;')
    expect(out).toContain('--color-fill-secondary: #ff0000;') // the $root token
    expect(out).toContain('--color-fill-secondary-hover: #ff0000;')
    expect(out).toContain('--color-fill-primary-hover: #ff00ff;') // placeholder magenta
    expect(out).toContain('--space-large: 0px;')
  })

  it('keeps references as CSS variables, with flat names and a namespace', async () => {
    const out = await css({ structure: 'flat', includeToolData: true }, { refs: true, namespace: 'ds' })
    expect(out).toContain('--ds-color-fill-primary-idle: var(--ds-color-orange-100);')
    expect(out).toContain('--ds-space-border: 1px solid var(--ds-color-orange-100);')
    expect(out).toContain('--ds-color-fill-primary-hover: var(--placeholder-color);')
  })

  it('needs a custom transform for gradients', async () => {
    expect(await css({ includeToolData: false, rootTokens: true })).toContain('--space-gradient: [object Object],[object Object];')
    expect(await css({ includeToolData: false, rootTokens: true }, { gradients: true })).toContain(
      '--space-gradient: linear-gradient(90deg, #ff0000 0%, #0000ff 100%);',
    )
  })
})
