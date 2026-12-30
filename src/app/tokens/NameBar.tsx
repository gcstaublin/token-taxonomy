// The name bar above the token table: the selected row's name set word by
// word, read-only, with what doesn't fit the taxonomy. Unknown words can be
// resolved together from here.

import { useState } from 'react'
import { Dialog, DialogTrigger, Heading, Popover, Radio, RadioGroup } from 'react-aria-components'
import {
  addWord,
  allowWordInLayer,
  indexProject,
  moveUnknownWord,
  replaceUnknownWord,
  unknownWordUsers,
  wordAllowedIn,
  wordsForLayer,
  type Analysis,
  type Issue,
  type Layer,
  type Project,
  type Token,
} from '../../core'
import { useProject } from '../store'
import { ChevronDownIcon, ChevronUpIcon, CloseIcon } from '../ui/icons'
import { NameLine, type NamePart } from '../ui/NameLine'
import { byCloseness } from '../ui/closest'
import { Button } from '../ui/Button'
import { Select } from '../ui/Select'
import styles from './NameBar.module.css'

type Unknown = { columnId: string; label: string; text: string }

/**
 * The row's typed words that aren't in the taxonomy, taken from its
 * unknown-word issues so the name bar flags exactly what validation does
 * (hidden columns, for one, are left out there).
 */
function unknownWords(project: Project, tokenId: string, rowIssues: Issue[]): Unknown[] {
  const token = project.tokens.find((t) => t.id === tokenId)
  if (!token) return []
  const out: Unknown[] = []
  for (const i of rowIssues) {
    if (i.code !== 'unknown-word' || !i.columnId) continue
    const cell = token.cells[i.columnId]
    if (cell && 'unknown' in cell) {
      const label = project.columns.find((c) => c.id === i.columnId)?.label ?? i.columnId
      out.push({ columnId: i.columnId, label, text: cell.unknown })
    }
  }
  return out
}

export function NameBar(props: { project: Project; layer: Layer; analysis: Analysis; issues: Map<string, Issue[]>; tokenId?: string; rowNumber?: number; rowCount: number }) {
  const { project, layer, analysis } = props
  const index = indexProject(project)
  const columns = layer.columns.filter((lc) => !lc.hidden)
  const token = props.tokenId ? project.tokens.find((t) => t.id === props.tokenId && t.layerId === layer.id) : undefined

  if (!token) {
    return (
      <section className={styles.bar} aria-label="Selected token">
        <div className={styles.top}>
          <span className={styles.none}>No row selected</span>
          <span>{layer.name} names are built from these columns, in this order</span>
        </div>
        <div className={styles.body}>
          <NameLine className={styles.line} parts={columns.map((lc) => ({ column: index.columns.get(lc.columnId)?.label ?? lc.columnId }))} />
          <p className={styles.note}>Select a row to see its name word by word, with anything that doesn't fit the taxonomy.</p>
        </div>
      </section>
    )
  }

  const a = analysis.tokens.get(token.id)
  const rowIssues = props.issues.get(token.id) ?? []
  const misplaced = new Set(rowIssues.filter((i) => i.code === 'word-not-in-layer').map((i) => i.columnId))
  const parts: NamePart[] = []
  if (layer.includeInName && layer.name) parts.push({ word: layer.name, column: 'layer' })
  for (const lc of columns) {
    const cell = token.cells[lc.columnId]
    // A blank unknown word isn't part of the name, as in unknownWords.
    if (!cell || ('unknown' in cell && !cell.unknown.trim())) continue
    const column = index.columns.get(lc.columnId)
    const word = 'unknown' in cell ? cell.unknown : column?.words.find((w) => w.id === cell.wordId)?.text
    parts.push({ word, column: column?.label ?? lc.columnId, flag: 'unknown' in cell ? 'not in taxonomy' : misplaced.has(lc.columnId) ? `not for ${layer.name}` : undefined })
  }
  const unknown = unknownWords(project, token.id, rowIssues)
  const others = rowIssues.filter((i) => i.code !== 'unknown-word' && i.code !== 'placeholder')
  const unknownNote =
    (unknown.length === 1
      ? `"${unknown[0]!.text}" isn't a ${unknown[0]!.label} word yet.`
      : `${unknown.length} words in this name aren't in the taxonomy yet.`) + " Flags don't stop an export."

  return (
    <section className={styles.bar} aria-label="Selected token">
      <div className={styles.top}>
        <code className={styles.name}>{a?.name || '(no name yet)'}</code>
        <span>
          {layer.name} · row {props.rowNumber} of {props.rowCount}
          {a?.type.type && ` · ${a.type.type}${a.type.source === 'rule' ? ', from rules' : ''}`}
        </span>
      </div>
      <div className={styles.body}>
        {parts.length ? <NameLine className={styles.line} parts={parts} label={a?.name} /> : <p className={styles.note}>This token has no words yet.</p>}
        {(unknown.length > 0 || others.length > 0) && (
          <div className={styles.side}>
            {others.map((i, n) => (
              <p key={n} className={styles.issue} title={i.message}>
                <span className={`sev ${i.severity === 'block' ? 'sev-block' : 'sev-flag'}`} aria-hidden />
                <span>{i.message}</span>
                <AllowWordButton token={token} layer={layer} issue={i} onAllowed={() => focusCell(token.id, i.columnId!)} />
              </p>
            ))}
            {unknown.length > 0 && (
              <>
                <p className={styles.note} title={unknownNote}>
                  {unknownNote}
                </p>
                <ResolveButton project={project} layer={layer} unknown={unknown} tokenId={token.id} tokenName={a?.name ?? ''} />
              </>
            )}
          </div>
        )}
      </div>
    </section>
  )
}

/** For a word limited to other layers: allow it in this token's layer too. Shows nothing for other issues. */
export function AllowWordButton({ token, layer, issue, onAllowed }: { token: Token; layer: Layer; issue: Issue; onAllowed?: () => void }) {
  const { change } = useProject()
  const columnId = issue.columnId
  const cell = columnId ? token.cells[columnId] : undefined
  if (issue.code !== 'word-not-in-layer' || !columnId || !cell || !('wordId' in cell)) return null
  return (
    <Button
      size="small"
      onPress={() => {
        change('Allow word in layer', (p) => allowWordInLayer(p, columnId, cell.wordId, layer.id))
        onAllowed?.()
      }}
    >
      Allow in {layer.name}
    </Button>
  )
}

/**
 * Focus a token's cell in the table, or its first cell if that column isn't
 * shown, once the popover has gone. While a popover is open the
 * page behind it is inert, so this waits for that, a frame at a time: the
 * popover stays open a moment longer when its Resolve button stays (some
 * words are left).
 */
export function focusCell(tokenId: string, columnId: string, framesLeft = 30) {
  requestAnimationFrame(() => {
    const row = document.querySelector(`[data-token-id="${CSS.escape(tokenId)}"]`)
    const cell = row?.querySelector<HTMLElement>(`[data-column-id="${CSS.escape(columnId)}"]`) ?? row?.querySelector<HTMLElement>('[role="gridcell"]')
    if (cell?.closest('[inert]') && framesLeft > 0) return focusCell(tokenId, columnId, framesLeft - 1)
    cell?.focus()
  })
}

type Choice = { kind: 'add' } | { kind: 'replace'; wordId?: string } | { kind: 'move'; columnId?: string }

function ResolveButton(props: { project: Project; layer: Layer; unknown: Unknown[]; tokenId: string; tokenName: string }) {
  const [open, setOpen] = useState(false)
  const label = props.unknown.length === 1 ? `Resolve "${props.unknown[0]!.text}"` : `Resolve ${props.unknown.length} words`
  return (
    <DialogTrigger isOpen={open} onOpenChange={setOpen}>
      <Button size="small">
        {label}
        {open ? <ChevronUpIcon /> : <ChevronDownIcon />}
      </Button>
      <Popover className={styles.popover} placement="bottom start" offset={6}>
        <Dialog className={styles.dialog} aria-label={label}>
          {({ close }) => <ResolveList {...props} close={close} />}
        </Dialog>
      </Popover>
    </DialogTrigger>
  )
}

function ResolveList(props: { project: Project; layer: Layer; unknown: Unknown[]; tokenId: string; tokenName: string; close: () => void }) {
  const { project, layer, unknown } = props
  const { change } = useProject()
  const key = (u: Unknown) => `${u.columnId}:${u.text}`
  const [choices, setChoices] = useState<Record<string, Choice>>(() => Object.fromEntries(unknown.map((u) => [key(u), { kind: 'add' } as Choice])))
  const [openKey, setOpenKey] = useState(key(unknown[0]!))
  /** Undo or redo can bring in a word the popover didn't open with; it starts as an add. */
  const choiceFor = (u: Unknown): Choice => choices[key(u)] ?? { kind: 'add' }

  const move = (u: Unknown, columnId: string) => moveUnknownWord(project, u.columnId, columnId, u.text)
  /** A move only counts if it would change at least one token. */
  /** A replace only counts if its word is still there: undo can take it away. */
  const hasWord = (u: Unknown, wordId: string) => !!project.columns.find((col) => col.id === u.columnId)?.words.some((w) => w.id === wordId)
  const ready = (u: Unknown, c: Choice) =>
    c.kind === 'add' ||
    (c.kind === 'replace' && !!c.wordId && hasWord(u, c.wordId)) ||
    (c.kind === 'move' && !!c.columnId && move(u, c.columnId).moved > 0)
  const readyCount = unknown.filter((u) => ready(u, choiceFor(u))).length
  /** Tokens each ready choice would change. A move can leave some tokens alone. */
  const changed = (u: Unknown, c: Choice) => {
    if (!ready(u, c)) return []
    const users = unknownWordUsers(project, u.columnId, u.text)
    if (c.kind !== 'move') return users.map((t) => t.id)
    const after = move(u, c.columnId!).project
    return users.filter((t) => after.tokens.find((x) => x.id === t.id)!.cells[u.columnId] === undefined).map((t) => t.id)
  }
  const affected = new Set(unknown.flatMap((u) => changed(u, choiceFor(u))))

  const apply = () => {
    change(readyCount === 1 ? 'Resolve a word' : `Resolve ${readyCount} words`, (p) => {
      let next = p
      for (const u of unknown) {
        const c = choiceFor(u)
        if (!ready(u, c)) continue
        if (c.kind === 'add') next = addWord(next, u.columnId, u.text).project
        else if (c.kind === 'replace' && c.wordId) next = replaceUnknownWord(next, u.columnId, u.text, c.wordId)
        else if (c.kind === 'move' && c.columnId) next = moveUnknownWord(next, u.columnId, c.columnId, u.text).project
      }
      return next
    })
    props.close()
    // The popover closes, and with every word fixed its Resolve button goes
    // too, so focus would fall to the page. Put it back on the row, in the cell
    // of the first word that was resolved (a move's lands in its new column).
    const first = unknown.find((u) => ready(u, choiceFor(u))) ?? unknown[0]!
    const c = choiceFor(first)
    focusCell(props.tokenId, c.kind === 'move' && c.columnId && ready(first, c) ? c.columnId : first.columnId)
  }

  const summary = (u: Unknown, c: Choice) => {
    if (c.kind === 'add') return `Add to ${u.label}`
    if (c.kind === 'replace') {
      const w = project.columns.find((col) => col.id === u.columnId)?.words.find((x) => x.id === c.wordId)
      return w ? `Replace with ${w.text}` : 'Pick a word'
    }
    const col = project.columns.find((x) => x.id === c.columnId)
    return col ? `Move to ${col.label}` : 'Pick a column'
  }

  return (
    <div className={styles.resolve}>
      <div className={styles.head}>
        <div>
          <Heading slot="title" className={styles.title}>
            {unknown.length === 1 ? `Resolve "${unknown[0]!.text}"` : `Resolve ${unknown.length} words`}
          </Heading>
          <p className={styles.sub}>
            In <code>{props.tokenName}</code>. Each choice applies to every token using the word.
          </p>
        </div>
        <Button variant="quiet" size="small" aria-label="Close" onPress={props.close}>
          <CloseIcon />
        </Button>
      </div>
      {unknown.map((u) => {
        const k = key(u)
        const c = choiceFor(u)
        const users = unknownWordUsers(project, u.columnId, u.text).length
        const words = byCloseness(u.text, wordsForLayer(project.columns.find((col) => col.id === u.columnId), layer.id))
        // The word is replaced in every layer, so it can land where it isn't allowed.
        const replacement = c.kind === 'replace' ? words.find((w) => w.id === c.wordId) : undefined
        const flaggedBy = replacement ? unknownWordUsers(project, u.columnId, u.text).filter((t) => !wordAllowedIn(replacement, t.layerId)).length : 0
        const targets = layer.columns.filter((lc) => lc.columnId !== u.columnId && !lc.hidden).map((lc) => project.columns.find((col) => col.id === lc.columnId)!).filter(Boolean)
        // If undo took away the word that was open, open the first one instead.
        const isOpen = openKey === k || (u === unknown[0] && openKey !== '' && !unknown.some((x) => key(x) === openKey))
        const set = (next: Choice) => setChoices((all) => ({ ...all, [k]: next }))
        return (
          <div key={k} className={[styles.word, isOpen && styles.open].filter(Boolean).join(' ')}>
            <button type="button" className={styles.wordHead} aria-expanded={isOpen} onClick={() => setOpenKey(isOpen ? '' : k)}>
              <code>{u.text}</code>
              <span className={styles.meta}>
                {u.label} · used by {users} token{users === 1 ? '' : 's'}
              </span>
              <span className={styles.choice}>{summary(u, c)}</span>
              {isOpen ? <ChevronUpIcon /> : <ChevronDownIcon />}
            </button>
            {isOpen && (
              <RadioGroup
                aria-label={`What to do with "${u.text}"`}
                className={styles.options}
                value={c.kind}
                onChange={(v) =>
                  set(v === 'add' ? { kind: 'add' } : v === 'replace' ? { kind: 'replace', wordId: words[0]?.id } : { kind: 'move', columnId: undefined })
                }
              >
                <Radio value="add" className={styles.radio}>
                  <span className={styles.dot} aria-hidden />
                  Add to {u.label}
                </Radio>
                <div className={styles.optionRow}>
                  <Radio value="replace" className={styles.radio} isDisabled={!words.length}>
                    <span className={styles.dot} aria-hidden />
                    Replace with
                  </Radio>
                  {words.length > 0 ? (
                    <Select
                      label={`Replace "${u.text}" with`}
                      value={c.kind === 'replace' ? (c.wordId ?? null) : null}
                      placeholder="choose a word"
                      options={words.map((w, i) => ({ id: w.id, textValue: w.text, label: <span className={styles.wordOption}><code>{w.text}</code>{i === 0 && <span className={styles.hint}>closest</span>}</span> }))}
                      onChange={(wordId) => set({ kind: 'replace', wordId })}
                    />
                  ) : (
                    <span className={styles.hint}>{u.label} has no words for {layer.name} yet</span>
                  )}
                  {flaggedBy > 0 && (
                    <span className={styles.hint}>
                      flags {flaggedBy} token{flaggedBy === 1 ? '' : 's'} in layers that don't allow it
                    </span>
                  )}
                </div>
                <div className={styles.optionRow}>
                  <Radio value="move" className={styles.radio} isDisabled={!targets.length}>
                    <span className={styles.dot} aria-hidden />
                    Move to column
                  </Radio>
                  {targets.length > 0 && (
                    <Select
                      label={`Move "${u.text}" to`}
                      value={c.kind === 'move' ? (c.columnId ?? null) : null}
                      placeholder="choose"
                      options={targets.map((col) => ({ id: col.id, label: col.label }))}
                      onChange={(columnId) => set({ kind: 'move', columnId })}
                    />
                  )}
                  {c.kind === 'move' && c.columnId && move(u, c.columnId).skipped > 0 && (
                    <span className={styles.hint}>
                      {move(u, c.columnId).skipped} token{move(u, c.columnId).skipped === 1 ? ' keeps' : 's keep'} it: no empty{' '}
                      {project.columns.find((x) => x.id === c.columnId)?.label} there
                    </span>
                  )}
                </div>
              </RadioGroup>
            )}
          </div>
        )
      })}
      <div className={styles.foot}>
        <span className={styles.hint}>
          Changes {affected.size} token{affected.size === 1 ? '' : 's'} · undo anytime
        </span>
        <Button onPress={props.close}>Cancel</Button>
        <Button variant="primary" isDisabled={!readyCount} onPress={apply}>
          {readyCount === 1 ? 'Apply 1 change' : `Apply ${readyCount} changes`}
        </Button>
      </div>
    </div>
  )
}
