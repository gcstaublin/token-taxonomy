// What a taxonomy change would do to token names, worked out before applying it.
// Aliases refer to token IDs, so they follow a rename without any rewriting.

import { indexProject, tokenName } from './naming'
import type { Project, TokenId } from './types'

export type NameChange = { tokenId: TokenId; layerId: string; oldName: string; newName: string }
export type Duplicate = { name: string; tokenIds: TokenId[] }

export type RenamePreview = {
  /** Approved tokens whose name would change, in table order. Drafts are left out. */
  renames: NameChange[]
  /** Names the change would leave on more than one token, where at least one of them was renamed. */
  duplicates: Duplicate[]
}

export function previewRenames(before: Project, after: Project): RenamePreview {
  const beforeIndex = indexProject(before)
  const afterIndex = indexProject(after)
  const oldNames = new Map(before.tokens.map((t) => [t.id, tokenName(before, t, beforeIndex)]))

  const renames: NameChange[] = []
  const changed = new Set<TokenId>()
  const byName = new Map<string, TokenId[]>()
  for (const token of after.tokens) {
    const newName = tokenName(after, token, afterIndex)
    if (newName) byName.set(newName, [...(byName.get(newName) ?? []), token.id])
    const oldName = oldNames.get(token.id)
    if (oldName === undefined || oldName === newName) continue
    changed.add(token.id)
    if (token.status === 'approved') renames.push({ tokenId: token.id, layerId: token.layerId, oldName, newName })
  }

  const duplicates = [...byName]
    .filter(([, ids]) => ids.length > 1 && ids.some((id) => changed.has(id)))
    .map(([name, tokenIds]) => ({ name, tokenIds }))
  return { renames, duplicates }
}

/** The rename list as a file: a JSON object from each old name to its new name. */
export function renameListJson(renames: { oldName: string; newName: string }[]): string {
  return JSON.stringify(Object.fromEntries(renames.map((r) => [r.oldName, r.newName])), null, 2) + '\n'
}
