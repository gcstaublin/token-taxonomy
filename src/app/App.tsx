import { Fragment, useEffect, useState } from 'react'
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

/** The mark: a token's braces around a three-step ramp, a value inside a scale. */
function Logo({ size = 22 }: { size?: number }) {
  return (
    <svg className={styles.logo} width={size} height={size} viewBox="0 0 24 24" aria-hidden>
      <g fill="none" stroke="var(--color-text-muted)" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
        <path d="M7.5 3.5C5.9 3.5 5.3 4.3 5.3 5.8v3.4c0 1.4-.7 2.6-2.3 2.8 1.6.2 2.3 1.4 2.3 2.8v3.4c0 1.5.6 2.3 2.2 2.3" />
        <path d="M16.5 3.5c1.6 0 2.2.8 2.2 2.3v3.4c0 1.4.7 2.6 2.3 2.8-1.6.2-2.3 1.4-2.3 2.8v3.4c0 1.5-.6 2.3-2.2 2.3" />
      </g>
      <rect x="8.9" y="6.2" width="6.2" height="3.2" rx="1.1" fill="var(--color-fill-accent)" />
      <rect x="8.9" y="10.4" width="6.2" height="3.2" rx="1.1" fill="var(--color-fill-accent)" opacity="0.6" />
      <rect x="8.9" y="14.6" width="6.2" height="3.2" rx="1.1" fill="var(--color-fill-accent)" opacity="0.3" />
    </svg>
  )
}

/** The start screen's picture: one token name, split into the columns that build it. */
const SPECIMEN = [
  ['color', 'category'],
  ['fill', 'property'],
  ['primary', 'variant'],
  ['bg', 'surface'],
  ['idle', 'state'],
] as const
function Specimen() {
  return (
    <div className={styles.specimen} aria-label="Example: color-fill-primary-bg-idle, built from category, property, variant, surface and state">
      {SPECIMEN.map(([word, column], i) => (
        <Fragment key={column}>
          {i > 0 && (
            <span className={styles.segmentSep} style={{ animationDelay: `${i * 70 - 35}ms` }} aria-hidden>
              -
            </span>
          )}
          <span className={styles.segment} style={{ animationDelay: `${i * 70}ms` }} aria-hidden>
            <span className={styles.segmentWord}>{word}</span>
            <span className={styles.segmentColumn}>{column}</span>
          </span>
        </Fragment>
      ))}
    </div>
  )
}

function StartScreen() {
  const { load } = useStore()
  const [open, openDialog] = useOpenFile()
  return (
    <main className={styles.start}>
      <div className={styles.startInner}>
        <div className={styles.brand}>
          <Logo size={30} />
          <span>Token taxonomy</span>
          <span className={styles.badge}>DTCG 2025.10</span>
        </div>
        <h1 className={styles.headline}>
          Name every token
          <br />
          <span className={styles.headlineDim}>by rules you define.</span>
        </h1>
        <p className={styles.lede}>Define your own naming taxonomy, name tokens with it, and export spec-valid token JSON.</p>
        <Specimen />
        <div className={styles.startOptions}>
          <Button variant="primary" onPress={() => load(blankProject(), 'Start blank')}>
            Start blank
          </Button>
          <Button onPress={() => load(exampleProject(), 'Open example')}>Open the example</Button>
          <Button variant="quiet" onPress={open}>
            Open a project file…
          </Button>
        </div>
        <p className={styles.note}>Your work is saved in this browser as you go. Save a project file to back it up or share it.</p>
      </div>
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
        <Logo />
        <span className={styles.slash} aria-hidden>/</span>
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
            <span className={`sev ${saveError ? 'sev-block' : 'sev-ok'}`} aria-hidden />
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
