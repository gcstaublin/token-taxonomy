// Repeat a set of rows with one word swapped: the blue ramp as red, orange and
// green in one go. A preview shows the names the copies will get, and which of
// them clash with names already taken.

import { useMemo, useState } from 'react'
import { Input, Label, Radio, RadioGroup, TextField } from 'react-aria-components'
import { analyze, cellText, duplicateTokensAs, indexProject, referencedIds, wordsForLayer, type DuplicateAs, type Layer, type Project } from '../../core'
import { Button } from '../ui/Button'
import { ModalDialog } from '../ui/ModalDialog'
import { Select } from '../ui/Select'
import shared from '../ui/shared.module.css'
import styles from './DuplicateAsDialog.module.css'

const PREVIEW_LIMIT = 12

/** Split "red, orange green" into words. Spaces separate too, as words never hold them. */
function parseWords(text: string): string[] {
  return [...new Set(text.split(/[,\s]+/).map((w) => w.trim()).filter(Boolean))]
}

/**
 * The column to swap by default: one whose word all the rows share, nearest
 * before the first column where they differ. For blue-100…blue-400 that is the
 * ramp (blue), not the category (color) they also share.
 */
function defaultColumn(project: Project, layer: Layer, tokenIds: string[]): string | undefined {
  const index = indexProject(project)
  const tokens = project.tokens.filter((t) => tokenIds.includes(t.id))
  const columns = layer.columns.filter((c) => !c.hidden).map((c) => c.columnId)
  const shared = (columnId: string) => {
    const texts = new Set(tokens.map((t) => cellText(t.cells[columnId], index)))
    return texts.size === 1 && [...texts][0] !== undefined
  }
  const firstVaried = columns.findIndex((c) => tokens.some((t) => t.cells[c]) && !shared(c))
  const before = firstVaried < 0 ? columns : columns.slice(0, firstVaried)
  return before.filter(shared).at(-1) ?? columns.filter(shared).at(-1) ?? columns[0]
}

export function DuplicateAsDialog(props: {
  project: Project
  layer: Layer
  tokenIds: string[]
  onClose: () => void
  onDuplicate: (as: DuplicateAs, label: string, count: number) => void
}) {
  const { project, layer, tokenIds } = props
  const index = useMemo(() => indexProject(project), [project])
  const tokens = project.tokens.filter((t) => tokenIds.includes(t.id))
  const columns = layer.columns.filter((c) => !c.hidden).flatMap((c) => index.columns.get(c.columnId) ?? [])

  const [columnId, setColumnId] = useState(() => defaultColumn(project, layer, tokenIds) ?? '')
  const [text, setText] = useState('')
  // Literal values, such as blue's hex codes, rarely suit the new word. Aliases,
  // and literals that refer to other tokens (a border's colour), can follow it,
  // so they're kept when that's all the rows hold.
  const [values, setValues] = useState<DuplicateAs['values']>(() =>
    tokens.some((t) => {
      const v = t.values.default
      return v?.kind === 'literal' && !referencedIds(v.value).length
    })
      ? 'clear'
      : 'keep',
  )

  const column = index.columns.get(columnId)
  const current = [...new Set(tokens.map((t) => cellText(t.cells[columnId], index)).filter((x): x is string => !!x))]
  const words = parseWords(text)
  const unknown = column ? words.filter((w) => !column.words.some((x) => x.text === w)) : []
  const suggestions = wordsForLayer(column, layer.id).map((w) => w.text).filter((w) => !current.includes(w) && !words.includes(w))
  /** Words the column has, but limited to other layers. */
  const misplaced = column ? words.filter((w) => !unknown.includes(w) && !wordsForLayer(column, layer.id).some((x) => x.text === w)) : []

  // TokensScreen builds tokenIds afresh each time it renders, so the memo is
  // keyed on the ids as one string: otherwise any render of the screen behind
  // the dialog would re-run the duplicate and a full analyze.
  const idsKey = JSON.stringify(tokenIds)
  const preview = useMemo(() => {
    if (!columnId || !words.length) return undefined
    const as: DuplicateAs = { columnId, words, values }
    const r = duplicateTokensAs(project, tokenIds, as)
    const a = analyze(r.project)
    const clash = new Set(a.issues.filter((i) => i.code === 'duplicate-name').map((i) => i.tokenId))
    return {
      as,
      repointed: r.repointed,
      names: r.tokenIds.map((id) => ({ id, name: a.tokens.get(id)?.name ?? '', clash: clash.has(id) })),
    }
  }, [project, idsKey, columnId, text, values])

  const count = preview?.names.length ?? 0
  const clashes = preview?.names.filter((n) => n.clash).length ?? 0
  const submit = () => {
    if (!preview || !count) return
    props.onDuplicate(preview.as, `Duplicate ${tokens.length} token${tokens.length === 1 ? '' : 's'} as ${words.join(', ')}`, count)
  }

  return (
    <ModalDialog isOpen onClose={props.onClose} title={`Duplicate ${tokens.length} token${tokens.length === 1 ? '' : 's'} as…`} wide>
      <form
        className={styles.form}
        onSubmit={(e) => {
          e.preventDefault()
          submit()
        }}
      >
        <div className={styles.row}>
          <Select
            label="Change the word in"
            showLabel
            value={columnId || null}
            options={columns.map((c) => ({ id: c.id, label: c.label }))}
            onChange={setColumnId}
          />
          <p className={styles.current}>
            {current.length === 0 ? (
              'These rows leave it empty.'
            ) : (
              <>
                Now: {current.map((w, i) => (
                  <span key={w}>
                    {i > 0 && ', '}
                    <code>{w}</code>
                  </span>
                ))}
              </>
            )}
          </p>
        </div>

        <TextField value={text} onChange={setText} autoFocus className={styles.field}>
          <Label className={styles.label}>To</Label>
          <Input className={`${shared.input} ${styles.input}`} placeholder={suggestions.slice(0, 3).join(', ') || 'red, orange'} />
          <span className={styles.hint}>One set of copies for each word. Separate words with commas or spaces.</span>
        </TextField>
        {suggestions.length > 0 && (
          <div className={styles.suggestions} aria-label={`Other ${column?.label ?? ''} words`} role="group">
            {suggestions.slice(0, 24).map((w) => (
              <button key={w} type="button" className={styles.chip} onClick={() => setText((t) => (t.trim() ? `${t.replace(/[,\s]+$/, '')}, ${w}` : w))}>
                {w}
              </button>
            ))}
            {suggestions.length > 24 && <span className={styles.hint}>and {suggestions.length - 24} more</span>}
          </div>
        )}

        <RadioGroup value={values} onChange={(v) => setValues(v as DuplicateAs['values'])} className={styles.field}>
          <Label className={styles.label}>Values</Label>
          <Radio value="clear" className={styles.radio}>
            <span className={styles.dot} aria-hidden />
            Leave them empty, to fill in later
          </Radio>
          <Radio value="keep" className={styles.radio}>
            <span className={styles.dot} aria-hidden />
            Copy them, pointing aliases and references at the new word's tokens where they exist
          </Radio>
        </RadioGroup>

        <div className={styles.preview} aria-live="polite">
          {!preview ? (
            <p className={styles.hint}>Type a word to see the new names.</p>
          ) : (
            <>
              <p className={styles.previewHead}>
                {count} new token{count === 1 ? '' : 's'}
                {clashes > 0 && <span className={styles.clashText}> · {clashes} already taken, which blocks export until renamed</span>}
                {values === 'keep' && preview.repointed > 0 && (
                  <span>
                    {' '}
                    · {preview.repointed === 1 ? '1 alias or reference follows' : `${preview.repointed} aliases or references follow`} the new word
                  </span>
                )}
              </p>
              <ul className={styles.names}>
                {preview.names.slice(0, PREVIEW_LIMIT).map((n) => (
                  <li key={n.id} className={n.clash ? styles.clash : undefined}>
                    <code>{n.name || '(no name)'}</code>
                  </li>
                ))}
              </ul>
              {count > PREVIEW_LIMIT && <p className={styles.hint}>and {count - PREVIEW_LIMIT} more</p>}
              {unknown.length > 0 && column && (
                <p className={styles.hint}>
                  {unknown.map((w) => `"${w}"`).join(', ')} {unknown.length === 1 ? "isn't a word" : "aren't words"} in {column.label} yet, so the copies will be flagged until{' '}
                  {unknown.length === 1 ? "it's" : "they're"} added.
                </p>
              )}
              {misplaced.length > 0 && column && (
                <p className={styles.hint}>
                  {misplaced.map((w) => `"${w}"`).join(', ')} {misplaced.length === 1 ? "isn't a" : "aren't"} {column.label} {misplaced.length === 1 ? 'word' : 'words'} for {layer.name}, so the copies will be
                  flagged until {misplaced.length === 1 ? "it's" : "they're"} allowed there.
                </p>
              )}
            </>
          )}
        </div>

        <div className={shared.dialogActions}>
          <Button onPress={props.onClose}>Cancel</Button>
          <Button variant="primary" type="submit" isDisabled={!count}>
            {count ? `Add ${count} token${count === 1 ? '' : 's'}` : 'Add tokens'}
          </Button>
        </div>
      </form>
    </ModalDialog>
  )
}
