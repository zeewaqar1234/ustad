import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useCallback, useEffect, useState } from 'react'
import { useParams } from 'react-router'
import { Button, NextStep, Page, PageHeader, SectionTitle, Verdict } from '../../components/ui'
import { api } from '../../lib/api'
import { type AnswerResult, ARTICLE, type Gloss, type Question, type TextDetail, tokens } from '../../lib/reading'
import { speak, stopSpeaking } from '../../lib/tts'
import { INPUT_CLASS, SKILL_COLOR } from '../../lib/ui'
import { DensityMeter } from './ReaderList'

function Toggle(props: { label: string; on: boolean; onChange: (v: boolean) => void }) {
  return (
    <button
      type="button"
      aria-pressed={props.on}
      onClick={() => props.onChange(!props.on)}
      className={`rounded-md border px-3 py-1.5 text-xs font-medium transition-colors duration-150 ${
        props.on
          ? 'border-ink bg-ink text-white'
          : 'border-line-strong bg-surface text-ink-secondary hover:border-ink hover:text-ink'
      }`}
    >
      {props.label}
    </button>
  )
}

function GlossPanel(props: { textId: number; word: string; onClose: () => void }) {
  const qc = useQueryClient()
  const [meaning, setMeaning] = useState('')
  const g = useQuery({
    queryKey: ['gloss', props.textId, props.word],
    queryFn: () => api<Gloss>(`/api/texts/gloss?word=${encodeURIComponent(props.word)}&text_id=${props.textId}`),
  })
  const add = useMutation({
    mutationFn: (gl: Gloss) =>
      api<{ item_id: number; added: boolean }>(`/api/texts/${props.textId}/add`, {
        word: props.word,
        lemma: gl.lemma,
        en: gl.en ?? meaning.trim(),
        gender: gl.gender,
      }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['gloss', props.textId, props.word] }),
  })
  const gl = g.data
  const { onClose } = props
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])

  return (
    <aside
      role="dialog"
      aria-label={`Meaning of ${props.word}`}
      className="animate-fade sticky top-8 flex max-h-[calc(100vh-4rem)] flex-col gap-4 self-start overflow-y-auto rounded-lg border border-line-strong bg-surface p-5 shadow-[0_2px_10px_rgba(26,25,23,0.06)]"
    >
      <div className="flex items-start justify-between gap-3 border-b border-line pb-3">
        <div className="min-w-0 flex-1">
          <p className="text-xs font-semibold" style={{ color: SKILL_COLOR.read }}>
            Word gloss
          </p>
          {!gl && !g.isError && <p className="mt-1 text-sm text-ink-muted">Looking up {props.word}…</p>}
          {g.isError && <p className="mt-1 text-sm text-fix">{(g.error as Error).message}</p>}
          {gl && (
            <p className="font-german mt-1 text-[1.4rem] font-semibold leading-snug text-ink" lang="de">
              {gl.gender ? `${ARTICLE[gl.gender]} ` : ''}
              {gl.lemma}
            </p>
          )}
        </div>
        <button
          type="button"
          onClick={props.onClose}
          aria-label="Close gloss"
          className="rounded-md p-1.5 text-ink-muted transition-colors duration-150 hover:bg-subtle hover:text-ink"
        >
          <svg viewBox="0 0 24 24" className="size-4" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
            <path d="M6 6l12 12M18 6 6 18" />
          </svg>
        </button>
      </div>

      {gl && (
        <div className="flex flex-col gap-3">
          {!gl.gender && gl.gender_guess && (
            <p className="text-xs text-ink-secondary">
              Probably <span className="font-german font-semibold" lang="de">{ARTICLE[gl.gender_guess]}</span> (inferred from sentence; verify)
            </p>
          )}
          {gl.plural && (
            <p className="text-xs text-ink-muted" lang="de">
              Plural: <span className="font-german text-sm text-ink">{gl.plural}</span>
            </p>
          )}
          <p className="text-[0.95rem] leading-relaxed text-ink">{gl.en ?? 'No stored meaning for this word yet.'}</p>

          <div className="flex flex-col gap-2.5 border-t border-line pt-3">
            {gl.in_srs || add.data ? (
              <p className="text-xs font-semibold text-ok">
                {add.data && add.data.added ? 'Added to your Sabaq cards.' : 'Already in your study deck.'}
              </p>
            ) : (
              <>
                {gl.en == null && (
                  <input
                    value={meaning}
                    onChange={(e) => setMeaning(e.target.value)}
                    aria-label="Meaning in English"
                    placeholder="Meaning in English"
                    className={`${INPUT_CLASS} py-2 text-sm`}
                  />
                )}
                <Button kind="primary" onClick={() => add.mutate(gl)} disabled={add.isPending || (gl.en == null && !meaning.trim())}>
                  Add to my cards
                </Button>
                {add.isError && <p className="text-xs text-fix">{(add.error as Error).message}</p>}
              </>
            )}
          </div>
        </div>
      )}
    </aside>
  )
}

function QuestionView(props: {
  q: Question
  given: number[]
  onChange: (v: number[]) => void
  result?: AnswerResult['results'][number]
}) {
  const { q, given, result } = props
  const locked = !!result
  return (
    <div className="flex flex-col gap-3 rounded-lg border border-line bg-surface p-5">
      <p className="font-german text-[1.08rem] font-semibold text-ink" lang="de">
        {q.prompt}
      </p>
      {q.kind === 'match' ? (
        <div className="flex flex-col gap-2.5">
          {q.left.map((l, i) => (
            <label key={i} className="flex flex-col gap-1 text-sm text-ink-secondary" lang="de">
              <span className="font-german text-base text-ink">{l}</span>
              <select
                value={given[i] ?? ''}
                disabled={locked}
                aria-label={l}
                onChange={(e) => {
                  const next = [...given]
                  next[i] = Number(e.target.value)
                  props.onChange(next)
                }}
                className={`${INPUT_CLASS} py-2 text-sm`}
              >
                <option value="" disabled>
                  Choose
                </option>
                {q.options.map((o, j) => (
                  <option key={j} value={j}>
                    {o}
                  </option>
                ))}
              </select>
            </label>
          ))}
        </div>
      ) : (
        <div className={`flex gap-2.5 ${q.kind === 'mc' ? 'flex-col' : ''}`}>
          {q.options.map((o, j) => (
            <button
              key={j}
              type="button"
              disabled={locked}
              aria-pressed={given[0] === j}
              onClick={() => props.onChange([j])}
              className={`font-german flex-1 rounded-md border px-4 py-2.5 text-left text-base transition-colors duration-150 ${
                given[0] === j
                  ? 'border-ink bg-ink font-semibold text-white'
                  : 'border-line-strong bg-surface text-ink hover:border-ink hover:bg-canvas'
              }`}
              lang="de"
            >
              {o}
            </button>
          ))}
        </div>
      )}
      {result && (
        <div data-testid={`answer-${q.id}`}>
          {result.correct ? (
            <Verdict tone="ok">Right.</Verdict>
          ) : (
            <Verdict tone="fix">
              <span lang="de">
                Expected:{' '}
                {q.kind === 'match'
                  ? q.left.map((l, i) => `${l} → ${q.options[result.answer[i]]}`).join('; ')
                  : q.options[result.answer[0]]}
              </span>
            </Verdict>
          )}
        </div>
      )}
    </div>
  )
}

export function Reader() {
  const { id } = useParams()
  const qc = useQueryClient()
  const { data, error } = useQuery({ queryKey: ['text', id], queryFn: () => api<TextDetail>(`/api/texts/${id}`) })
  const [interlinear, setInterlinear] = useState(false)
  const [showText, setShowText] = useState(true)
  const [rate, setRate] = useState(1)
  const [shownEn, setShownEn] = useState<Set<number>>(new Set())
  const [word, setWord] = useState<string | null>(null)
  const [answers, setAnswers] = useState<Record<string, number[]>>({})
  const [noVoice, setNoVoice] = useState(false)
  const [openedAt] = useState(() => Date.now())

  const closeGloss = useCallback(() => setWord(null), [])

  const check = useMutation({
    mutationFn: () =>
      api<AnswerResult>(`/api/texts/${id}/answers`, { answers, elapsed_ms: Date.now() - openedAt }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['texts'] }),
  })
  const markRead = useMutation({
    mutationFn: () => api(`/api/texts/${id}/read`, { elapsed_ms: Date.now() - openedAt }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['texts'] }),
  })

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
        <p className="text-sm text-ink-muted">Loading text…</p>
      </Page>
    )
  }

  const result = check.data ?? data.result
  const rightCount = result ? result.results.filter((r) => r.correct).length : 0
  const allAnswered = data.questions.every((q) => {
    const a = answers[q.id] ?? []
    return q.kind === 'match' ? q.left.every((_, i) => a[i] != null) : a.length === 1
  })

  const say = async (text: string) => {
    const how = await speak(text, rate)
    setNoVoice(how === 'none')
  }
  const toggleEn = (i: number) =>
    setShownEn((s) => {
      const n = new Set(s)
      if (n.has(i)) n.delete(i)
      else n.add(i)
      return n
    })

  return (
    <Page wide>
      <div className={`grid w-full justify-center gap-8 ${word ? 'grid-cols-[minmax(0,1fr)_320px]' : 'grid-cols-[minmax(0,740px)]'}`}>
        <div className="flex min-w-0 flex-col gap-6">
          <PageHeader
            backTo="/read"
            backLabel="Lesen"
            title={data.title}
            subtitle={`${data.level} · ${data.density.words} words · Click any German word to look it up or save it.`}
          />

          <details className="-mt-3 text-xs text-ink-muted">
            <summary className="cursor-pointer font-semibold text-ink-secondary hover:text-ink">Vocabulary density</summary>
            <div className="mt-2 max-w-[420px]">
              <DensityMeter pct={data.density.known_pct} unknown={data.density.unknown.length} />
            </div>
          </details>

          {data.status === 'needs_review' && (
            <div className="rounded-lg border border-warn-line bg-warn-soft p-4 text-sm text-warn">
              <p className="font-semibold">Grammar check flagged this text. Read with care.</p>
              <ul className="mt-1 list-disc pl-5">
                {data.review_notes.map((n, i) => (
                  <li key={i}>{n}</li>
                ))}
              </ul>
            </div>
          )}

          {/* Clean Reading Studio Controls */}
          <section className="flex flex-wrap items-center gap-2 rounded-lg border border-line bg-surface px-4 py-3" aria-label="Reading options">
            <Toggle label="Show text" on={showText} onChange={setShowText} />
            <Toggle label="English under" on={interlinear} onChange={setInterlinear} />
            <div className="inline-flex overflow-hidden rounded-md border border-line-strong" role="group" aria-label="Speed">
              {[0.75, 1].map((r) => (
                <button
                  key={r}
                  type="button"
                  aria-pressed={rate === r}
                  onClick={() => setRate(r)}
                  className={`num px-2.5 py-1.5 font-mono text-xs font-medium transition-colors duration-150 ${
                    rate === r ? 'bg-ink text-white' : 'bg-surface text-ink-secondary hover:bg-canvas hover:text-ink'
                  }`}
                >
                  {r}×
                </button>
              ))}
            </div>
            <div className="ml-auto flex items-center gap-2">
              <Button kind="secondary" className="py-1.5 text-xs" onClick={() => say(data.sentences.map((s) => s.de).join(' '))}>
                Listen to all
              </Button>
              <Button kind="quiet" className="py-1.5 text-xs" onClick={stopSpeaking}>
                Stop
              </Button>
            </div>
          </section>

          {noVoice && <p className="text-xs text-ink-muted">No German voice on this device. Read the text directly.</p>}
          {!showText && <p className="text-sm text-ink-secondary">Text hidden. Listen, then answer below.</p>}

          {/* Book-Grade Reading Sheet */}
          <article className="flex flex-col gap-5 rounded-lg border border-line bg-surface px-8 py-7">
            {data.sentences.map((s, i) => (
              <div key={i} className="group flex items-start gap-4">
                <button
                  type="button"
                  onClick={() => say(s.de)}
                  aria-label={`Play sentence ${i + 1}`}
                  title={`Play sentence ${i + 1}`}
                  className="mt-1.5 flex size-7 shrink-0 items-center justify-center rounded-md border border-line bg-canvas text-ink-muted transition-colors duration-150 hover:border-ink hover:text-ink"
                >
                  <svg viewBox="0 0 24 24" className="size-3.5" fill="currentColor" aria-hidden="true">
                    <path d="M8 5v14l11-7z" />
                  </svg>
                </button>
                {showText && (
                  <div className="min-w-0 flex-1">
                    <p className="font-german text-[1.22rem] leading-[1.82] text-ink" lang="de">
                      {tokens(s.de).map((t, j) =>
                        t.word ? (
                          <button
                            key={j}
                            type="button"
                            onClick={() => setWord(t.text)}
                            className={`inline cursor-pointer rounded-[2px] p-0 align-baseline transition-colors duration-100 hover:bg-note focus-visible:outline-2 focus-visible:outline-ink ${
                              word === t.text ? 'bg-accent-soft text-accent underline decoration-1 underline-offset-4' : ''
                            }`}
                          >
                            {t.text}
                          </button>
                        ) : (
                          <span key={j}>{t.text}</span>
                        ),
                      )}
                      <button
                        type="button"
                        onClick={() => toggleEn(i)}
                        aria-label={`Translate sentence ${i + 1}`}
                        aria-pressed={shownEn.has(i)}
                        className="ml-2 inline-block rounded border border-line-strong bg-canvas px-1.5 py-0.5 align-middle font-sans text-[11px] font-medium text-ink-muted opacity-0 transition-opacity duration-150 group-focus-within:opacity-100 group-hover:opacity-100 focus:opacity-100"
                      >
                        EN
                      </button>
                    </p>
                    {(interlinear || shownEn.has(i)) && (
                      <p className="mt-1 text-sm leading-relaxed text-ink-muted">{s.en}</p>
                    )}
                  </div>
                )}
              </div>
            ))}
          </article>

          <p className="text-xs text-ink-muted">
            {data.credit} · {data.licence}
            {data.source_url && (
              <>
                {' · '}
                <a href={data.source_url} target="_blank" rel="noreferrer" className="underline underline-offset-4 hover:text-ink">
                  Source (opens site)
                </a>
              </>
            )}
          </p>

          {data.questions.length > 0 && (
            <section className="flex flex-col gap-3.5 pt-2">
              <SectionTitle meta={`${data.questions.length} questions`}>Comprehension check</SectionTitle>
              {data.questions.map((q) => (
                <QuestionView
                  key={q.id}
                  q={q}
                  given={result?.results.find((r) => r.id === q.id)?.given ?? answers[q.id] ?? []}
                  onChange={(v) => setAnswers((a) => ({ ...a, [q.id]: v }))}
                  result={result?.results.find((r) => r.id === q.id)}
                />
              ))}
              {result ? (
                <NextStep
                  primaryTo="/read"
                  primaryLabel="Back to Lesen"
                  message={
                    <p className="num font-semibold text-ink">
                      {rightCount} of {result.results.length} {result.results.length === 1 ? 'question' : 'questions'} right.
                    </p>
                  }
                />
              ) : (
                <div>
                  <Button kind="primary" onClick={() => check.mutate()} disabled={!allAnswered || check.isPending}>
                    Check answers
                  </Button>
                </div>
              )}
              {check.isError && <p className="text-sm text-fix">{(check.error as Error).message}</p>}
            </section>
          )}

          {data.questions.length === 0 &&
            (markRead.isSuccess ? (
              <NextStep primaryTo="/read" primaryLabel="Back to Lesen" message={<p className="font-semibold text-ink">Marked as read.</p>} />
            ) : (
              <div>
                <Button kind="primary" onClick={() => markRead.mutate()} disabled={markRead.isPending}>
                  Mark as read
                </Button>
              </div>
            ))}
          {markRead.isError && <p className="text-sm text-fix">{(markRead.error as Error).message}</p>}
        </div>

        {word && <GlossPanel key={word} textId={data.id} word={word} onClose={closeGloss} />}
      </div>
    </Page>
  )
}
