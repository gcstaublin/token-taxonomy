import { useEffect, useMemo, useState, type ReactNode } from 'react'
import { Radio, RadioGroup, Label } from 'react-aria-components'
import { exportTokens, renameList, renameListJson, type ExportOptions, type Issue, type Project, type Rename } from '../../core'
import { downloadText, slugFor } from '../files'
import { useProject } from '../store'
import { tokensLink } from '../tokens/TokensScreen'
import { Button } from '../ui/Button'
import { Checkbox } from '../ui/Checkbox'
import { CopyIcon, DownloadIcon } from '../ui/icons'
import styles from './ExportScreen.module.css'

const OPTIONS_KEY = 'token-taxonomy:export-options'
const DEFAULTS: ExportOptions = { structure: 'nested', includeToolData: true, rootTokens: false }

function loadOptions(): ExportOptions {
  try {
    return { ...DEFAULTS, ...JSON.parse(localStorage.getItem(OPTIONS_KEY) ?? '{}') }
  } catch {
    return DEFAULTS
  }
}

export function ExportScreen() {
  const { project, change } = useProject()
  const [options, setOptions] = useState<ExportOptions>(loadOptions)
  const [notice, setNotice] = useState<string>()
  useEffect(() => localStorage.setItem(OPTIONS_KEY, JSON.stringify(options)), [options])
  const set = (change: Partial<ExportOptions>) => setOptions((o) => ({ ...o, ...change }))

  const result = useMemo(() => exportTokens(project, options), [project, options])
  const { analysis } = result
  const json = useMemo(() => (result.ok ? JSON.stringify(result.json, null, 2) + '\n' : ''), [result])
  const renames = useMemo(() => renameList(project, analysis), [project, analysis])
  // Exporting records the current names, which empties the list above, so keep
  // what the last export in this visit renamed for downloading afterwards.
  const [exportedRenames, setExportedRenames] = useState<Rename[]>([])

  const blocks = analysis.issues.filter((i) => i.severity === 'block')
  const flagged = new Set(analysis.issues.filter((i) => i.severity === 'flag' && i.code !== 'placeholder').map((i) => i.tokenId)).size
  const hasPathConflict = blocks.some((i) => i.code === 'path-conflict')
  const fileName = `${slugFor(project)}.tokens.json`

  const recordExport = (what: string) => {
    if (!result.ok) return
    change('Record export', (p) => ({ ...p, lastExportedNames: result.exportedNames }))
    if (renames.length) setExportedRenames(renames)
    setNotice(what)
  }

  return (
    <div className={styles.screen}>
      <section className={styles.side} aria-label="Export options">
        <h2>Export tokens</h2>
        <RadioGroup value={options.structure} onChange={(v) => set({ structure: v as ExportOptions['structure'] })} className={styles.radios}>
          <Label className={styles.label}>Structure</Label>
          <Radio value="nested" className={styles.radio}>
            <span className={styles.dot} aria-hidden /> Nested groups
            <span className={styles.example}>{'{ "color": { "fill": { … } } }'}</span>
          </Radio>
          <Radio value="flat" className={styles.radio}>
            <span className={styles.dot} aria-hidden /> Flat names
            <span className={styles.example}>{'{ "color-fill-…": { … } }'}</span>
          </Radio>
        </RadioGroup>
        {options.structure === 'nested' && (
          <Checkbox isSelected={!!options.rootTokens} onChange={(v) => set({ rootTokens: v })}>
            Write a token that is also a group as <code>$root</code>
          </Checkbox>
        )}
        <div>
          <Checkbox isSelected={options.includeToolData} onChange={(v) => set({ includeToolData: v })}>
            Include this tool's data
          </Checkbox>
          <p className={styles.help}>
            Records each token's layer, words and status in <code>$extensions</code>, so the table can be rebuilt from the file. Turn off for a clean file.
          </p>
        </div>

        <div className={styles.status}>
          {result.ok ? (
            <p className={styles.ready}>
              <span className="sev sev-ok" aria-hidden /> Ready to export {analysis.tokens.size} tokens
            </p>
          ) : (
            <p className={styles.blockText}>
              <span className="sev sev-block" aria-hidden /> {blocks.length} problem{blocks.length === 1 ? '' : 's'} to fix first
            </p>
          )}
          {analysis.placeholderCount > 0 && (
            <p className={styles.placeholderText}>
              <span className="sev sev-placeholder" aria-hidden /> {analysis.placeholderCount} token{analysis.placeholderCount === 1 ? ' uses' : 's use'} a placeholder value.{' '}
              <a href={tokensLink(undefined, 'placeholders')}>Show them</a>
            </p>
          )}
          {flagged > 0 && (
            <p className={styles.flagText}>
              <span className="sev sev-flag" aria-hidden /> {flagged} token{flagged === 1 ? ' has' : 's have'} flags, which don't stop an export. <a href={tokensLink(undefined, 'attention')}>Show them</a>
            </p>
          )}
        </div>


        <div className={styles.actions}>
          <Button
            variant="primary"
            isDisabled={!result.ok}
            aria-label={`Download ${fileName}`}
            onPress={() => {
              downloadText(fileName, json)
              recordExport(`Downloaded ${fileName}`)
            }}
          >
            <DownloadIcon />
            Download
          </Button>
          <Button
            isDisabled={!result.ok}
            onPress={async () => {
              try {
                await navigator.clipboard.writeText(json)
                recordExport('Copied to the clipboard')
              } catch {
                setNotice("Couldn't copy. Select the JSON and copy it instead.")
              }
            }}
          >
            <CopyIcon />
            Copy JSON
          </Button>
        </div>
        {notice && (
          <p className={styles.notice} role="status">
            {notice}
          </p>
        )}

        {renames.length > 0 ? (
          <RenameList renames={renames} summary={`${renames.length} name${renames.length === 1 ? '' : 's'} changed since the last export.`} fileName={`${slugFor(project)}.renames.json`} />
        ) : (
          exportedRenames.length > 0 && (
            <RenameList
              renames={exportedRenames}
              summary={`Your last export renamed ${exportedRenames.length} token${exportedRenames.length === 1 ? '' : 's'}.`}
              fileName={`${slugFor(project)}.renames.json`}
            />
          )
        )}
      </section>

      <section className={styles.main} aria-label={result.ok ? 'Preview' : 'Problems'}>
        {result.ok ? (
          <div className={styles.preview}>
            <div className={styles.previewBar}>
              <span className={styles.fileName}>{fileName}</span>
              <span>{json.split('\n').length - 1} lines</span>
            </div>
            <pre className={styles.json} tabIndex={0} aria-label="Token JSON preview">
              <HighlightedJson json={json} />
            </pre>
          </div>
        ) : (
          <Problems project={project} issues={blocks} analysis={analysis} hasPathConflict={hasPathConflict} options={options} set={set} />
        )}
      </section>
    </div>
  )
}

/** Old and new names, for updating code and design files that use them. */
function RenameList(props: { renames: Rename[]; summary: string; fileName: string }) {
  return (
    <div className={styles.renames}>
      <p className={styles.muted}>{props.summary}</p>
      <details className={styles.renameDetails}>
        <summary>Show old and new names</summary>
        <ul className={styles.renameList}>
          {props.renames.map((r) => (
            <li key={r.tokenId}>
              <span className={styles.oldName}>{r.oldName}</span> <span aria-label="becomes">→</span> {r.newName}
            </li>
          ))}
        </ul>
      </details>
      <Button size="small" onPress={() => downloadText(props.fileName, renameListJson(props.renames))}>
        <DownloadIcon />
        Download rename list
      </Button>
      <p className={styles.renameHelp}>A JSON object from each old name to its new one.</p>
    </div>
  )
}

function Problems(props: {
  project: Project
  issues: Issue[]
  analysis: ReturnType<typeof exportTokens>['analysis']
  hasPathConflict: boolean
  options: ExportOptions
  set: (o: Partial<ExportOptions>) => void
}) {
  const { project, analysis } = props
  // One entry per token, in table order.
  const byToken = new Map<string, Issue[]>()
  for (const i of props.issues) byToken.set(i.tokenId, [...(byToken.get(i.tokenId) ?? []), i])
  const order = project.tokens.map((t) => t.id).filter((id) => byToken.has(id))

  return (
    <div className={styles.problems}>
      <h3>Fix these to export</h3>
      {props.hasPathConflict && (
        <div className={styles.callout}>
          <p>
            Some tokens are also groups, which nested JSON can't hold: <code>background-primary</code> next to <code>background-primary-hover</code>, for
            example. Add a word such as <code>idle</code> to the shorter name, or:
          </p>
          <div className={styles.actions}>
            <Button size="small" onPress={() => props.set({ rootTokens: true })}>
              Write them as $root
            </Button>
            <Button size="small" onPress={() => props.set({ structure: 'flat' })}>
              Export flat names
            </Button>
          </div>
        </div>
      )}
      <ul className={styles.problemList}>
        {order.map((id) => {
          const a = analysis.tokens.get(id)!
          const layer = project.layers.find((l) => l.id === a.token.layerId)
          return (
            <li key={id} className={styles.problem}>
              <div className={styles.problemHead}>
                <code>{a.name || '(no name)'}</code>
                <span className={styles.muted}>{layer?.name}</span>
                <a href={tokensLink(layer?.id, 'blocking')} className={styles.show}>
                  Show in table
                </a>
              </div>
              <ul className={styles.messages}>
                {byToken.get(id)!.map((i, n) => (
                  <li key={n}>{i.message}</li>
                ))}
              </ul>
            </li>
          )
        })}
      </ul>
    </div>
  )
}

const JSON_PARTS = /("(?:\\.|[^"\\])*")(\s*:)?|(-?\d+(?:\.\d+)?(?:[eE][+-]?\d+)?)|\b(true|false|null)\b/g

/** Colors keys, strings, numbers and literals. The text itself is unchanged, so selecting and copying still works. */
function HighlightedJson({ json }: { json: string }) {
  const parts = useMemo(() => {
    const out: ReactNode[] = []
    let last = 0
    for (const m of json.matchAll(JSON_PARTS)) {
      const i = m.index ?? 0
      if (i > last) out.push(json.slice(last, i))
      if (m[1] !== undefined) {
        const isKey = m[2] !== undefined
        const isRef = !isKey && /^"\{.*\}"$/.test(m[1])
        const isPlaceholder = isRef && m[1].startsWith('"{placeholder')
        out.push(
          <span key={i} className={isKey ? styles.jKey : isPlaceholder ? styles.jPlaceholder : isRef ? styles.jRef : styles.jString}>
            {m[1]}
          </span>,
        )
        if (isKey) out.push(m[2])
      } else if (m[3] !== undefined) {
        out.push(<span key={i} className={styles.jNumber}>{m[3]}</span>)
      } else {
        out.push(<span key={i} className={styles.jLiteral}>{m[4]}</span>)
      }
      last = i + m[0].length
    }
    out.push(json.slice(last))
    return out
  }, [json])
  return <>{parts}</>
}
