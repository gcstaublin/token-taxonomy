// Paste token names or token JSON into a layer: paste, review the matches and
// the words the taxonomy doesn't have yet, then add them as tokens. Names come
// in as drafts with placeholder values; JSON also brings types, values,
// aliases and descriptions.

import { useEffect, useMemo, useRef, useState } from 'react'
import { Dialog, Heading, Label, Modal, ModalOverlay, TextArea, TextField } from 'react-aria-components'
import {
  addableByDefault,
  analyze,
  applyJsonPaste,
  applyPaste,
  canAdd,
  defaultChoices,
  jsonKnownColumns,
  jsonNames,
  looksLikeJson,
  matchNames,
  NAME_SEPARATOR,
  parseNameList,
  pastedWords,
  readTokenJson,
  wordsForLayer,
  type JsonToken,
  type Layer,
  type NameMatch,
  type PastedWord,
  type Project,
  type WordChoice,
  type WordChoices,
} from '../../core'
import { useProject } from '../store'
import { byCloseness } from '../ui/closest'
import { CloseIcon } from '../ui/icons'
import { Button } from '../ui/Button'
import { Checkbox } from '../ui/Checkbox'
import { Select } from '../ui/Select'
import shared from '../ui/shared.module.css'
import styles from './PastePanel.module.css'

export function PastePanel(props: { layer: Layer; isOpen: boolean; onClose: () => void; onAdded: (tokenIds: string[]) => void }) {
  return (
    <ModalOverlay isOpen={props.isOpen} onOpenChange={(open) => !open && props.onClose()} isDismissable className={styles.overlay} data-modal>
      <Modal className={styles.modal}>
        <Dialog className={styles.dialog} aria-label={`Paste into ${props.layer.name}`}>
          <PasteFlow {...props} />
        </Dialog>
      </Modal>
    </ModalOverlay>
  )
}

function PasteFlow({ layer, onClose, onAdded }: { layer: Layer; onClose: () => void; onAdded: (tokenIds: string[]) => void }) {
  const { project, change } = useProject()
  const [text, setText] = useState('')
  const [step, setStep] = useState<'paste' | 'review'>('paste')
  // Text starting with { or [ is read as token JSON; anything else as a list of names.
  const json = looksLikeJson(text)
  const read = useMemo(() => (json ? readTokenJson(text) : undefined), [json, text])
  const jsonTokens = useMemo(() => (read?.ok ? read.tokens : []), [read])
  const names = useMemo(() => (json ? jsonNames(jsonTokens) : parseNameList(text)), [json, jsonTokens, text])
  const known = useMemo(() => (json ? jsonKnownColumns(project, jsonTokens) : []), [json, project, jsonTokens])
  // The button that changed the step goes away, so move focus into the new step.
  const body = useRef<HTMLDivElement>(null)
  const moved = useRef(false)
  useEffect(() => {
    if (moved.current) body.current?.focus()
    moved.current = true
  }, [step])

  // The first match, without choices, finds the unknown words. Choices start from it.
  const first = useMemo(() => matchNames(project, layer.id, names, {}, known, json), [project, layer.id, names, known, json])
  const words = useMemo(() => pastedWords(first), [first])
  const [choices, setChoices] = useState<WordChoices>({})
  const matches = useMemo(() => matchNames(project, layer.id, names, choices, known, json), [project, layer.id, names, choices, known, json])
  /** A token this tool exported from another layer: left out unless ticked. */
  const otherLayer = (i: number) => {
    const from = jsonTokens[i]?.tool?.layer
    return from && from !== layer.name ? from : undefined
  }
  // Names the person ticked or unticked, by position; the rest follow addableByDefault.
  const [picked, setPicked] = useState<Record<number, boolean>>({})
  const included = (m: NameMatch, i: number) => canAdd(m) && (picked[i] ?? (addableByDefault(m) && !otherLayer(i)))
  const chosen = matches.flatMap((m, i) => (included(m, i) ? [{ match: m, token: jsonTokens[i]!, i }] : []))
  const toAdd = chosen.map((c) => c.match)

  // For JSON, a trial run finds aliases that won't link to anything and
  // anything else about the new tokens that would block an export.
  const trial = useMemo(() => {
    if (!json || step !== 'review') return { unresolved: [], blocks: [] }
    let n = 0
    const r = applyJsonPaste(project, layer.id, chosen, (prefix) => `trial-${prefix}-${n++}`)
    const unresolved = r.unresolved.map((u) => ({ name: chosen[u.index]!.match.name, ref: u.ref }))
    const noLink = new Set(r.unresolved.map((u) => r.tokenIds[u.index]))
    const a = analyze(r.project)
    const fresh = new Set(r.tokenIds)
    const blocks = a.issues
      .filter((i) => i.severity === 'block' && fresh.has(i.tokenId) && !(noLink.has(i.tokenId) && (i.code === 'invalid-value' || i.code === 'reference-missing')))
      .map((i) => ({ name: a.tokens.get(i.tokenId)?.name ?? '', message: i.message }))
    return { unresolved, blocks }
  }, [json, step, project, layer.id, matches, picked])

  const columnLabel = (id: string) => project.columns.find((c) => c.id === id)?.label ?? id
  const order = layer.columns.filter((lc) => !lc.hidden).map((lc) => columnLabel(lc.columnId))

  const review = () => {
    setChoices(defaultChoices(words))
    setPicked({})
    setStep('review')
  }
  const add = () => {
    // Worked out here rather than inside change(), which runs later, so the new IDs are known now.
    const r = json ? applyJsonPaste(project, layer.id, chosen) : applyPaste(project, layer.id, toAdd)
    change(toAdd.length === 1 ? 'Paste 1 token' : `Paste ${toAdd.length} tokens`, () => r.project)
    onAdded(r.tokenIds)
    onClose()
  }

  return (
    <div className={styles.flow}>
      <header className={styles.head}>
        <div>
          <Heading slot="title" className={styles.title}>
            {step === 'paste'
              ? `Paste into ${layer.name}`
              : `Review ${names.length} ${json ? 'token' : 'name'}${names.length === 1 ? '' : 's'} for ${layer.name}`}
          </Heading>
          <p className={styles.sub}>
            Words are matched to {layer.name}'s columns in order: {order.join(' · ')}.
          </p>
        </div>
        <Button variant="quiet" size="small" aria-label="Close" onPress={onClose}>
          <CloseIcon />
        </Button>
      </header>

      {step === 'paste' ? (
        <>
          <div className={styles.body}>
            <TextField value={text} onChange={setText} className={styles.field} autoFocus>
              <Label className={styles.label}>Token names, one per line, or token JSON</Label>
              <TextArea
                className={styles.textarea}
                spellCheck={false}
                placeholder={'color-fill-primary-bg-idle\ncolor-fill-primary-bg-hover\n--color-fill-secondary-bg-idle: #fff;'}
              />
            </TextField>
            <p className={styles.hint}>
              <strong>Names:</strong> dashes, dots, slashes and underscores all separate words. CSS custom properties and Sass variables work too, but
              their values are left out, so the tokens start with placeholders. <strong>Token JSON</strong> (DTCG, or the older format without $) brings
              types, values, aliases and descriptions with it.
            </p>
          </div>
          <footer className={styles.foot}>
            {read && !read.ok ? (
              <span className={`${styles.count} ${styles.error}`}>
                <span className="sev sev-block" aria-hidden /> Can't read this as JSON: {read.error}
              </span>
            ) : (
              <span className={styles.count}>
                {names.length ? `${names.length} ${json ? 'token' : 'name'}${names.length === 1 ? '' : 's'}${json ? ' in the JSON' : ''}` : 'Nothing pasted yet'}
                {words.length > 0 && ` · ${words.length} word${words.length === 1 ? '' : 's'} not in the taxonomy`}
              </span>
            )}
            <Button onPress={onClose}>Cancel</Button>
            <Button variant="primary" isDisabled={!names.length || (read && !read.ok)} onPress={review}>
              Review
            </Button>
          </footer>
        </>
      ) : (
        <>
          <div className={styles.body} ref={body} tabIndex={-1} aria-label="Review">
            <Summary matches={matches} included={toAdd.length} words={words.length} />
            {json && read?.ok && <FileNotes notes={read.notes} tokens={jsonTokens} unresolved={trial.unresolved} blocks={trial.blocks} />}
            {words.length > 0 && (
              <section className={styles.section} aria-label="New words">
                <h3 className={styles.sectionTitle}>Words not in the taxonomy</h3>
                <p className={styles.sectionNote}>Each choice applies to every pasted name that uses the word.</p>
                <ul className={styles.words}>
                  {words.map((w) => (
                    <WordRow
                      key={w.key}
                      project={project}
                      layer={layer}
                      word={w}
                      choice={choices[w.key] ?? { action: 'add', columnId: w.columnId }}
                      onChange={(c) => setChoices((all) => ({ ...all, [w.key]: c }))}
                    />
                  ))}
                </ul>
              </section>
            )}
            <section className={styles.section} aria-label="Names">
              <h3 className={styles.sectionTitle}>Names</h3>
              <ul className={styles.names}>
                {matches.map((m, i) => (
                  <NameRow
                    key={i}
                    match={m}
                    columnLabel={columnLabel}
                    included={included(m, i)}
                    onToggle={(v) => setPicked((all) => ({ ...all, [i]: v }))}
                    token={json ? jsonTokens[i] : undefined}
                    otherLayer={otherLayer(i)}
                  />
                ))}
              </ul>
            </section>
          </div>
          <footer className={styles.foot}>
            <Button variant="quiet" onPress={() => setStep('paste')}>
              Back
            </Button>
            <span className={styles.count} />
            <Button onPress={onClose}>Cancel</Button>
            <Button variant="primary" isDisabled={!toAdd.length} onPress={add}>
              {toAdd.length === 1 ? 'Add 1 token' : `Add ${toAdd.length} tokens`}
            </Button>
          </footer>
        </>
      )}
    </div>
  )
}

function Summary({ matches, included, words }: { matches: NameMatch[]; included: number; words: number }) {
  const exists = matches.filter((m) => m.exists).length
  const repeats = matches.filter((m) => m.duplicate).length
  const drops = matches.filter((m) => m.dropped.length && !m.exists && !m.duplicate).length
  const parts = [
    `${included} to add`,
    words > 0 && `${words} new word${words === 1 ? '' : 's'}`,
    exists > 0 && `${exists} already in the project`,
    repeats > 0 && `${repeats} repeated`,
    drops > 0 && `${drops} with words that don't fit`,
  ].filter(Boolean)
  return <p className={styles.summary}>{parts.join(' · ')}</p>
}

const ACTIONS: { id: WordChoice['action']; label: string }[] = [
  { id: 'add', label: 'Add to the taxonomy' },
  { id: 'flag', label: 'Keep it flagged' },
  { id: 'replace', label: 'Replace with a word' },
]

function WordRow(props: { project: Project; layer: Layer; word: PastedWord; choice: WordChoice; onChange: (c: WordChoice) => void }) {
  const { project, layer, word, choice } = props
  const columns = layer.columns.filter((lc) => !lc.hidden).map((lc) => project.columns.find((c) => c.id === lc.columnId)!).filter(Boolean)
  const column = columns.find((c) => c.id === choice.columnId)
  const candidates = byCloseness(word.text, wordsForLayer(column, layer.id))
  const unclear = word.options && word.options.length > 1
  const set = (action: WordChoice['action'], columnId = choice.columnId) => {
    if (action === 'replace') {
      const first = byCloseness(word.text, wordsForLayer(project.columns.find((c) => c.id === columnId), layer.id))[0]
      props.onChange(first ? { action, columnId, wordId: choice.action === 'replace' && choice.columnId === columnId ? choice.wordId : first.id } : { action: 'add', columnId })
    } else props.onChange({ action, columnId })
  }
  return (
    <li className={styles.wordRow}>
      <code className={styles.wordText}>{word.text}</code>
      <span className={styles.meta}>
        in {word.count} name{word.count === 1 ? '' : 's'}
        {unclear && (
          <span className={styles.unclear} title={`Could go in ${word.options!.map((id) => columns.find((c) => c.id === id)?.label ?? id).join(', ')}`}>
            <span className="sev sev-flag" aria-hidden /> check the column
          </span>
        )}
      </span>
      <Select
        label={`Column for "${word.text}"`}
        value={choice.columnId}
        options={columns.map((c) => ({ id: c.id, label: c.label }))}
        onChange={(columnId) => set(choice.action, columnId)}
      />
      <Select
        label={`What to do with "${word.text}"`}
        value={choice.action}
        options={ACTIONS.map((a) => (a.id === 'replace' && !candidates.length ? { ...a, label: `${a.label} (none in ${column?.label})` } : a))}
        onChange={(action) => (action === 'replace' && !candidates.length ? undefined : set(action))}
      />
      {choice.action === 'replace' ? (
        <Select
          label={`Replace "${word.text}" with`}
          value={choice.wordId}
          options={candidates.map((w) => ({ id: w.id, label: w.text }))}
          onChange={(wordId) => props.onChange({ action: 'replace', columnId: choice.columnId, wordId })}
        />
      ) : (
        <span />
      )}
    </li>
  )
}

function NameRow(props: {
  match: NameMatch
  columnLabel: (id: string) => string
  included: boolean
  onToggle: (v: boolean) => void
  token?: JsonToken
  otherLayer?: string
}) {
  const { match: m, token } = props
  const status = m.exists
    ? 'Already in the project'
    : m.duplicate
      ? 'Repeats an earlier name'
      : !m.cells.length
        ? 'No words fit this layer'
        : m.dropped.length
          ? `Leaves out ${m.dropped.map((d) => `"${d}"`).join(', ')}: no column left`
          : props.otherLayer
            ? `From the ${props.otherLayer} layer`
            : ''
  const changed = m.input !== m.name
  return (
    <li className={[styles.name, !props.included && styles.left].filter(Boolean).join(' ')}>
      <Checkbox isSelected={props.included} onChange={props.onToggle} isDisabled={!canAdd(m)} className={styles.pick}>
        <span className={shared.srOnly}>Add {m.name || m.input}</span>
      </Checkbox>
      <span className={styles.nameLine} aria-label={m.name}>
        {m.prefix.map((w, i) => (
          <span key={`p${i}`} className={styles.prefix}>
            {w}
            <span className={styles.sep}>{NAME_SEPARATOR}</span>
          </span>
        ))}
        {m.cells.map((c, i) => (
          <span key={i}>
            {i > 0 && <span className={styles.sep}>{NAME_SEPARATOR}</span>}
            <span
              className={[styles[c.kind], c.misplaced && styles.flag].filter(Boolean).join(' ')}
              title={`${props.columnLabel(c.columnId)}${c.kind === 'add' ? ', new word' : c.kind === 'replace' ? `, replaces "${c.pasted}"` : c.kind === 'word' ? '' : ', not in the taxonomy'}${c.misplaced ? ', limited to other layers' : ''}`}
            >
              {c.text}
            </span>
          </span>
        ))}
        {m.dropped.map((d, i) => (
          <span key={`d${i}`} className={styles.dropped}>
            {' '}
            {d}
          </span>
        ))}
      </span>
      {token && (
        <span className={styles.value} title={token.changes.length ? `Converted: ${token.changes.join('; ')}` : undefined}>
          {token.type && <span className={styles.type}>{token.type}</span>}
          <span className={token.value === undefined ? styles.faint : undefined}>{shortValue(token.value)}</span>
        </span>
      )}
      <span className={styles.status}>
        {status || (changed && <span className={styles.from}>from {m.input}</span>)}
      </span>
    </li>
  )
}

/** What a file says about itself, what was converted, and aliases that won't link. */
function FileNotes(props: {
  notes: { path?: string; message: string }[]
  tokens: JsonToken[]
  unresolved: { name: string; ref: string }[]
  blocks: { name: string; message: string }[]
}) {
  const converted = props.tokens.filter((t) => t.changes.length)
  if (!props.notes.length && !converted.length && !props.unresolved.length && !props.blocks.length) return null
  return (
    <section className={styles.section} aria-label="About this file">
      <h3 className={styles.sectionTitle}>About this file</h3>
      <ul className={styles.notes}>
        {converted.length > 0 && (
          <li>
            <span className="sev sev-ok" aria-hidden />
            <span>
              {converted.length} value{converted.length === 1 ? ' was' : 's were'} converted from an older format, such as{' '}
              <code>{converted[0]!.changes[0]}</code>. Hover a value to see what changed.
            </span>
          </li>
        )}
        {props.unresolved.map((u, i) => (
          <li key={`u${i}`}>
            <span className="sev sev-block" aria-hidden />
            <span>
              <code>{`{${u.ref}}`}</code> in <code>{u.name}</code> doesn't match any token, so it will block export until it's fixed.
            </span>
          </li>
        ))}
        {props.blocks.map((b, i) => (
          <li key={`b${i}`}>
            <span className="sev sev-block" aria-hidden />
            <span>
              <code>{b.name}</code>: {b.message}. This blocks export until it's fixed in the table.
            </span>
          </li>
        ))}
        {props.notes.map((n, i) => (
          <li key={i}>
            <span className="sev sev-flag" aria-hidden />
            <span>
              {n.path && <code>{n.path}</code>} {n.message}
            </span>
          </li>
        ))}
      </ul>
    </section>
  )
}

/** A value in a few characters, for the review list. */
function shortValue(v: unknown): string {
  if (v === undefined) return 'placeholder'
  if (typeof v === 'string') return v
  if (typeof v === 'number') return String(v)
  if (v && typeof v === 'object' && !Array.isArray(v)) {
    const o = v as Record<string, unknown>
    if (typeof o.hex === 'string' && o.alpha === undefined) return o.hex
    if (typeof o.value === 'number' && typeof o.unit === 'string') return `${o.value}${o.unit}`
    if (typeof o.colorSpace === 'string' && Array.isArray(o.components))
      return `${o.colorSpace}(${o.components.join(' ')}${o.alpha !== undefined ? ` / ${o.alpha}` : ''})`
  }
  const text = JSON.stringify(v)
  return text.length > 40 ? `${text.slice(0, 39)}…` : text
}
