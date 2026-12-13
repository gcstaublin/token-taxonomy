// Shown in place of the app when rendering throws, instead of a blank page.
// It uses plain elements and its own styles only: nothing from the store, the
// UI kit or storage reads that could fail the same way.

import { Component, useEffect, useMemo, useRef, useState, type ErrorInfo, type ReactNode } from 'react'
import { PROJECT_FILE_EXTENSION, serializeProject } from '../core'
import { errorDetails, explainError, rememberedProject } from './errorReport'
import { downloadText, fileNameFor } from './files'
import { STORAGE_KEY } from './storage'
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
  // What had focus is gone with the app, so start keyboard and screen reader users
  // here. A frame later, so focus handling in the app being torn down can't undo it.
  const heading = useRef<HTMLHeadingElement>(null)
  useEffect(() => {
    const f = requestAnimationFrame(() => heading.current?.focus())
    return () => cancelAnimationFrame(f)
  }, [])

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
        <details className={styles.more} open={copied === 'failed' || undefined}>
          <summary>Error details</summary>
          <pre className={styles.pre}>{details}</pre>
        </details>
      </div>
    </main>
  )
}
