import { useEffect, useState } from 'react'
import { blankProject, setProjectName } from '../core'
import { exampleProject } from './example'
import { downloadProject, pickProjectFile } from './files'
import { StoreProvider, useProject, useStore } from './store'
import { TaxonomyScreen } from './taxonomy/TaxonomyScreen'
import { TokensScreen } from './tokens/TokensScreen'
import { ExportScreen } from './export/ExportScreen'
import { Button, InlineText, MenuButton, ModalDialog, useConfirm } from './ui/ui'
import styles from './App.module.css'

export function App() {
  return (
    <StoreProvider>
      <Root />
    </StoreProvider>
  )
}

function useOpenFile() {
  const { load } = useStore()
  const [error, setError] = useState<string>()
  const open = async () => {
    const r = await pickProjectFile()
    if (!r) return
    if (r.ok) load(r.project, 'Open project file')
    else setError(r.error)
  }
  const dialog = (
    <ModalDialog isOpen={!!error} onClose={() => setError(undefined)} title="Couldn't open that file">
      <p>{error}</p>
      <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
        <Button onPress={() => setError(undefined)} autoFocus>
          OK
        </Button>
      </div>
    </ModalDialog>
  )
  return [open, dialog] as const
}

function Root() {
  const { project } = useStore()
  return project ? <Shell /> : <StartScreen />
}

function StartScreen() {
  const { load } = useStore()
  const [open, openDialog] = useOpenFile()
  return (
    <main className={styles.start}>
      <h1>Token taxonomy</h1>
      <p className={styles.lede}>Define your own naming taxonomy, name tokens with it, and export spec-valid token JSON.</p>
      <div className={styles.startOptions}>
        <Button variant="primary" onPress={() => load(blankProject(), 'Start blank')}>
          Start blank
        </Button>
        <Button onPress={() => load(exampleProject(), 'Open example')}>Open the example</Button>
        <Button onPress={open}>Open a project file…</Button>
      </div>
      <p className={styles.note}>Your work is saved in this browser as you go. Save a project file to back it up or share it.</p>
      {openDialog}
    </main>
  )
}

type Screen = 'tokens' | 'taxonomy' | 'export'
const SCREENS: { id: Screen; label: string }[] = [
  { id: 'tokens', label: 'Tokens' },
  { id: 'taxonomy', label: 'Taxonomy' },
  { id: 'export', label: 'Export' },
]
/** Screens live in the hash, with optional settings after it: #tokens?layer=…&filter=blocking */
function routeFromHash(): { screen: Screen; params: string } {
  const [name = '', params = ''] = location.hash.slice(1).split('?')
  const screen = SCREENS.some((s) => s.id === name) ? (name as Screen) : 'tokens'
  return { screen, params }
}

function Shell() {
  const { project, change, load, close, undo, redo, undoLabel, redoLabel, saveError } = useProject()
  const [route, setRoute] = useState(routeFromHash)
  const screen = route.screen
  const [open, openDialog] = useOpenFile()
  const [confirm, confirmDialog] = useConfirm()

  useEffect(() => {
    const onHash = () => setRoute(routeFromHash())
    window.addEventListener('hashchange', onHash)
    return () => window.removeEventListener('hashchange', onHash)
  }, [])
  const go = (s: Screen) => {
    location.hash = s
    setRoute({ screen: s, params: '' })
  }

  const startOver = async () => {
    const ok = await confirm({
      title: 'Close this project?',
      message: 'This clears it from this browser. Save a project file first if you want to keep it.',
      confirmLabel: 'Close project',
    })
    if (ok) close()
  }

  return (
    <div className={styles.shell}>
      <header className={styles.header}>
        <InlineText
          label="Project name"
          value={project.name}
          onCommit={(name) => change('Rename project', (p) => setProjectName(p, name))}
          validate={(v) => (v ? undefined : 'Give the project a name')}
          className={styles.projectName}
        />
        <nav className={styles.nav} aria-label="Screens">
          {SCREENS.map(({ id: s, label }) => (
            <a
              key={s}
              href={`#${s}`}
              aria-current={screen === s ? 'page' : undefined}
              className={styles.navLink}
              onClick={(e) => {
                e.preventDefault()
                go(s)
              }}
            >
              {label}
            </a>
          ))}
        </nav>
        <div className={styles.headerActions}>
          <Button variant="quiet" size="small" onPress={undo} isDisabled={!undoLabel} aria-label={undoLabel ? `Undo ${undoLabel}` : 'Undo'}>
            ↶ Undo
          </Button>
          <Button variant="quiet" size="small" onPress={redo} isDisabled={!redoLabel} aria-label={redoLabel ? `Redo ${redoLabel}` : 'Redo'}>
            ↷ Redo
          </Button>
          <span className={saveError ? styles.saveError : styles.saved} title={saveError}>
            {saveError ? 'Not saved in browser' : 'Saved in this browser'}
          </span>
          <MenuButton
            label="Project"
            variant="default"
            size="small"
            items={[
              { id: 'save', label: 'Save project file', onAction: () => downloadProject(project) },
              { id: 'open', label: 'Open project file…', onAction: open },
              { id: 'example', label: 'Open the example', onAction: () => load(exampleProject(), 'Open example') },
              { id: 'close', label: 'Close project…', onAction: startOver },
            ]}
          >
            Project ▾
          </MenuButton>
        </div>
      </header>
      <main className={styles.main}>
        {screen === 'tokens' && <TokensScreen key={route.params} params={route.params} />}
        {screen === 'taxonomy' && <TaxonomyScreen />}
        {screen === 'export' && <ExportScreen />}
      </main>
      {openDialog}
      {confirmDialog}
    </div>
  )
}
