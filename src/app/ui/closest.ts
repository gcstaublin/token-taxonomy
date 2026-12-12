/** Edit distance between two words: a rough closeness, so a likely typo's intended word comes first. */
export function distance(a: string, b: string) {
  const d = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array<number>(b.length).fill(0)])
  for (let j = 1; j <= b.length; j++) d[0]![j] = j
  for (let i = 1; i <= a.length; i++)
    for (let j = 1; j <= b.length; j++)
      d[i]![j] = Math.min(d[i - 1]![j]! + 1, d[i]![j - 1]! + 1, d[i - 1]![j - 1]! + (a[i - 1] === b[j - 1] ? 0 : 1))
  return d[a.length]![b.length]!
}

/** Words sorted closest first to some text. */
export function byCloseness<T extends { text: string }>(text: string, words: T[]): T[] {
  const t = text.toLowerCase()
  return [...words].sort((x, y) => distance(t, x.text.toLowerCase()) - distance(t, y.text.toLowerCase()))
}
