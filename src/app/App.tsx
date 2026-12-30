import { useEffect, useState } from 'react'
import { blankProject, PROJECT_FILE_EXTENSION, setProjectName } from '../core'
import { buildPreset, PRESETS } from '../core/presets'
import { exampleProject } from './example'
import { downloadProject, downloadText, pickProjectFile } from './files'
import { StoreProvider, useProject, useStore } from './store'
import { TaxonomyScreen } from './taxonomy/TaxonomyScreen'
import { TokensScreen } from './tokens/TokensScreen'
import { ExportScreen } from './export/ExportScreen'
import { Button } from './ui/Button'
import { InlineText } from './ui/InlineText'
import { MenuButton } from './ui/MenuButton'
import { ModalDialog } from './ui/ModalDialog'
import { useConfirm } from './ui/useConfirm'
import { ChevronDownIcon, Logo, RedoIcon, UndoIcon } from './ui/icons'
import { NameLine } from './ui/NameLine'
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
    <div className={styles.specimen}>
      <NameLine
        label="Example: color-fill-primary-bg-idle, built from category, property, variant, surface and state"
        parts={SPECIMEN.map(([word, column]) => ({ word, column }))}
      />
    </div>
  )
}

/** Shown when this browser holds a project this build can't open, such as one saved by a newer version. */
function UnreadableStoredNotice({ error, text }: { error: string; text: string }) {
  return (
    <div className={styles.storedNotice} role="status">
      <p className={styles.storedNoticeTitle}>The project saved in this browser couldn't be opened.</p>
      <p>{error}</p>
      <p>
        It's still saved here. Download it to keep a copy: starting or opening another project replaces it.
      </p>
      <div>
        <Button size="small" onPress={() => downloadText('saved-project' + PROJECT_FILE_EXTENSION, text)}>
          Download the saved project
        </Button>
      </div>
    </div>
  )
}

function StartScreen() {
  const { load, unreadableStored } = useStore()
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
          Name every token by rules you define.
        </h1>
        <p className={styles.lede}>Define your own naming taxonomy, name tokens with it, and export spec-valid token JSON.</p>
        <Specimen />
        {unreadableStored && <UnreadableStoredNotice {...unreadableStored} />}
        <div className={styles.startOptions}>
          <Button variant="primary" onPress={() => load(blankProject(), 'Start blank')}>
            Start blank
          </Button>
          <Button onPress={() => load(exampleProject(), 'Open example')}>Open the example</Button>
          <Button variant="quiet" onPress={open}>
            Open a project file…
          </Button>
        </div>
        <section className={styles.presets} aria-labelledby="presets-heading">
          <h2 id="presets-heading" className={styles.presetsHeading}>
            Or start from a preset
          </h2>
          <ul className={styles.presetList}>
            {PRESETS.map((preset) => (
              <li key={preset.id} className={styles.preset}>
                <div className={styles.presetText}>
                  <h3 className={styles.presetName}>{preset.name}</h3>
                  <p className={styles.presetSummary}>{preset.summary}</p>
                  <p className={styles.presetCredit}>
                    <a href={preset.credit.url} target="_blank" rel="noreferrer">
                      {preset.credit.text}
                    </a>
                  </p>
                </div>
                <Button onPress={() => load(buildPreset(preset), `Start from ${preset.name}`)} aria-label={`Start from ${preset.name}`}>
                  Use this preset
                </Button>
              </li>
            ))}
          </ul>
        </section>
        <p className={styles.note}>Your work is saved in this browser as you go. Save a project file to back it up or share it.</p>
      </div>
      {openDialog}
    </main>
  )
}

/** Shown once another tab has saved, so this tab stops saving rather than overwrite that work. */
function ChangedElsewhereBanner({ onDownload }: { onDownload: () => void }) {
  return (
    <div className={styles.elsewhereBanner} role="alert">
      <p>
        <strong>This project was changed in another tab.</strong> This tab has stopped saving, so it won't overwrite that
        work. Reload to get the latest version; changes made here since then will be lost unless you download this
        tab's copy first.
      </p>
      <div className={styles.elsewhereActions}>
        <Button size="small" onPress={onDownload}>
          Download this tab's copy
        </Button>
        <Button size="small" variant="primary" onPress={() => location.reload()}>
          Reload
        </Button>
      </div>
    </div>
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
  const { project, change, load, close, undo, redo, undoLabel, redoLabel, saveError, changedElsewhere } = useProject()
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
      message: changedElsewhere
        ? "This tab's copy hasn't been saved since another tab changed the project. Closing leaves that tab's project saved in this browser. Save a project file first if you want to keep this copy."
        : 'This clears it from this browser. Save a project file first if you want to keep it.',
      confirmLabel: 'Close project',
    })
    if (ok) close()
  }

  return (
    <div className={screen === 'tokens' ? `${styles.shell} ${styles.shellFixed}` : styles.shell}>
      <header className={styles.header}>
        <Logo />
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
            <UndoIcon />
            Undo
          </Button>
          <Button variant="quiet" size="small" onPress={redo} isDisabled={!redoLabel} aria-label={redoLabel ? `Redo ${redoLabel}` : 'Redo'}>
            <RedoIcon />
            Redo
          </Button>
          <span className={saveError || changedElsewhere ? styles.saveError : styles.saved} title={saveError}>
            <span className={`sev ${saveError || changedElsewhere ? 'sev-block' : 'sev-ok'}`} aria-hidden />
            {changedElsewhere ? 'Not saving: changed in another tab' : saveError ? 'Not saved in browser' : 'Saved in this browser'}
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
            Project
            <ChevronDownIcon />
          </MenuButton>
        </div>
      </header>
      {changedElsewhere && <ChangedElsewhereBanner onDownload={() => downloadProject(project)} />}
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
