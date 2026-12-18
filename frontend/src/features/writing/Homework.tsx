import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { GermanField } from '../../components/GermanField'
import { RedPen } from '../../components/RedPen'
import { Button, Card, Column, Kbd, NextStep, PageHeader, SectionTitle } from '../../components/ui'
import { useActiveTime } from '../../lib/activeTime'
import { api } from '../../lib/api'
import { shortDate, type Homework as Hw, type WritingGrade } from '../../lib/grammar'
import { GLOSSARY, SKILL_COLOR } from '../../lib/ui'
import { countWords } from '../../lib/words'

function scoreText(g: WritingGrade | null): string {
  if (!g) return 'Not submitted'
  return g.score_10 === null ? 'No score' : `${g.score_10}/10`
}

/** Cmd+Enter or Ctrl+Enter submits from inside a multi-line field. */
function onSubmitKey(submit: () => void) {
  return (e: React.KeyboardEvent) => {
    if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) {
      e.preventDefault()
      submit()
    }
  }
}

function WordCount({ text }: { text: string }) {
  const n = countWords(text)
  return (
    <div className="num flex items-center justify-between text-xs text-ink-muted">
      <span>
        {n} {n === 1 ? 'word' : 'words'}
      </span>
      <span className="flex items-center gap-1.5">
        <Kbd>⌘ Enter</Kbd>
        <span>submits</span>
      </span>
    </div>
  )
}

function Busy() {
  return <p className="text-sm text-ink-secondary">Checking your German…</p>
}

function Today() {
  const qc = useQueryClient()
  const { data, error } = useQuery({ queryKey: ['homework', 'today'], queryFn: () => api<Hw>('/api/homework/today') })
  const [text, setText] = useState('')
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState<string | null>(null)
  const active = useActiveTime()

  if (error) return <p className="text-sm text-fix">Error: {(error as Error).message}</p>
  if (!data) return <p className="text-sm text-ink-muted">Loading today’s prompt…</p>

  /** `id` is null until Zee starts: create today's row first (POST is idempotent), then send. */
  async function send(suffix: 'submit' | 'regrade', body: unknown) {
    setBusy(true)
    setErr(null)
    try {
      let id = data!.id
      if (id === null) id = (await api<Hw>('/api/homework/today', {})).id
      const r = await api<Hw>(`/api/homework/${id}/${suffix}`, body)
      qc.setQueryData(['homework', 'today'], r)
      qc.invalidateQueries({ queryKey: ['homework'] })
      qc.invalidateQueries({ queryKey: ['mistakes'] })
    } catch (e) {
      setErr((e as Error).message)
    } finally {
      setBusy(false)
    }
  }

  const open = !data.grade
  return (
    <section className="flex flex-col gap-4">
      <SectionTitle>Today’s homework</SectionTitle>
      <Card className="bg-note/60 p-5">
        <p className="text-xs font-semibold" style={{ color: SKILL_COLOR.write }}>
          Writing prompt
        </p>
        <p className="mt-1.5 text-[1.02rem] leading-relaxed text-ink">{data.prompt}</p>
      </Card>

      {open ? (
        <form
          className="flex flex-col gap-3"
          onSubmit={(e) => {
            e.preventDefault()
            if (text.trim() && !busy) void send('submit', { text, elapsed_ms: active.read() })
          }}
          onKeyDown={onSubmitKey(() => {
            if (text.trim() && !busy) void send('submit', { text, elapsed_ms: active.read() })
          })}
        >
          <GermanField
            value={text}
            onChange={(v) => {
              active.touch()
              setText(v)
            }}
            label="Your homework in German"
            placeholder="Schreib hier auf Deutsch…"
            multiline
            rows={6}
            disabled={busy}
          />
          <WordCount text={text} />
          {busy && <Busy />}
          {err && <p className="text-sm text-fix">Error: {err}</p>}
          <div className="pt-1">
            <Button kind="primary" type="submit" disabled={!text.trim() || busy}>
              Submit homework
            </Button>
          </div>
        </form>
      ) : (
        <div className="flex flex-col gap-4">
          <RedPen grade={data.grade!} />
          {data.status === 'lt_only' && (
            <div className="flex flex-col gap-2">
              {busy && <Busy />}
              {err && <p className="text-sm text-fix">Error: {err}</p>}
              <div>
                <Button onClick={() => send('regrade', {})} disabled={busy}>
                  Grade again with the tutor
                </Button>
              </div>
            </div>
          )}
          <NextStep message={<p className="text-sm text-ink-secondary">Homework done. Any slips are logged in Ghalti and return as cards.</p>} />
        </div>
      )}
    </section>
  )
}

function Tagebuch() {
  const qc = useQueryClient()
  const [text, setText] = useState('')
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState<string | null>(null)
  const [result, setResult] = useState<Hw | null>(null)
  const active = useActiveTime()

  async function send() {
    setBusy(true)
    setErr(null)
    try {
      const r = await api<Hw>('/api/homework/tagebuch', { text, elapsed_ms: active.read() })
      setResult(r)
      qc.invalidateQueries({ queryKey: ['homework', 'history'] })
      qc.invalidateQueries({ queryKey: ['mistakes'] })
    } catch (e) {
      setErr((e as Error).message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <section className="flex flex-col gap-4 border-t border-line pt-7">
      <SectionTitle hint={`Tagebuch: ${GLOSSARY.Tagebuch}. Write freely about your day for red-pen feedback.`}>
        Tagebuch
      </SectionTitle>
      {result?.grade ? (
        <div className="flex flex-col gap-4">
          <RedPen grade={result.grade} />
          <NextStep
            message={<p className="font-semibold text-ink">Entry corrected.</p>}
            secondary={
              <Button
                kind="secondary"
                onClick={() => {
                  setResult(null)
                  setText('')
                }}
              >
                Write another entry
              </Button>
            }
          />
        </div>
      ) : (
        <form
          className="flex flex-col gap-3"
          onSubmit={(e) => {
            e.preventDefault()
            if (text.trim() && !busy) void send()
          }}
          onKeyDown={onSubmitKey(() => {
            if (text.trim() && !busy) void send()
          })}
        >
          <GermanField
            value={text}
            onChange={(v) => {
              active.touch()
              setText(v)
            }}
            label="Tagebuch entry in German"
            placeholder="Heute habe ich…"
            multiline
            rows={5}
            disabled={busy}
          />
          <WordCount text={text} />
          {busy && <Busy />}
          {err && <p className="text-sm text-fix">Error: {err}</p>}
          <div className="pt-1">
            <Button type="submit" disabled={!text.trim() || busy}>
              Correct my entry
            </Button>
          </div>
        </form>
      )}
    </section>
  )
}

function History() {
  const { data } = useQuery({ queryKey: ['homework', 'history'], queryFn: () => api<Hw[]>('/api/homework') })
  const [open, setOpen] = useState<number | null>(null)
  const rows = (data ?? []).filter((h) => h.grade && h.id !== null)
  if (rows.length === 0) return null
  return (
    <section className="flex flex-col gap-3 border-t border-line pt-7">
      <SectionTitle meta={`${rows.length}`}>History</SectionTitle>
      <div className="flex flex-col gap-2.5">
        {rows.map((h) => {
          const isOpen = open === h.id
          return (
            <div key={h.id} className="overflow-hidden rounded-lg border border-line bg-surface">
              <button
                type="button"
                onClick={() => setOpen(isOpen ? null : h.id)}
                aria-expanded={isOpen}
                className="flex w-full items-center justify-between gap-4 px-5 py-3.5 text-left text-sm transition-colors duration-150 hover:bg-canvas/50"
              >
                <span className="font-medium text-ink">
                  {shortDate(h.assigned)} · {h.kind === 'tagebuch' ? 'Tagebuch' : 'Homework'}
                </span>
                <span className="num flex items-center gap-3">
                  <span className="font-mono text-xs font-semibold text-ink">{scoreText(h.grade)}</span>
                  <span className="text-xs text-ink-muted underline decoration-line-strong underline-offset-4">
                    {isOpen ? 'Hide' : 'Show'}
                  </span>
                </span>
              </button>
              {isOpen && h.grade && (
                <div className="border-t border-line bg-canvas/40 p-4">
                  <RedPen grade={h.grade} />
                </div>
              )}
            </div>
          )
        })}
      </div>
    </section>
  )
}

export function Homework() {
  return (
    <Column>
      <PageHeader title="Schreiben" subtitle="Daily homework, free Tagebuch entries, and past red-pen corrections." />
      <div className="flex flex-col gap-8">
        <Today />
        <Tagebuch />
        <History />
      </div>
    </Column>
  )
}
