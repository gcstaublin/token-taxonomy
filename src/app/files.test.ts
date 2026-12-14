import { afterEach, describe, expect, it, vi } from 'vitest'
import { blankProject, serializeProject } from '../core'
import { pickProjectFile } from './files'

/** A file input that "chooses" this file as soon as it's clicked. */
function chooseFile(file: { text: () => Promise<string> }) {
  const input: Record<string, unknown> = {}
  input.click = () => (input.onchange as () => void)()
  input.files = [file]
  vi.stubGlobal('document', { createElement: () => input })
}

afterEach(() => vi.unstubAllGlobals())

describe('pickProjectFile', () => {
  it('reads the chosen file', async () => {
    const p = blankProject()
    chooseFile({ text: async () => serializeProject(p) })
    expect(await pickProjectFile()).toMatchObject({ ok: true, project: { name: p.name } })
  })

  it("says so when the file can't be read, instead of never settling", async () => {
    chooseFile({ text: () => Promise.reject(new DOMException('gone', 'NotReadableError')) })
    expect(await pickProjectFile()).toEqual({ ok: false, error: "Couldn't read the file. It may have been moved, or be on a drive that's no longer connected." })
  })
})
