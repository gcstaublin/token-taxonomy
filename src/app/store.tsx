// Project state for the app: one immutable project with undo history,
// saved to this browser automatically.

import { createContext, useCallback, useContext, useEffect, useMemo, useReducer, useState, type ReactNode } from 'react'
import { commit, createHistory, parseProject, redo, redoLabel, undo, undoLabel, type History, type Project } from '../core'

const STORAGE_KEY = 'token-taxonomy:project'

type State = { history: History<Project> | null }
type Action =
  | { type: 'change'; label: string; fn: (p: Project) => Project }
  | { type: 'load'; project: Project; label: string }
  | { type: 'close' }
  | { type: 'undo' }
  | { type: 'redo' }

function reducer(state: State, action: Action): State {
  const h = state.history
  switch (action.type) {
    case 'load':
      // Opening a file or starting over can be undone like any other change.
      return { history: h ? commit(h, action.project, action.label) : createHistory(action.project) }
    case 'close':
      return { history: null }
    case 'change':
      return h ? { history: commit(h, action.fn(h.present), action.label) } : state
    case 'undo':
      return h ? { history: undo(h) } : state
    case 'redo':
      return h ? { history: redo(h) } : state
  }
}

export function loadStoredProject(): Project | null {
  try {
    const text = localStorage.getItem(STORAGE_KEY)
    if (!text) return null
    const r = parseProject(text)
    return r.ok ? r.project : null
  } catch {
    return null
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
}

const StoreContext = createContext<Store | null>(null)

export function StoreProvider({ children }: { children: ReactNode }) {
  const [state, dispatch] = useReducer(reducer, undefined, () => {
    const stored = loadStoredProject()
    return { history: stored ? createHistory(stored) : null }
  })
  const [saveError, setSaveError] = useState<string | undefined>(undefined)

  // Save shortly after each change.
  const project = state.history?.present ?? null
  useEffect(() => {
    const t = setTimeout(() => {
      try {
        if (project) localStorage.setItem(STORAGE_KEY, JSON.stringify(project))
        else localStorage.removeItem(STORAGE_KEY)
        setSaveError(undefined)
      } catch (e) {
        setSaveError(e instanceof Error ? e.message : String(e))
      }
    }, 300)
    return () => clearTimeout(t)
  }, [project])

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
    }),
    [project, change, state.history, saveError],
  )

  // Cmd/Ctrl+Z and Shift+Cmd/Ctrl+Z (or Ctrl+Y), except while typing in a field,
  // where the browser's own text undo applies.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const mod = e.metaKey || e.ctrlKey
      if (!mod) return
      const t = e.target as HTMLElement
      if (t.closest('input, textarea, [contenteditable=true]')) return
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
