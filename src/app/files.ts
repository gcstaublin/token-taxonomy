import { parseProject, PROJECT_FILE_EXTENSION, serializeProject, type ParseResult, type Project } from '../core'

export function fileNameFor(project: Project) {
  const slug = project.name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'taxonomy'
  return slug + PROJECT_FILE_EXTENSION
}

export function slugFor(project: Project) {
  return project.name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'tokens'
}

export function downloadText(fileName: string, text: string) {
  const blob = new Blob([text], { type: 'application/json' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = fileName
  a.click()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}

export function downloadProject(project: Project) {
  downloadText(fileNameFor(project), serializeProject(project))
}

/** Ask for a project file and read it. Resolves to undefined if the person cancels. */
export function pickProjectFile(): Promise<ParseResult | undefined> {
  return new Promise((resolve) => {
    const input = document.createElement('input')
    input.type = 'file'
    input.accept = '.json,application/json'
    input.onchange = async () => {
      const file = input.files?.[0]
      if (!file) return resolve(undefined)
      let text: string
      try {
        text = await file.text()
      } catch {
        // For example a file on a network drive that has gone away.
        return resolve({ ok: false, error: "Couldn't read the file. It may have been moved, or be on a drive that's no longer connected." })
      }
      resolve(parseProject(text))
    }
    input.oncancel = () => resolve(undefined)
    input.click()
  })
}
