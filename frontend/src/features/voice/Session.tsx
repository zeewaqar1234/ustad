import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useEffect, useRef, useState } from 'react'
import { useParams } from 'react-router'
import { marked } from '../../components/marked'
import { Button, Card, NextStep, Page, PageHeader, SectionTitle, TutorNote } from '../../components/ui'
import { api } from '../../lib/api'
import { humanTag } from '../../lib/grammar'
import { speak } from '../../lib/tts'
import type { ReviewLine, ShadowResult, Turn, VoiceSession } from '../../lib/voice'
import { ShadowScore } from './ShadowScore'
import { TalkInput, type SendMeta } from './TalkInput'
import { useVoiceSettings } from './useVoiceSettings'

function Note({ children }: { children: React.ReactNode }) {
  return (
    <p className="rounded-md border border-dashed border-line-strong bg-canvas px-4 py-2 text-center text-xs text-ink-secondary">
      {children}
    </p>
  )
}

function TutorBubble({ t }: { t: Turn }) {
  const [gloss, setGloss] = useState(false)
  if (t.tutor_status === 'offline') return <Note>Tutor offline. Your turn is saved; end-of-session review still works.</Note>
  if (!t.reply_de) return null
  return (
    <div className="animate-fade flex max-w-[82%] flex-col gap-1.5 self-start">
      <div className="rounded-lg border border-line bg-surface px-4 py-3.5">
        <p className="mb-1 text-[11px] font-semibold text-ink-muted">Ustad</p>
        <p className="font-german text-[1.12rem] leading-relaxed text-ink" lang="de">
          {t.reply_de}
        </p>
        {gloss && t.reply_en && (
          <p className="mt-2 border-t border-line pt-2 text-sm text-ink-secondary">{t.reply_en}</p>
        )}
        <div className="mt-2.5 flex items-center gap-4 text-xs">
          <button
            type="button"
            onClick={() => speak(t.reply_de ?? '')}
            className="font-medium text-ink-secondary underline decoration-line-strong underline-offset-4 hover:text-ink hover:decoration-ink"
          >
            Play
          </button>
          {t.reply_en && (
            <button
              type="button"
              onClick={() => setGloss((g) => !g)}
              className="font-medium text-ink-secondary underline decoration-line-strong underline-offset-4 hover:text-ink hover:decoration-ink"
            >
              {gloss ? 'Hide English' : 'Show English'}
            </button>
          )}
        </div>
        {t.needs_review && <p className="mt-1.5 text-xs text-warn">Not confirmed by LanguageTool.</p>}
      </div>
    </div>
  )
}

// No grading during the talk: Zee's bubble shows only what was said.
function ZeeBubble({ t }: { t: Turn }) {
  return (
    <div className="animate-fade max-w-[82%] self-end rounded-lg border border-ink bg-note/70 px-4 py-3.5">
      <p className="font-german text-[1.12rem] leading-relaxed text-ink" lang="de">
        {t.user}
      </p>
      <p className="mt-1.5 text-right text-[11px] text-ink-muted">{t.input_mode === 'text' ? 'Typed' : 'Spoken'}</p>
    </div>
  )
}

function Grading() {
  return (
    <Card className="p-4" >
      <p className="text-sm font-semibold text-ink" role="status">
        Ustad is checking your German.
      </p>
      <p className="mt-1 text-xs text-ink-secondary">All your lines are reviewed together now.</p>
    </Card>
  )
}

function Typing() {
  return (
    <p className="self-start text-xs text-ink-muted" role="status">
      Ustad is replying…
    </p>
  )
}

function BetterLine(props: { sid: number; line: ReviewLine; ltOnly: boolean; showFluency: boolean }) {
  const { sid, line, ltOnly, showFluency } = props
  const [shadow, setShadow] = useState(false)
  const [res, setRes] = useState<ShadowResult | null>(null)
  const [err, setErr] = useState<string | null>(null)
  const same = line.better === line.said

  async function check(text: string, meta: SendMeta) {
    setErr(null)
    try {
      setRes(await api<ShadowResult>('/api/voice/shadow', { session_id: sid, turn: line.turn, transcript: text, ...meta }))
      return true
    } catch (e) {
      setErr((e as Error).message)
      return false
    }
  }

  return (
    <li className="animate-fade flex flex-col gap-3.5 rounded-lg border border-line bg-surface p-5">
      <div>
        <p className="text-xs font-semibold text-ink-muted">You said</p>
        <p className="font-german mt-1 text-[1.15rem] leading-relaxed text-ink" lang="de">
          {marked(line.said, [...line.errors].sort((a, b) => a.start - b.start))}
        </p>
      </div>
      <div className="rounded-md border border-line bg-canvas px-4 py-3">
        <p className="text-xs font-semibold text-ink-secondary">
          {ltOnly
            ? same
              ? 'No LanguageTool flags. The tutor may still find errors.'
              : 'LanguageTool suggestion'
            : !line.graded
              ? 'Not graded: the tutor skipped this line. Review again to retry.'
              : same
                ? 'Natural as said'
                : 'Say it better'}
        </p>
        <p className="font-german mt-1 text-[1.15rem] font-semibold text-ok" lang="de">
          {line.better}
        </p>
        {line.needs_review && !ltOnly && <p className="mt-1 text-xs text-warn">Not confirmed by LanguageTool.</p>}
      </div>
      {line.errors.length > 0 && (
        <ol className="flex flex-col gap-1.5 border-t border-line pt-3 text-sm">
          {line.errors.map((e, i) => (
            <li key={i} className="flex items-baseline gap-2.5">
              <span className="num font-mono text-xs font-semibold text-fix">{i + 1}.</span>
              <div>
                <span lang="de" className="font-german text-base">
                  <del className="text-fix">{e.span}</del>
                  <span className="mx-1.5 font-sans text-xs text-ink-muted">→</span>
                  <strong className="font-semibold text-ok">{e.fix}</strong>
                </span>
                <span className="ml-2 text-ink-secondary">{e.reason_en}</span>
                <span className="ml-1.5 text-xs text-ink-muted">({humanTag(e.tag)})</span>
              </div>
            </li>
          ))}
        </ol>
      )}
      <div className="flex gap-2">
        <Button onClick={() => speak(line.better)} className="py-1.5 text-xs">
          Play
        </Button>
        <Button onClick={() => setShadow((s) => !s)} className="py-1.5 text-xs">
          {shadow ? 'Close' : 'Shadow this line'}
        </Button>
      </div>
      {shadow && (res ? <ShadowScore r={res} showFluency={showFluency} /> : <TalkInput sendLabel="Check" onSend={check} />)}
      {err && <p className="text-xs font-semibold text-fix">Error: {err}. Your text is kept; try again.</p>}
    </li>
  )
}

function Review(props: { data: VoiceSession; showFluency: boolean; busy: boolean; retry: () => void }) {
  const { data, showFluency, busy, retry } = props
  const lines = data.review?.lines ?? []
  const ltOnly = data.status === 'lt_only'
  const sum = data.review?.summary
  return (
    <section className="flex flex-col gap-4 pt-2">
      <SectionTitle>Say it better</SectionTitle>
      {sum && sum.graded > 0 && !ltOnly && (
        <Card className="p-4">
          <p className="num text-sm font-semibold text-ink">
            {sum.clean} of {sum.graded} {sum.graded === 1 ? 'line' : 'lines'} without errors
            {sum.lines > sum.graded && <span className="font-normal text-ink-muted"> ({sum.lines} spoken)</span>}
          </p>
        </Card>
      )}
      {ltOnly && (
        <div className="flex flex-col gap-2.5 rounded-lg border border-warn-line bg-warn-soft p-4 text-sm text-warn">
          <p>Tutor offline: LanguageTool check only. Not added to the Ghalti register yet.</p>
          <div>
            <Button onClick={retry} disabled={busy}>
              Review again
            </Button>
          </div>
        </div>
      )}
      {data.review?.teaching_points.length ? (
        <TutorNote label="Key takeaways">
          <ul className="ml-4 list-disc space-y-1 text-sm">
            {data.review.teaching_points.map((p) => (
              <li key={p}>{p}</li>
            ))}
          </ul>
        </TutorNote>
      ) : null}
      {lines.length ? (
        <ol className="flex flex-col gap-3.5">
          {lines.map((l) => (
            <BetterLine key={l.turn} sid={data.id} line={l} ltOnly={ltOnly} showFluency={showFluency} />
          ))}
        </ol>
      ) : (
        <p className="text-sm text-ink-muted">Nothing said in this session.</p>
      )}
      <NextStep primaryTo="/voice" primaryLabel="Back to Sprechen" message={<p className="font-semibold text-ink">Session reviewed.</p>} />
    </section>
  )
}

export function Session() {
  const { id = '' } = useParams()
  const qc = useQueryClient()
  const settings = useVoiceSettings()
  const key = ['voice', 'session', id]
  const { data, error } = useQuery({ queryKey: key, queryFn: () => api<VoiceSession>(`/api/voice/session/${id}`) })
  const [busy, setBusy] = useState(false)
  const [grading, setGrading] = useState(false)
  const [err, setErr] = useState<string | null>(null)
  const [chunks, setChunks] = useState(false)
  const scroller = useRef<HTMLDivElement>(null)
  const reviewTop = useRef<HTMLDivElement>(null)
  const count = data?.turns.length ?? 0
  const status = data?.status

  useEffect(() => {
    if (status && status !== 'open' && !grading) reviewTop.current?.scrollIntoView?.({ behavior: 'smooth', block: 'start' })
    else if (scroller.current) scroller.current.scrollTop = scroller.current.scrollHeight
  }, [count, busy, status, grading])

  if (error) {
    return (
      <Page>
        <p className="text-sm text-fix">Error: {(error as Error).message}</p>
      </Page>
    )
  }
  if (!data) {
    return (
      <Page>
        <p className="text-sm text-ink-muted">Opening conversation…</p>
      </Page>
    )
  }

  async function send(text: string, meta: SendMeta) {
    setBusy(true)
    setErr(null)
    try {
      const t = await api<Turn>('/api/voice/turn', { session_id: Number(id), text, ...meta })
      qc.setQueryData<VoiceSession>(key, (s) => (s ? { ...s, turns: [...s.turns, t] } : s))
      if (t.reply_de) void speak(t.reply_de)
      return true
    } catch (e) {
      setErr(`${(e as Error).message}. Your text is kept; click Send again.`)
      return false
    } finally {
      setBusy(false)
    }
  }

  async function finish() {
    setBusy(true)
    setGrading(true)
    setErr(null)
    try {
      qc.setQueryData(key, await api<VoiceSession>(`/api/voice/session/${id}/review`, {}))
      qc.invalidateQueries({ queryKey: ['mistakes'] })
    } catch (e) {
      setErr((e as Error).message)
    } finally {
      setBusy(false)
      setGrading(false)
    }
  }

  const open = data.status === 'open'
  const said = data.turns.some((t) => t.user)
  const subtitle = grading ? 'Checking your German.' : busy && open ? 'Ustad is replying.' : 'Take your time. Nothing ends your turn but you.'

  const messages = (
    <div className="flex flex-col gap-3.5">
      <Note>Goal: {data.scenario.goal_en}</Note>
      {data.turns.map((t) => (
        <div key={t.idx} className="flex flex-col gap-3.5">
          {t.user && <ZeeBubble t={t} />}
          <TutorBubble t={t} />
        </div>
      ))}
      {busy && open && !grading && <Typing />}
      {grading && <Grading />}
      {err && <Note>{err}</Note>}
    </div>
  )

  return (
    <Page>
      <PageHeader
        backTo="/voice"
        backLabel="Sprechen"
        title={data.scenario.title}
        subtitle={subtitle}
        right={
          <div className="flex items-center gap-2">
            <Button onClick={() => setChunks((c) => !c)} aria-expanded={chunks}>
              {chunks ? 'Hide useful phrases' : 'Useful phrases'}
            </Button>
            {open && (
              <Button onClick={finish} disabled={busy} aria-label={said ? 'End and review' : 'End'}>
                {said ? 'End & review' : 'End'}
              </Button>
            )}
          </div>
        }
      />

      <div className="flex flex-col gap-5">
        {chunks && (
          <ul className="animate-fade grid grid-cols-2 gap-2 rounded-lg border border-line bg-note/70 p-4 text-sm" lang="de">
            {data.scenario.chunks.map((c) => (
              <li key={c.de}>
                <button
                  type="button"
                  onClick={() => speak(c.de)}
                  className="w-full rounded-md border border-line bg-surface px-3 py-2 text-left transition-colors duration-100 hover:border-ink"
                >
                  <span className="font-german block text-base font-medium text-ink">{c.de}</span>
                  <span className="text-xs text-ink-muted">{c.en}</span>
                </button>
              </li>
            ))}
          </ul>
        )}

        {open && !grading ? (
          <>
            <div ref={scroller} className="max-h-[52vh] min-h-[240px] overflow-y-auto rounded-lg border border-line bg-surface/60 p-5">
              {messages}
            </div>
            <Card className="p-5">
              <TalkInput busy={busy} onSend={send} />
            </Card>
          </>
        ) : (
          <>
            {messages}
            <div ref={reviewTop} className="scroll-mt-4" />
            {!open && !grading && <Review data={data} showFluency={settings.show_fluency} busy={busy} retry={finish} />}
          </>
        )}
      </div>
    </Page>
  )
}
