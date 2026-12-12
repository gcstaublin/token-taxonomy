// Paste a list of token names into a layer: paste, review the matches and the
// words the taxonomy doesn't have yet, then add them as draft tokens.

import { useEffect, useMemo, useRef, useState } from 'react'
import { Dialog, Heading, Label, Modal, ModalOverlay, TextArea, TextField } from 'react-aria-components'
import {
  addableByDefault,
  applyPaste,
  canAdd,
  defaultChoices,
  matchNames,
  NAME_SEPARATOR,
  parseNameList,
  pastedWords,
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
import { Button, Checkbox, Select } from '../ui/ui'
import styles from './PastePanel.module.css'

export function PastePanel(props: { layer: Layer; isOpen: boolean; onClose: () => void; onAdded: (tokenIds: string[]) => void }) {
  return (
    <ModalOverlay isOpen={props.isOpen} onOpenChange={(open) => !open && props.onClose()} isDismissable className={styles.overlay}>
      <Modal className={styles.modal}>
        <Dialog className={styles.dialog} aria-label={`Paste names into ${props.layer.name}`}>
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
  const names = useMemo(() => parseNameList(text), [text])
  // The button that changed the step goes away, so move focus into the new step.
  const body = useRef<HTMLDivElement>(null)
  const moved = useRef(false)
  useEffect(() => {
    if (moved.current) body.current?.focus()
    moved.current = true
  }, [step])

  // The first match, without choices, finds the unknown words. Choices start from it.
  const first = useMemo(() => matchNames(project, layer.id, names), [project, layer.id, names])
  const words = useMemo(() => pastedWords(first), [first])
  const [choices, setChoices] = useState<WordChoices>({})
  const matches = useMemo(() => matchNames(project, layer.id, names, choices), [project, layer.id, names, choices])
  // Names the person ticked or unticked, by position; the rest follow addableByDefault.
  const [picked, setPicked] = useState<Record<number, boolean>>({})
  const included = (m: NameMatch, i: number) => canAdd(m) && (picked[i] ?? addableByDefault(m))
  const toAdd = matches.filter(included)

  const columnLabel = (id: string) => project.columns.find((c) => c.id === id)?.label ?? id
  const order = layer.columns.filter((lc) => !lc.hidden).map((lc) => columnLabel(lc.columnId))

  const review = () => {
    setChoices(defaultChoices(words))
    setPicked({})
    setStep('review')
  }
  const add = () => {
    // Worked out here rather than inside change(), which runs later, so the new IDs are known now.
    const r = applyPaste(project, layer.id, toAdd)
    change(toAdd.length === 1 ? 'Paste 1 token' : `Paste ${toAdd.length} tokens`, () => r.project)
    onAdded(r.tokenIds)
    onClose()
  }

  return (
    <div className={styles.flow}>
      <header className={styles.head}>
        <div>
          <Heading slot="title" className={styles.title}>
            {step === 'paste' ? `Paste names into ${layer.name}` : `Review ${names.length} name${names.length === 1 ? '' : 's'} for ${layer.name}`}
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
              <Label className={styles.label}>Token names, one per line</Label>
              <TextArea
                className={styles.textarea}
                spellCheck={false}
                placeholder={'color-fill-primary-bg-idle\ncolor-fill-primary-bg-hover\n--color-fill-secondary-bg-idle: #fff;'}
              />
            </TextField>
            <p className={styles.hint}>
              Dashes, dots, slashes and underscores all separate words. CSS custom properties and Sass variables work too; their values are left out.
              New tokens are drafts with placeholder values, and their types come from your type rules.
            </p>
          </div>
          <footer className={styles.foot}>
            <span className={styles.count}>
              {names.length ? `${names.length} name${names.length === 1 ? '' : 's'}` : 'Nothing pasted yet'}
              {words.length > 0 && ` · ${words.length} word${words.length === 1 ? '' : 's'} not in the taxonomy`}
            </span>
            <Button onPress={onClose}>Cancel</Button>
            <Button variant="primary" isDisabled={!names.length} onPress={review}>
              Review
            </Button>
          </footer>
        </>
      ) : (
        <>
          <div className={styles.body} ref={body} tabIndex={-1} aria-label="Review">
            <Summary matches={matches} included={toAdd.length} words={words.length} />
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
                  <NameRow key={i} match={m} columnLabel={columnLabel} included={included(m, i)} onToggle={(v) => setPicked((all) => ({ ...all, [i]: v }))} />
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
  const candidates = byCloseness(word.text, column?.words ?? [])
  const unclear = word.options && word.options.length > 1
  const set = (action: WordChoice['action'], columnId = choice.columnId) => {
    if (action === 'replace') {
      const first = byCloseness(word.text, project.columns.find((c) => c.id === columnId)?.words ?? [])[0]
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

function NameRow(props: { match: NameMatch; columnLabel: (id: string) => string; included: boolean; onToggle: (v: boolean) => void }) {
  const { match: m } = props
  const status = m.exists
    ? 'Already in the project'
    : m.duplicate
      ? 'Repeats an earlier name'
      : !m.cells.length
        ? 'No words fit this layer'
        : m.dropped.length
          ? `Leaves out ${m.dropped.map((d) => `"${d}"`).join(', ')}: no column left`
          : ''
  const changed = m.input !== m.name
  return (
    <li className={[styles.name, !props.included && styles.left].filter(Boolean).join(' ')}>
      <Checkbox isSelected={props.included} onChange={props.onToggle} isDisabled={!canAdd(m)} className={styles.pick}>
        <span className={styles.srOnly}>Add {m.name || m.input}</span>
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
              className={styles[c.kind]}
              title={`${props.columnLabel(c.columnId)}${c.kind === 'add' ? ', new word' : c.kind === 'replace' ? `, replaces "${c.pasted}"` : c.kind === 'word' ? '' : ', not in the taxonomy'}`}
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
      <span className={styles.status}>
        {status || (changed && <span className={styles.from}>from {m.input}</span>)}
      </span>
    </li>
  )
}
