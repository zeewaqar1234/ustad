import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { GermanField } from '../../components/GermanField'
import { RedPen } from '../../components/RedPen'
import { Button, Card, Column, NextStep, PageHeader, SectionTitle, SessionProgress } from '../../components/ui'
import { api } from '../../lib/api'
import type { PlacementResult, PlacementTest } from '../../lib/grammar'

function ResultView({ r }: { r: PlacementResult }) {
  const bands = Object.entries(r.by_band).filter(([, v]) => v.total > 0)
  return (
    <Column>
      <PageHeader
        title={r.level_band ? `Placement: working on ${r.level_band}` : 'Placement: not placed yet'}
        subtitle="App placement only, not an official CEFR result."
      />
      <div className="flex flex-col gap-6">
        <Card className="bg-note/70 text-sm text-ink">
          {r.items_marked} {r.items_marked === 1 ? 'item' : 'items'} marked as known. They skip teaching and come back for a check later.
        </Card>

        <section className="flex flex-col gap-2.5">
          <SectionTitle>Writing sample</SectionTitle>
          <RedPen grade={r.writing} />
        </section>

        <details className="rounded-lg border border-line bg-surface p-5">
          <summary className="cursor-pointer text-sm font-semibold text-ink">Breakdown by band and question</summary>
          <div className="mt-4 flex flex-col gap-4">
            {bands.length > 0 && (
              <ul className="num grid grid-cols-3 gap-3">
                {bands.map(([band, v]) => (
                  <li key={band} className="rounded-md border border-line bg-canvas p-3 text-center text-sm">
                    <span className="font-semibold text-ink">{band}</span>{' '}
                    <span className="font-mono text-ink-secondary">
                      {v.correct}/{v.total}
                    </span>
                  </li>
                ))}
              </ul>
            )}
            <ol className="divide-y divide-line overflow-hidden rounded-md border border-line text-sm">
              {r.results.map((x, i) => (
                <li key={x.id} className="flex items-baseline gap-2.5 px-3.5 py-2.5" lang="de">
                  <span className="num w-6 shrink-0 font-mono text-xs text-ink-muted">{i + 1}.</span>
                  <span className={`w-4 shrink-0 font-semibold ${x.ok ? 'text-ok' : 'text-fix'}`} aria-label={x.ok ? 'right' : 'wrong'}>
                    {x.ok ? '✓' : '✗'}
                  </span>
                  <span className="min-w-0 break-words font-german text-base">
                    <span className={x.ok ? 'font-semibold text-ok' : 'text-fix line-through'}>{x.given || '(nothing)'}</span>
                    {!x.ok && <span className="font-semibold text-ok"> → {x.expected}</span>}
                  </span>
                </li>
              ))}
            </ol>
          </div>
        </details>

        <NextStep
          primaryTo="/"
          primaryLabel="Back to Today"
          secondary={
            <Button kind="secondary" to="/progress">
              See your level on Fortschritt
            </Button>
          }
        />
      </div>
    </Column>
  )
}

export function Placement() {
  const qc = useQueryClient()
  const { data, error } = useQuery({
    queryKey: ['placement'],
    queryFn: () => api<PlacementTest>('/api/placement'),
    refetchOnWindowFocus: false,
  })
  const [started, setStarted] = useState(false)
  const [step, setStep] = useState(0)
  const [answers, setAnswers] = useState<Record<string, string>>({})
  const [writing, setWriting] = useState('')
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState<string | null>(null)
  const [result, setResult] = useState<PlacementResult | null>(null)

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
        <p className="text-sm text-ink-muted">Loading placement test…</p>
      </Column>
    )
  }
  if (result) return <ResultView r={result} />

  const total = data.items.length + 1
  if (!started) {
    return (
      <Column>
        <PageHeader
          backTo="/settings"
          backLabel="Settings"
          title="Placement test"
          subtitle={`${data.items.length} short questions and one writing sample. No timer and no feedback until the end.`}
        />
        <div className="flex flex-col gap-5">
          <Card className="flex flex-col gap-3">
            <p className="text-sm leading-relaxed text-ink-secondary">
              Use I don’t know for anything you do not recognise. Skipping uncertain items gives a cleaner starting band than guessing.
            </p>
            {data.last_result && (
              <p className="text-sm text-ink">
                Last result: <span className="font-semibold">{data.last_result.level_band ? `${data.last_result.level_band} stage` : 'Not placed'}</span>. Taking it again replaces your current stage.
              </p>
            )}
          </Card>
          <div>
            <Button kind="primary" onClick={() => setStarted(true)}>
              Start placement test
            </Button>
          </div>
        </div>
      </Column>
    )
  }

  async function submit() {
    setBusy(true)
    setErr(null)
    try {
      const r = await api<PlacementResult>('/api/placement', { answers, writing })
      setResult(r)
      qc.invalidateQueries({ queryKey: ['placement'] })
      qc.invalidateQueries({ queryKey: ['patterns'] })
      qc.invalidateQueries({ queryKey: ['daily'] })
      qc.invalidateQueries({ queryKey: ['readiness'] })
    } catch (e) {
      setErr((e as Error).message)
    } finally {
      setBusy(false)
    }
  }

  const item = data.items[step]

  if (!item) {
    return (
      <Column>
        <PageHeader title="Placement test" subtitle={`Final step: writing sample · Question ${step + 1} of ${total} · No timer.`} />
        <div className="flex flex-col gap-5">
          <SessionProgress done={step} total={total} label="Placement progress" />
          <Card className="flex flex-col gap-1.5">
            <p className="text-xs font-semibold text-ink-muted">Writing sample</p>
            <p className="text-base text-ink">{data.writing.prompt_en}</p>
            <p className="text-xs text-ink-muted">Write at least {data.writing.min_sentences} sentences.</p>
          </Card>
          <div className="flex flex-col gap-3">
            <GermanField value={writing} onChange={setWriting} label="Writing sample in German" multiline rows={6} disabled={busy} autoFocus />
            {busy && <p className="text-sm text-ink-secondary">Grading your placement test…</p>}
            {err && <p className="text-sm text-fix">Error: {err}</p>}
            <div className="flex gap-3">
              <Button kind="primary" onClick={submit} disabled={busy || !writing.trim()}>
                Finish test
              </Button>
              <Button onClick={() => setStep(step - 1)} disabled={busy || step === 0}>
                Previous question
              </Button>
            </div>
          </div>
        </div>
      </Column>
    )
  }

  const value = answers[item.id] ?? ''
  const set = (v: string) => setAnswers((a) => ({ ...a, [item.id]: v }))
  return (
    <Column>
      <PageHeader title="Placement test" subtitle={`Question ${step + 1} of ${total} · No timer.`} />
      <div className="flex flex-col gap-5">
        <SessionProgress done={step} total={total} label={`Band ${item.band}`} />
        <Card className="flex flex-col gap-1.5">
          <p className="font-german text-[1.4rem] font-medium leading-snug text-ink" lang="de">
            {item.prompt}
          </p>
          {item.hint && <p className="text-sm text-ink-secondary">{item.hint}</p>}
        </Card>
        <div className="flex flex-col gap-3">
          {item.mode === 'choice' ? (
            <div className="flex flex-col gap-2" role="radiogroup" aria-label="Choices">
              {item.choices.map((c) => (
                <button
                  key={c}
                  type="button"
                  role="radio"
                  aria-checked={value === c}
                  onClick={() => set(c)}
                  lang="de"
                  className={`font-german rounded-lg border px-4 py-3 text-left text-[1.15rem] transition-colors duration-150 ${
                    value === c
                      ? 'border-ink bg-ink font-semibold text-white'
                      : 'border-line-strong bg-surface text-ink hover:border-ink hover:bg-canvas'
                  }`}
                >
                  {value === c && <span className="sr-only">Selected: </span>}
                  {c}
                </button>
              ))}
            </div>
          ) : (
            <GermanField key={item.id} value={value} onChange={set} label="Your answer in German" placeholder="Type in German" autoFocus />
          )}
          <div className="flex gap-3 pt-1">
            <Button kind="primary" onClick={() => setStep(step + 1)}>
              {value.trim() ? 'Next' : 'I don’t know'}
            </Button>
            <Button onClick={() => setStep(step - 1)} disabled={step === 0}>
              Previous question
            </Button>
          </div>
        </div>
      </div>
    </Column>
  )
}
