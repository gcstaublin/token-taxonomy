/**
 * The checked rows that are still on show. Returns the same set when nothing
 * drops out, so a state update with it changes nothing.
 */
export function keepShown(checked: ReadonlySet<string>, shown: ReadonlySet<string>): ReadonlySet<string> {
  for (const id of checked) if (!shown.has(id)) return new Set([...checked].filter((x) => shown.has(x)))
  return checked
}

/**
 * Check or uncheck one row, or with Shift the range from the anchor (the last
 * row toggled) to it. Without an anchor on show, Shift toggles just the row.
 */
export function toggleRows(
  checked: ReadonlySet<string>,
  rowIds: readonly string[],
  anchor: string | undefined,
  id: string,
  on: boolean,
  shift: boolean,
): Set<string> {
  const next = new Set(checked)
  const from = anchor ? rowIds.indexOf(anchor) : -1
  const to = rowIds.indexOf(id)
  const range = shift && from >= 0 && to >= 0 ? rowIds.slice(Math.min(from, to), Math.max(from, to) + 1) : [id]
  for (const r of range) on ? next.add(r) : next.delete(r)
  return next
}
