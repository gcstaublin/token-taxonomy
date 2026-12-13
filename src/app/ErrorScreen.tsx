// Shown in place of the app when rendering throws, instead of a blank page.
// It uses plain elements and its own styles only: nothing from the store, the
// UI kit or storage reads that could fail the same way.

import { Component, useEffect, useMemo, useRef, useState, type ErrorInfo, type ReactNode } from 'react'
import { PROJECT_FILE_EXTENSION, serializeProject } from '../core'
import { errorDetails, explainError, rememberedProject } from './errorReport'
import { downloadText, fileNameFor } from './files'
import { removeStoredProject, STORAGE_KEY, storedText } from './storage'
import styles from './ErrorScreen.module.css'

type State = { error: unknown; componentStack?: string | null } | null

export class ErrorBoundary extends Component<{ children: ReactNode }, { failed: State }> {
  state = { failed: null as State }

  static getDerivedStateFromError(error: unknown) {
    return { failed: { error } }
  }

  componentDidCatch(error: unknown, info: ErrorInfo) {
    this.setState({ failed: { error, componentStack: info.componentStack } })
  }

  render() {
    const failed = this.state.failed
    return failed ? <ErrorScreen error={failed.error} componentStack={failed.componentStack} /> : this.props.children
  }
}

/** The project to offer for download: this tab's last good copy, else what's saved in this browser. */
function recoverable(): { fileName: string; text: string } | null {
  const project = rememberedProject()
  if (project) {
    try {
      return { fileName: fileNameFor(project), text: serializeProject(project) }
    } catch {
      // Fall back to the saved copy.
    }
  }
  try {
    const text = localStorage.getItem(STORAGE_KEY)
    if (text) return { fileName: 'saved-project' + PROJECT_FILE_EXTENSION, text }
  } catch {
    // Storage is blocked: nothing to offer.
  }
  return null
}

function copyBySelecting(text: string): boolean {
  const area = document.createElement('textarea')
  area.value = text
  area.setAttribute('readonly', '')
  area.style.position = 'fixed'
  area.style.opacity = '0'
  document.body.appendChild(area)
  area.select()
  try {
    return document.execCommand('copy')
  } catch {
    return false
  } finally {
    area.remove()
  }
}

export function ErrorScreen({ error, componentStack }: { error: unknown; componentStack?: string | null }) {
  const { title, detail } = explainError(error)
  const [project] = useState(recoverable)
  // The component stack arrives a render later, from componentDidCatch.
  const [time] = useState(() => new Date())
  const details = useMemo(
    () => errorDetails(error, { componentStack, url: location.href, userAgent: navigator.userAgent, time }),
    [error, componentStack, time],
  )
  const [copied, setCopied] = useState<'yes' | 'failed' | null>(null)
  // What Remove would delete. It can differ from `project` (this tab's copy), for
  // example after another tab saved, so the confirm step offers this exact text.
  const [saved] = useState(() => storedText(() => localStorage))
  const [savedDownloaded, setSavedDownloaded] = useState(false)
  const [clearing, setClearing] = useState<'ask' | 'failed' | null>(null)
  // The button pressed goes away as the step changes, so focus follows: to Cancel,
  // the safe choice, and back to the first button after Cancel.
  const [cancelled, setCancelled] = useState(false)
  const clearButton = useRef<HTMLButtonElement>(null)
  const cancelButton = useRef<HTMLButtonElement>(null)
  const failedMessage = useRef<HTMLParagraphElement>(null)
  useEffect(() => {
    const target = clearing === 'ask' ? cancelButton : clearing === 'failed' ? failedMessage : clearing === null && cancelled ? clearButton : null
    if (!target) return
    const f = requestAnimationFrame(() => target.current?.focus())
    return () => cancelAnimationFrame(f)
  }, [clearing, cancelled])
  // What had focus is gone with the app, so start keyboard and screen reader users
  // here. A frame later, so focus handling in the app being torn down can't undo it.
  const heading = useRef<HTMLHeadingElement>(null)
  useEffect(() => {
    const f = requestAnimationFrame(() => heading.current?.focus())
    return () => cancelAnimationFrame(f)
  }, [])

  const downloadSaved = () => {
    if (!saved) return
    downloadText('saved-project' + PROJECT_FILE_EXTENSION, saved)
    setSavedDownloaded(true)
  }
  const clearAndReload = () => {
    if (removeStoredProject(() => localStorage)) location.reload()
    else setClearing('failed')
  }

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(details)
      setCopied('yes')
    } catch {
      // Some browsers refuse the clipboard API here; the older copy command may still work.
      setCopied(copyBySelecting(details) ? 'yes' : 'failed')
    }
  }

  return (
    <main className={styles.screen}>
      <div className={styles.inner}>
        <h1 className={styles.title} ref={heading} tabIndex={-1}>
          {title}
        </h1>
        <p className={styles.detail}>{detail}</p>
        {project && (
          <p className={styles.note}>
            Download your project before reloading, so you have a copy if the problem happens again.
          </p>
        )}
        <div className={styles.actions}>
          {project && (
            <button type="button" className={`${styles.button} ${styles.primary}`} onClick={() => downloadText(project.fileName, project.text)}>
              Download your project
            </button>
          )}
          <button type="button" className={`${styles.button} ${project ? '' : styles.primary}`} onClick={() => location.reload()}>
            Reload
          </button>
          <button type="button" className={styles.button} onClick={copy}>
            Copy error details
          </button>
          <span className={styles.status} role="status">
            {copied === 'yes' ? 'Copied.' : copied === 'failed' ? "Couldn't copy. Select the details below instead." : ''}
          </span>
        </div>
        {saved && (
          <div className={styles.escape}>
            {clearing === null ? (
              <>
                <p className={styles.note}>If reloading brings this back, the project saved in this browser may be the cause.</p>
                <div>
                  <button type="button" className={styles.button} ref={clearButton} onClick={() => setClearing('ask')}>
                    Remove the saved project and reload…
                  </button>
                </div>
              </>
            ) : clearing === 'ask' ? (
              <>
                <p className={styles.warning}>
                  This deletes the project saved in this browser and can't be undone. The app reloads to its start screen.
                  {!savedDownloaded && " You haven't downloaded it yet."}
                </p>
                <div className={styles.actions}>
                  <button type="button" className={styles.button} onClick={downloadSaved}>
                    Download the saved project
                  </button>
                  <button type="button" className={`${styles.button} ${styles.danger}`} onClick={clearAndReload}>
                    Remove and reload
                  </button>
                  <button
                    type="button"
                    className={styles.button}
                    ref={cancelButton}
                    onClick={() => {
                      setClearing(null)
                      setCancelled(true)
                    }}
                  >
                    Cancel
                  </button>
                </div>
              </>
            ) : (
              <p className={styles.warning} role="alert" ref={failedMessage} tabIndex={-1}>
                Couldn't remove the saved project: this browser is blocking or refusing storage for this site.
              </p>
            )}
          </div>
        )}
        <details className={styles.more} open={copied === 'failed' || undefined}>
          <summary>Error details</summary>
          <pre className={styles.pre}>{details}</pre>
        </details>
      </div>
    </main>
  )
}
