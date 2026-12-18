import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useEffect, useRef, useState } from 'react'
import { Diff } from '../../components/Diff'
import { GermanField } from '../../components/GermanField'
import { Button, Card, Column, Kbd, NextStep, PageHeader, SessionProgress, Verdict } from '../../components/ui'
import { api } from '../../lib/api'
import type { DiktatKind, DiktatResult, DiktatToday } from '../../lib/reading'
import { speak } from '../../lib/tts'
import { GLOSSARY } from '../../lib/ui'

const KIND_LABEL: Record<DiktatKind, string> = {
  ok: 'right',
  umlaut: 'umlaut',
  capital: 'capital letter',
  ending: 'ending',
  spelling: 'spelling',
  missing: 'missing',
  extra: 'extra',
}

/** A sentence counts as fully right when every word is right. */
function fullyRight(r: DiktatResult): boolean {
  return r.words.every((w) => w.kind === 'ok')
}

export function DiktatResultView({ r }: { r: DiktatResult }) {
  const issues = (Object.entries(r.counts) as [DiktatKind, number][]).filter(([k, n]) => k !== 'ok' && n > 0)
  const toFix = r.words.filter((w) => w.kind !== 'ok').length
  return (
    <div className="animate-fade flex flex-col gap-3.5 rounded-lg border border-line bg-surface p-5">
      {fullyRight(r) ? (
        <Verdict tone="ok">Every word right.</Verdict>
      ) : (
        <Verdict tone="fix">
          {toFix} {toFix === 1 ? 'word' : 'words'} to fix.
        </Verdict>
      )}
      <div className="rounded-md border border-line bg-canvas px-4 py-3">
        <Diff parts={r.diff} />
      </div>
      <div>
        <p className="text-xs font-medium text-ink-muted">Expected</p>
        <p className="font-german mt-1 text-lg font-medium text-ink" lang="de">
          {r.expected}
        </p>
      </div>
      {r.words.some((w) => w.kind !== 'ok') && (
        <ul className="flex flex-col gap-1 border-t border-line pt-3 text-sm" aria-label="Word by word">
          {r.words
            .filter((w) => w.kind !== 'ok')
            .map((w, i) => (
              <li key={i} lang="de" className="flex items-baseline gap-2">
                <span className="text-xs text-ink-muted">{KIND_LABEL[w.kind]}:</span>
                {w.given ? <del className="font-german text-fix">{w.given}</del> : null}
                {w.given && w.expected ? <span className="text-xs text-ink-muted">→</span> : null}
                {w.expected ? <strong className="font-german font-semibold text-ok">{w.expected}</strong> : null}
              </li>
            ))}
        </ul>
      )}
      <details className="text-xs text-ink-muted">
        <summary className="cursor-pointer font-semibold text-ink-secondary hover:text-ink">Details</summary>
        <p className="num mt-2">{Math.round(r.accuracy)}% of words right</p>
        {issues.length > 0 && (
          <p className="num mt-1">
            {issues.map(([k, n], idx) => (
              <span key={k}>
                {idx > 0 && ' · '}
                {KIND_LABEL[k]} × {n}
              </span>
            ))}
          </p>
        )}
      </details>
    </div>
  )
}

/** Enter moves to the next sentence, unless a button, link or field already has focus. */
function EnterForNext({ onNext }: { onNext: () => void }) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement
      if (e.key === 'Enter' && !['BUTTON', 'A', 'INPUT', 'TEXTAREA'].includes(el.tagName)) onNext()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onNext])
  return null
}

export function Diktat() {
  const qc = useQueryClient()
  const { data, error } = useQuery({ queryKey: ['dictation'], queryFn: () => api<DiktatToday>('/api/dictation/today') })
  const [pos, setPos] = useState<number | null>(null)
  const [typed, setTyped] = useState('')
  const [noVoice, setNoVoice] = useState(false)
  const replays = useRef(0)
  const startedAt = useRef<number | null>(null)

  const check = useMutation({
    mutationFn: (ref: string) =>
      api<DiktatResult>('/api/dictation/check', {
        ref,
        typed,
        replays: replays.current,
        elapsed_ms: startedAt.current == null ? 0 : Date.now() - startedAt.current,
      }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['dictation'] }),
  })

  if (error) {
    return (
      <Column>
        <p className="text-sm text-fix">Error: {(error as Error).message}</p>
      </Column>
    )
  }
  if (!data) {
    return (
      <Column>
        <p className="text-sm text-ink-muted">Loading Diktat…</p>
      </Column>
    )
  }
  if (data.sentences.length === 0) {
    return (
      <Column>
        <PageHeader backTo="/listen" backLabel="Hören" title="Diktat" subtitle={GLOSSARY.Diktat} />
        <Card className="text-sm text-ink-secondary">No sentences queued for Diktat yet.</Card>
      </Column>
    )
  }

  const firstOpen = data.sentences.findIndex((s) => !s.done)
  const i = pos ?? (firstOpen === -1 ? data.sentences.length - 1 : firstOpen)
  const s = data.sentences[i]
  const result = check.data?.ref === s.ref ? check.data : s.result
  const allDone = data.sentences.every((x) => x.done)

  const play = async (rate: number) => {
    if (startedAt.current == null) startedAt.current = Date.now()
    replays.current += 1
    setNoVoice((await speak(s.say, rate)) === 'none')
  }
  const next = () => {
    setPos(Math.min(i + 1, data.sentences.length - 1))
    setTyped('')
    replays.current = 0
    startedAt.current = null
    check.reset()
  }

  const hasNext = i < data.sentences.length - 1
  const submit = () => {
    if (!typed.trim() || check.isPending) return
    setPos(i)
    check.mutate(s.ref)
  }
  const n = data.sentences.length
  const rightCount = data.sentences.filter((x) => {
    const r = check.data?.ref === x.ref ? check.data : x.result
    return r != null && fullyRight(r)
  }).length

  return (
    <Column>
      <PageHeader
        backTo="/listen"
        backLabel="Hören"
        title="Diktat"
        subtitle={`${GLOSSARY.Diktat[0].toUpperCase()}${GLOSSARY.Diktat.slice(1)}. Sentence ${i + 1} of ${n} · ${data.done} done today.`}
      />

      <div className="flex flex-col gap-5">
        <SessionProgress done={data.done} total={n} label={`Sentence ${i + 1} of ${n} (${s.words} words)`} />

        <Card className="flex flex-wrap items-center justify-between gap-4 p-5">
          <div>
            <p className="text-sm font-semibold text-ink">Listen first, then write</p>
            <p className="mt-0.5 text-xs text-ink-muted">Replay as often as needed before checking.</p>
          </div>
          <div className="flex items-center gap-2.5">
            <Button onClick={() => play(1)}>
              <svg viewBox="0 0 24 24" className="size-3.5" fill="currentColor" aria-hidden="true">
                <path d="M8 5v14l11-7z" />
              </svg>
              <span>Play</span>
            </Button>
            <Button onClick={() => play(0.75)}>Play 0.75×</Button>
          </div>
        </Card>

        {noVoice && (
          <p className="rounded-md border border-warn-line bg-warn-soft px-4 py-2.5 text-xs text-warn">
            No German voice on this device, and no server voice. Diktat requires audio output.
          </p>
        )}

        {result ? (
          <div className="flex flex-col gap-4">
            <DiktatResultView r={result} />
            {hasNext && <EnterForNext onNext={next} />}
            {hasNext ? (
              <div className="flex items-center gap-4">
                <Button kind="primary" onClick={next}>
                  Next sentence
                </Button>
                <span className="flex items-center gap-1.5 text-xs text-ink-muted">
                  <Kbd>Enter</Kbd>
                  <span>continues</span>
                </span>
              </div>
            ) : (
              allDone && (
                <NextStep
                  primaryTo="/listen"
                  primaryLabel="Back to Hören"
                  message={
                    <p className="num font-semibold text-ink">
                      All {n} done for today. {rightCount} of {n} {n === 1 ? 'sentence' : 'sentences'} fully right.
                    </p>
                  }
                />
              )
            )}
          </div>
        ) : (
          <div className="flex flex-col gap-3">
            <div
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault()
                  submit()
                }
              }}
            >
              <GermanField value={typed} onChange={setTyped} label="Write what you hear" placeholder="Write what you hear in German" autoFocus />
            </div>
            <div className="flex items-center gap-4 pt-1">
              <Button kind="primary" onClick={submit} disabled={!typed.trim() || check.isPending}>
                Check
              </Button>
              <span className="flex items-center gap-1.5 text-xs text-ink-muted">
                <Kbd>Enter</Kbd>
                <span>checks ·</span>
                <Kbd>Enter</Kbd>
                <span>again moves on</span>
              </span>
            </div>
            {check.isError && <p className="text-sm text-fix">{(check.error as Error).message}</p>}
          </div>
        )}
      </div>
    </Column>
  )
}
