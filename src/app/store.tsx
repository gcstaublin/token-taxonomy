// Project state for the app: one immutable project with undo history,
// saved to this browser automatically.

import { createContext, useCallback, useContext, useEffect, useLayoutEffect, useMemo, useReducer, useRef, useState, type ReactNode } from 'react'
import { commit, createHistory, redo, redoLabel, undo, undoLabel, type History, type Project } from '../core'
import { rememberProject } from './errorReport'
import { nextWrite, readStoredProject, STORAGE_KEY, type StoredProject } from './storage'

/**
 * `closed` is set only by an explicit Close: that is the one time the saved
 * project is removed from storage. With no project because the saved one
 * couldn't be read, storage is left alone.
 *
 * `changedElsewhere` is set when another tab saves while this one has a
 * project open. From then on this tab writes nothing, so it can't overwrite
 * that tab's work, until it's reloaded.
 */
export type State = { history: History<Project> | null; closed: boolean; changedElsewhere: boolean }
export type Action =
  | { type: 'change'; label: string; fn: (p: Project) => Project }
  | { type: 'load'; project: Project; label: string }
  | { type: 'close' }
  | { type: 'undo' }
  | { type: 'redo' }
  | { type: 'changedElsewhere' }

export function reducer(state: State, action: Action): State {
  const h = state.history
  switch (action.type) {
    case 'load':
      // Opening a file or starting over can be undone like any other change.
      return { ...state, history: h ? commit(h, action.project, action.label) : createHistory(action.project), closed: false }
    case 'close':
      // What's saved now belongs to the other tab, so closing here leaves it,
      // and this tab, back on the start screen, may save again.
      if (state.changedElsewhere) return { history: null, closed: false, changedElsewhere: false }
      return { history: null, closed: true, changedElsewhere: false }
    case 'changedElsewhere':
      // With no project open there's no work here to protect. A Close here is
      // done with too: what's saved now is another tab's, and a later save from
      // this tab (say, when it's hidden) must not remove it.
      if (!h) return state.closed ? { ...state, closed: false } : state
      return state.changedElsewhere ? state : { ...state, changedElsewhere: true }
    case 'change':
      return h ? { ...state, history: commit(h, action.fn(h.present), action.label) } : state
    case 'undo':
      return h ? { ...state, history: undo(h) } : state
    case 'redo':
      return h ? { ...state, history: redo(h) } : state
  }
}

type Store = {
  project: Project | null
  /** Apply a change as one undoable step. */
  change: (label: string, fn: (p: Project) => Project) => void
  load: (project: Project, label: string) => void
  close: () => void
  undo: () => void
  redo: () => void
  undoLabel?: string
  redoLabel?: string
  saveError?: string
  /** Another tab saved a project, so this tab has stopped saving until it's reloaded. */
  changedElsewhere: boolean
  /** The project saved in this browser, when it couldn't be opened. It stays saved until another project replaces it. */
  unreadableStored?: { error: string; text: string }
}

const StoreContext = createContext<Store | null>(null)

export function StoreProvider({ children }: { children: ReactNode }) {
  const [stored, setStored] = useState<StoredProject>(() => readStoredProject(() => localStorage))
  const [state, dispatch] = useReducer(reducer, stored, (s): State => ({
    history: s.status === 'ok' ? createHistory(s.project) : null,
    closed: false,
    changedElsewhere: false,
  }))
  const [saveError, setSaveError] = useState<string | undefined>(undefined)

  // What storage holds, as far as this tab knows: what it last read or wrote,
  // or what another tab last wrote. Writing the same text again is skipped, so
  // merely opening a second tab doesn't tell the first one it changed.
  const lastSaved = useRef<string | null>(stored.status === 'none' ? null : stored.text)

  // Save shortly after each change, and forget the saved project only after Close.
  const project = state.history?.present ?? null
  const closed = state.closed
  const changedElsewhere = state.changedElsewhere

  // Write what this tab has now, if it should. Reads the latest state through a
  // ref, so it can run from a timer or a page event without going stale.
  const latest = useRef({ project, closed, changedElsewhere })
  useLayoutEffect(() => {
    latest.current = { project, closed, changedElsewhere }
  })
  const flush = useCallback(() => {
    const { project, closed, changedElsewhere } = latest.current
    if (changedElsewhere || (!project && !closed)) return
    try {
      const text = project ? JSON.stringify(project) : null
      const write = nextWrite({ text, lastSaved: lastSaved.current, closed, changedElsewhere })
      if (write === 'skip') return
      if (write === 'write') localStorage.setItem(STORAGE_KEY, text!)
      if (write === 'remove') localStorage.removeItem(STORAGE_KEY)
      lastSaved.current = text
      setSaveError(undefined)
    } catch (e) {
      setSaveError(e instanceof Error ? e.message : String(e))
    }
  }, [])

  // Edits wait a moment, so typing doesn't write on every key. Close removes the
  // saved project at once: a reload right after must not bring it back.
  useEffect(() => {
    if (changedElsewhere || (!project && !closed)) return
    if (!project && closed) return flush()
    const t = setTimeout(flush, 300)
    return () => clearTimeout(t)
  }, [project, closed, changedElsewhere, flush])

  // Closing or reloading the tab, or switching away, doesn't wait for the timer.
  useEffect(() => {
    const onHidden = () => {
      if (document.visibilityState === 'hidden') flush()
    }
    window.addEventListener('pagehide', flush)
    document.addEventListener('visibilitychange', onHidden)
    return () => {
      window.removeEventListener('pagehide', flush)
      document.removeEventListener('visibilitychange', onHidden)
    }
  }, [flush])

  // Effects run only after a render succeeds, so this holds the last good
  // project for the error screen to offer if a later render fails.
  useEffect(() => rememberProject(project), [project])

  // The browser fires this only in other tabs, when one of them changes storage.
  useEffect(() => {
    const onStorage = (e: StorageEvent) => {
      let area: Storage
      try {
        area = localStorage
      } catch {
        return
      }
      if (e.storageArea !== area || (e.key !== STORAGE_KEY && e.key !== null)) return
      lastSaved.current = e.key === null ? null : e.newValue
      dispatch({ type: 'changedElsewhere' })
      // The start screen's note about an unreadable saved project may no longer hold.
      setStored((s) => (s.status === 'unreadable' ? readStoredProject(() => area) : s))
    }
    window.addEventListener('storage', onStorage)
    return () => window.removeEventListener('storage', onStorage)
  }, [])

  const change = useCallback((label: string, fn: (p: Project) => Project) => dispatch({ type: 'change', label, fn }), [])
  const store = useMemo<Store>(
    () => ({
      project,
      change,
      load: (p, label) => dispatch({ type: 'load', project: p, label }),
      close: () => dispatch({ type: 'close' }),
      undo: () => dispatch({ type: 'undo' }),
      redo: () => dispatch({ type: 'redo' }),
      undoLabel: state.history ? undoLabel(state.history) : undefined,
      redoLabel: state.history ? redoLabel(state.history) : undefined,
      saveError,
      changedElsewhere,
      unreadableStored: stored.status === 'unreadable' && !project && !closed ? { error: stored.error, text: stored.text } : undefined,
    }),
    [project, change, state.history, saveError, changedElsewhere, stored, closed],
  )

  // Cmd/Ctrl+Z and Shift+Cmd/Ctrl+Z (or Ctrl+Y), except while typing in a field,
  // where the browser's own text undo applies, and while a modal is open: its
  // preview (renames, duplicates, a paste) was worked out from the project as it
  // was, and the Undo and Redo buttons are behind it anyway.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const mod = e.metaKey || e.ctrlKey
      if (!mod) return
      const t = e.target as HTMLElement
      if (t.closest('input, textarea, [contenteditable=true]')) return
      if (document.querySelector('[data-modal]')) return
      const key = e.key.toLowerCase()
      if (key === 'z' && !e.shiftKey) dispatch({ type: 'undo' })
      else if ((key === 'z' && e.shiftKey) || key === 'y') dispatch({ type: 'redo' })
      else return
      e.preventDefault()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  return <StoreContext.Provider value={store}>{children}</StoreContext.Provider>
}

export function useStore(): Store {
  const s = useContext(StoreContext)
  if (!s) throw new Error('useStore outside StoreProvider')
  return s
}

/** For screens that only render with a project open. */
export function useProject() {
  const s = useStore()
  if (!s.project) throw new Error('No project open')
  return { ...s, project: s.project }
}
