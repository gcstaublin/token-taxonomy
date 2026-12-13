/**
 * The checked rows that are still on show. Returns the same set when nothing
 * drops out, so a state update with it changes nothing.
 */
export function keepShown(checked: ReadonlySet<string>, shown: ReadonlySet<string>): ReadonlySet<string> {
  for (const id of checked) if (!shown.has(id)) return new Set([...checked].filter((x) => shown.has(x)))
  return checked
}
