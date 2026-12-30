import type { Project, RenamePreview as Preview } from '../../core'
import shared from '../ui/shared.module.css'
import styles from './RenamePreview.module.css'

/** Old and new names for the approved tokens a taxonomy change would rename, plus any names it would duplicate. */
export function RenamePreview({ project, preview }: { project: Project; preview: Preview }) {
  const layerName = (id: string) => project.layers.find((l) => l.id === id)?.name ?? ''
  const showLayer = new Set(preview.renames.map((r) => r.layerId)).size > 1
  const n = preview.renames.length

  return (
    <div className={styles.preview}>
      <p className={styles.lede}>
        {n === 1 ? 'This approved token gets a new name' : `These ${n} approved tokens get new names`}. Aliases follow the rename; draft tokens aren't listed.
      </p>
      <div className={styles.listWrap}>
        <table className={styles.list}>
          <thead>
            <tr>
              {showLayer && <th>Layer</th>}
              <th>Old name</th>
              <th>
                <span className={shared.srOnly}>becomes</span>
              </th>
              <th>New name</th>
            </tr>
          </thead>
          <tbody>
            {preview.renames.map((r) => (
              <tr key={r.tokenId}>
                {showLayer && <td className={styles.layer}>{layerName(r.layerId)}</td>}
                <td className={styles.old}>{r.oldName}</td>
                <td className={styles.arrow} aria-hidden>
                  →
                </td>
                <td className={styles.new}>{r.newName || '(no name)'}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {preview.duplicates.length > 0 && (
        <div className={styles.duplicates} role="note">
          <p>
            <span className="sev sev-block" aria-hidden /> {preview.duplicates.length === 1 ? 'One name' : `${preview.duplicates.length} names`} would be shared by more
            than one token, which blocks export until you fix {preview.duplicates.length === 1 ? 'it' : 'them'}:
          </p>
          <ul>
            {preview.duplicates.map((d) => (
              <li key={d.name}>
                <code>{d.name}</code> <span className={styles.count}>{d.tokenIds.length} tokens</span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  )
}
