import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useEffect, useRef, useState } from 'react'
import { useParams, useSearchParams } from 'react-router'
import { Diff } from '../../components/Diff'
import { GermanField } from '../../components/GermanField'
import { RedPen } from '../../components/RedPen'
import { Button, Card, Column, Kbd, NextStep, PageHeader, SessionProgress, Verdict } from '../../components/ui'
import { UmlautKeys } from '../../components/UmlautKeys'
import { api } from '../../lib/api'
import {
  tokenAnswer,
  type Drill,
  type DrillResult,
  type DrillRound,
  type RoundResult,
} from '../../lib/grammar'
import { insertAt } from '../../lib/insertAt'
import { buttonClass, SKILL_COLOR } from '../../lib/ui'
import { TokenBuilder } from './TokenBuilder'

const TYPE_LABEL: Record<string, string> = {
  surgery: 'Sentence surgery',
  transform: 'Transform',
  tense_shift: 'Tense shift',
  error_spot: 'Error spot',
  fill: 'Fill the gaps',
  free: 'Your own sentence',
}

/** Fill drill: prompt split on ___ with one compact inline input per gap. */
function Blanks(props: { prompt: string; values: string[]; onChange: (v: string[]) => void }) {
  const parts = props.prompt.split('___')
  const refs = useRef<(HTMLInputElement | null)[]>([])
  const [focus, setFocus] = useState(0)
  function set(i: number, v: string) {
    const next = [...props.values]
    next[i] = v
    props.onChange(next)
  }
  return (
    <div className="flex flex-col gap-3">
      <p className="font-german rounded-lg border border-line bg-surface px-5 py-4 text-[1.25rem] leading-[2.2] text-ink" lang="de">
        {parts.map((p, i) => (
          <span key={i}>
            {p}
            {i < parts.length - 1 && (
              <input
                ref={(el) => {
                  refs.current[i] = el
                }}
                value={props.values[i] ?? ''}
                onChange={(e) => set(i, e.target.value)}
                onFocus={() => setFocus(i)}
                lang="de"
                autoComplete="off"
                autoCorrect="off"
                autoCapitalize="off"
                spellCheck={false}
                aria-label={`Gap ${i + 1}`}
                className="mx-1.5 w-20 rounded-sm border-b-2 border-ink bg-canvas px-1.5 py-0.5 text-center font-german text-[1.15rem] text-ink focus:bg-accent-soft/40 focus:outline-none"
              />
            )}
          </span>
        ))}
      </p>
      <UmlautKeys onKey={(ch) => set(focus, insertAt(refs.current[focus] ?? null, props.values[focus] ?? '', ch))} />
    </div>
  )
}

function Result({ drill, r, given }: { drill: Drill; r: DrillResult; given: string }) {
  if (drill.type === 'free') {
    return (
      <div className="flex flex-col gap-3">
        <Verdict tone={r.correct ? 'ok' : 'fix'}>{r.correct ? 'Right.' : 'Not right.'}</Verdict>
        {r.missing && r.missing.length > 0 && (
          <p className="text-sm text-ink-secondary">
            Missing: <span lang="de" className="font-german font-semibold text-ink">{r.missing.join(', ')}</span>
          </p>
        )}
        {r.grade && <RedPen grade={r.grade} />}
      </div>
    )
  }
  const tone = r.correct ? (r.verdict === 'close' ? 'warn' : 'ok') : 'fix'
  const label = tone === 'ok' ? 'Right.' : tone === 'warn' ? 'Almost right. Small slip below.' : 'Not right.'
  return (
    <div className="animate-fade flex flex-col gap-3 rounded-lg border border-line bg-surface p-5">
      <Verdict tone={tone}>{label}</Verdict>
      {r.blanks ? (
        <ol className="flex flex-col gap-1.5 text-sm">
          {r.blanks.map((b, i) => (
            <li key={i} lang="de" className="flex items-baseline gap-2">
              <span className="num font-mono text-xs text-ink-muted">{i + 1}.</span>
              <span className={b.ok ? 'font-semibold text-ok' : 'font-semibold text-fix'} aria-label={b.ok ? 'right' : 'wrong'}>
                {b.ok ? '✓' : '✗'}
              </span>
              <span className={`font-german text-base ${b.ok ? 'font-semibold text-ok' : 'text-fix line-through'}`}>
                {b.given || '(nothing)'}
              </span>
              {!b.ok && (
                <>
                  <span className="text-xs text-ink-muted">→</span>
                  <span className="font-german text-base font-semibold text-ok">{b.expected}</span>
                </>
              )}
            </li>
          ))}
        </ol>
      ) : (
        r.verdict !== 'exact' && (
          <div>
            <p className="text-xs font-medium text-ink-muted">Your answer</p>
            <p className="font-mono text-sm text-ink" lang="de">
              {given || '(nothing)'}
            </p>
          </div>
        )
      )}
      {(r.verdict !== 'exact' || r.blanks) && r.expected && (
        <div className="border-t border-line pt-3">
          <p className="text-xs font-medium text-ink-muted">Expected</p>
          <p className="font-german mt-1 text-lg font-semibold text-ok" lang="de">
            {r.expected}
          </p>
        </div>
      )}
      {given && r.diff && r.diff.length > 0 && r.verdict !== 'exact' && (
        <div className="rounded-md border border-line bg-canvas px-4 py-3">
          <Diff parts={r.diff} />
        </div>
      )}
      {r.notes && r.notes.length > 0 && (
        <ul className="list-disc pl-5 text-sm text-ink-secondary">
          {r.notes.map((n) => (
            <li key={n}>{n}</li>
          ))}
        </ul>
      )}
      {r.explain && <p className="text-sm leading-relaxed text-ink-secondary">{r.explain}</p>}
    </div>
  )
}

export function Drills() {
  const { code = '' } = useParams()
  const qc = useQueryClient()
  const limit = useSearchParams()[0].get('limit')
  const { data, error } = useQuery({
    queryKey: ['drills', code, limit],
    queryFn: () => api<DrillRound>(`/api/drills/${code}${limit ? `?limit=${encodeURIComponent(limit)}` : ''}`),
    staleTime: Infinity,
    refetchOnWindowFocus: false,
  })
  const [idx, setIdx] = useState(0)
  const [text, setText] = useState('')
  const [placed, setPlaced] = useState<number[]>([])
  const [blanks, setBlanks] = useState<string[]>([])
  const [result, setResult] = useState<DrillResult | null>(null)
  const [given, setGiven] = useState('')
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState<string | null>(null)
  const [round, setRound] = useState<RoundResult | null>(null)
  const [limitedDone, setLimitedDone] = useState(false)
  const shownAt = useRef(0)

  const drill = data?.drills[idx]
  useEffect(() => {
    shownAt.current = Date.now()
  }, [drill?.id])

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
        <p className="text-sm text-ink-muted">Loading drills…</p>
      </Column>
    )
  }

  async function submit(empty = false) {
    if (!drill) return
    const answer = empty ? '' : drill.mode === 'tokens' ? tokenAnswer(drill.tokens, placed) : text
    const answers = empty ? [] : drill.mode === 'blanks' ? blanks.map((b) => b.trim()) : []
    setBusy(true)
    setErr(null)
    try {
      const r = await api<DrillResult>('/api/drills/answer', {
        drill_id: drill.id,
        answer,
        answers,
        elapsed_ms: Date.now() - shownAt.current,
      })
      setGiven(drill.mode === 'blanks' ? answers.join(' / ') : answer)
      setResult(r)
    } catch (e) {
      setErr((e as Error).message)
    } finally {
      setBusy(false)
    }
  }

  async function next() {
    setResult(null)
    setText('')
    setPlaced([])
    setBlanks([])
    setErr(null)
    if (idx + 1 < data!.drills.length) {
      setIdx(idx + 1)
      return
    }
    if (data!.limited) {
      setLimitedDone(true)
      qc.removeQueries({ queryKey: ['drills', code] })
      return
    }
    setBusy(true)
    try {
      const r = await api<RoundResult>(`/api/drills/${code}/finish`, { started: data!.started })
      setRound(r)
      qc.invalidateQueries({ queryKey: ['patterns'] })
      qc.invalidateQueries({ queryKey: ['pattern', code] })
      qc.removeQueries({ queryKey: ['drills', code] })
    } catch (e) {
      setErr((e as Error).message)
    } finally {
      setBusy(false)
    }
  }

  if (limitedDone) {
    return (
      <Column>
        <PageHeader backTo={`/grammar/${code}`} backLabel="Pattern" title={data.title} subtitle="Repair drills" />
        <NextStep message={<p className="font-semibold text-ink">Done. {data.drills.length} answered.</p>} />
      </Column>
    )
  }

  if (round) {
    return (
      <Column>
        <PageHeader backTo={`/grammar/${code}`} backLabel="Pattern" title={data.title} subtitle="Drills complete" />
        <NextStep
          message={
            <div className="flex flex-col gap-2">
              <p className="num font-semibold text-ink">
                {Math.round(round.pct * round.total)} of {round.total} right first time.
              </p>
              {round.newly_done ? (
                <p className="text-sm font-medium text-ok">Pattern marked done. Next pattern unlocked.</p>
              ) : (
                !round.done && (
                  <>
                    <p className="text-sm text-ink-secondary">Not done yet. Try another round later.</p>
                    <details className="text-xs text-ink-muted">
                      <summary className="cursor-pointer font-semibold text-ink-secondary">How a pattern counts as done</summary>
                      <p className="mt-1">80% right first time in one round marks the pattern done.</p>
                    </details>
                  </>
                )
              )}
            </div>
          }
          primaryTo="/grammar"
          primaryLabel={round.newly_done ? 'Next pattern' : 'Back to Grammatik'}
        />
      </Column>
    )
  }

  if (!drill) {
    return (
      <Column>
        <p className="text-sm text-ink-muted">No drills for this pattern.</p>
      </Column>
    )
  }
  const isFree = drill.type === 'free'
  const canCheck =
    drill.mode === 'tokens'
      ? placed.length > 0
      : drill.mode === 'blanks'
        ? blanks.some((b) => b.trim())
        : text.trim() !== ''

  return (
    <Column>
      <PageHeader
        backTo={`/grammar/${code}`}
        backLabel="Pattern"
        title={data.title}
        subtitle={`Drill round · Question ${idx + 1} of ${data.drills.length}`}
      />

      <div className="flex flex-col gap-5">
        <SessionProgress done={idx + (result ? 1 : 0)} total={data.drills.length} label={TYPE_LABEL[drill.type] ?? drill.type} />

        <Card className="flex flex-col gap-2">
          <p className="text-xs font-semibold" style={{ color: SKILL_COLOR.grammar }}>
            {TYPE_LABEL[drill.type] ?? drill.type}
          </p>
          <p className="text-sm text-ink-secondary">{drill.instruction}</p>
          {drill.mode === 'tokens' && <p className="font-serif mt-1 text-[1.35rem] font-medium text-ink">{drill.prompt}</p>}
          {drill.mode === 'type' && drill.prompt && (
            <p className="font-german mt-1 text-[1.35rem] font-medium text-ink" lang="de">
              {drill.prompt}
            </p>
          )}
          {drill.hint && <p className="text-xs text-ink-muted">{drill.hint}</p>}
        </Card>

        {result ? (
          <div className="flex flex-col gap-4">
            <Result drill={drill} r={result} given={given} />
            {err && <p className="text-sm text-fix">Error: {err}</p>}
            <div className="flex items-center gap-4">
              <button onClick={next} disabled={busy} autoFocus className={buttonClass('primary')}>
                {idx + 1 < data.drills.length ? 'Next question' : busy ? 'Saving…' : 'Finish round'}
              </button>
              <span className="flex items-center gap-1.5 text-xs text-ink-muted">
                <Kbd>Enter</Kbd>
                <span>continues</span>
              </span>
            </div>
          </div>
        ) : (
          <form
            className="flex flex-col gap-3"
            onSubmit={(e) => {
              e.preventDefault()
              if (canCheck && !busy) void submit()
            }}
          >
            {drill.mode === 'tokens' && (
              <TokenBuilder tokens={drill.tokens} placed={placed} onChange={setPlaced} disabled={busy} />
            )}
            {drill.mode === 'blanks' && <Blanks prompt={drill.prompt} values={blanks} onChange={setBlanks} />}
            {drill.mode === 'type' && (
              <GermanField
                value={text}
                onChange={setText}
                label="Your answer in German"
                placeholder={isFree ? 'One sentence in German' : 'Type in German'}
                multiline={isFree}
                rows={3}
                disabled={busy}
                autoFocus
              />
            )}
            {busy && isFree && <p className="text-sm text-ink-secondary">Checking your sentence…</p>}
            {err && <p className="text-sm text-fix">Error: {err}</p>}
            <div className="flex flex-wrap items-center gap-3 pt-1">
              <Button kind="primary" type="submit" disabled={!canCheck || busy}>
                Check
              </Button>
              {isFree ? (
                <Button disabled={busy} onClick={() => next()}>
                  I don’t know
                </Button>
              ) : (
                <Button disabled={busy} onClick={() => submit(true)}>
                  I don’t know
                </Button>
              )}
              <span className="ml-auto flex items-center gap-1.5 text-xs text-ink-muted">
                {drill.mode === 'type' && isFree ? (
                  <span>Click Check to submit</span>
                ) : (
                  <>
                    <Kbd>Enter</Kbd>
                    <span>checks</span>
                  </>
                )}
              </span>
            </div>
          </form>
        )}
      </div>
    </Column>
  )
}
