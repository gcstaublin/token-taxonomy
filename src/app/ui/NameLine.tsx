// A token name set word by word: each word in its own block, labelled with the
// column it came from. Read-only. Used by the Tokens name bar and the start screen.

import styles from './NameLine.module.css'

export type NamePart = {
  /** The word, or undefined for an empty slot. */
  word?: string
  column: string
  /** Set when the word isn't in the column's taxonomy. */
  flagged?: boolean
}

export function NameLine({ parts, label }: { parts: NamePart[]; label?: string }) {
  return (
    <ol className={styles.line} aria-label={label}>
      {parts.map((p, i) => (
        <li key={i} className={[styles.block, !p.word && styles.empty].filter(Boolean).join(' ')}>
          <span className={styles.word}>{p.word ?? '​'}</span>
          <span className={styles.column}>
            {p.column}
            {p.flagged && (
              <span className={styles.flag}>
                <span className="sev sev-flag" aria-hidden />
                not in taxonomy
              </span>
            )}
          </span>
        </li>
      ))}
    </ol>
  )
}
