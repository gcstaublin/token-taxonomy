// A token name set word by word: each word in its own block, labelled with the
// column it came from. Read-only. Used by the Tokens name bar and the start screen.

import styles from './NameLine.module.css'

export type NamePart = {
  /** The word, or undefined for an empty slot. */
  word?: string
  column: string
  /** Why the word is flagged, in a few words, such as "not in taxonomy". */
  flag?: string
}

export function NameLine({ parts, label, className }: { parts: NamePart[]; label?: string; className?: string }) {
  return (
    <ol className={[styles.line, className].filter(Boolean).join(' ')} aria-label={label}>
      {parts.map((p, i) => (
        <li key={i} className={[styles.block, !p.word && styles.empty].filter(Boolean).join(' ')}>
          <span className={styles.word}>{p.word || '​'}</span>
          <span className={styles.column}>
            {p.column}
            {p.flag && (
              <span className={styles.flag}>
                <span className="sev sev-flag" aria-hidden />
                {p.flag}
              </span>
            )}
          </span>
        </li>
      ))}
    </ol>
  )
}
