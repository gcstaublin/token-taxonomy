// Undo and redo as snapshots. Projects are immutable, so a snapshot is just
// a reference and costs nothing to keep.

export type History<T> = {
  past: { state: T; label: string }[]
  present: T
  /** What the last change was called, for "Undo rename word". */
  presentLabel: string
  future: { state: T; label: string }[]
}

export const HISTORY_LIMIT = 200

export function createHistory<T>(present: T): History<T> {
  return { past: [], present, presentLabel: '', future: [] }
}

export function commit<T>(h: History<T>, next: T, label: string): History<T> {
  if (next === h.present) return h
  const past = [...h.past, { state: h.present, label: h.presentLabel }].slice(-HISTORY_LIMIT)
  return { past, present: next, presentLabel: label, future: [] }
}

export function undo<T>(h: History<T>): History<T> {
  const prev = h.past[h.past.length - 1]
  if (!prev) return h
  return {
    past: h.past.slice(0, -1),
    present: prev.state,
    presentLabel: prev.label,
    future: [{ state: h.present, label: h.presentLabel }, ...h.future],
  }
}

export function redo<T>(h: History<T>): History<T> {
  const next = h.future[0]
  if (!next) return h
  return {
    past: [...h.past, { state: h.present, label: h.presentLabel }],
    present: next.state,
    presentLabel: next.label,
    future: h.future.slice(1),
  }
}

export const undoLabel = <T>(h: History<T>) => (h.past.length ? h.presentLabel : undefined)
export const redoLabel = <T>(h: History<T>) => h.future[0]?.label
