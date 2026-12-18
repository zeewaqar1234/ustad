import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useEffect, useRef, useState } from 'react'
import { Feedback } from '../../components/Feedback'
import { ItemCard } from '../../components/ItemCard'
import { Button, Card, Column, Kbd, NextStep, PageHeader, SessionProgress } from '../../components/ui'
import { UmlautKeys } from '../../components/UmlautKeys'
import { api, type Grade, type ItemReveal } from '../../lib/api'
import { insertAt } from '../../lib/insertAt'
import { GLOSSARY } from '../../lib/ui'

interface SabaqItem {
  item_id: number
  prompt: string
  hint: string | null
  done: boolean
  reveal: ItemReveal | null
}
interface SabaqView {
  locked?: string
  lesson_id: number
  title: string
  scenario: string
  status: string
  items: SabaqItem[]
}

export function Sabaq() {
  const qc = useQueryClient()
  const { data, error, refetch } = useQuery({
    queryKey: ['sabaq'],
    queryFn: () => api<SabaqView>('/api/sabaq'),
  })
  const [answer, setAnswer] = useState('')
  const [result, setResult] = useState<{ grade: Grade; item: ItemReveal } | null>(null)
  const shownAt = useRef(0)
  const input = useRef<HTMLInputElement>(null)
  const current = data?.items?.find((i) => !i.done)

  useEffect(() => {
    shownAt.current = Date.now()
    input.current?.focus()
  }, [current?.item_id])

  const showingResult = result !== null
  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.key !== 'Enter' || !showingResult) return
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLButtonElement) return
      void next()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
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
        <p className="text-sm text-ink-muted">Loading Sabaq…</p>
      </Column>
    )
  }
  if (data.locked) {
    return (
      <Column>
        <PageHeader backTo="/" backLabel="Today" title="Sabaq" subtitle={`${GLOSSARY.Sabaq}.`} />
        <NextStep message={<p>{data.locked}</p>} />
      </Column>
    )
  }

  const doneCount = data.items.filter((i) => i.done).length

  async function submit(text: string) {
    if (!current) return
    const r = await api<{ grade: Grade; item: ItemReveal; lesson_done: boolean }>('/api/sabaq/attempt', {
      item_id: current.item_id,
      answer: text,
      elapsed_ms: Date.now() - shownAt.current,
    })
    setResult(r)
    if (r.lesson_done) qc.invalidateQueries({ queryKey: ['daily'] })
  }

  async function next() {
    setResult(null)
    setAnswer('')
    await refetch()
  }

  return (
    <Column>
      <PageHeader
        backTo="/"
        backLabel="Today"
        title={data.title}
        subtitle={`Sabaq · ${GLOSSARY.Sabaq}. ${data.scenario}`}
      />

      <div className="flex flex-col gap-5">
        <SessionProgress done={doneCount} total={data.items.length} label="Lesson progress" />

        {result ? (
          <div className="flex flex-col gap-4">
            <Feedback grade={result.grade} given={answer} />
            <ItemCard item={result.item} />
            <div className="flex items-center gap-4 pt-1">
              <Button kind="primary" onClick={next}>
                {doneCount === data.items.length ? 'Finish lesson' : 'Next item'}
              </Button>
              <span className="flex items-center gap-1.5 text-xs text-ink-muted">
                <Kbd>Enter</Kbd>
                <span>continues</span>
              </span>
            </div>
          </div>
        ) : current ? (
          <>
            <Card className="flex flex-col gap-2">
              <p className="text-xs font-semibold text-ink-muted">Try first: say it in German</p>
              <p className="font-serif text-[1.45rem] font-medium leading-snug text-ink">{current.prompt}</p>
              {current.hint && <p className="text-sm text-ink-secondary">{current.hint}</p>}
            </Card>

            <form
              className="flex flex-col gap-3"
              onSubmit={(e) => {
                e.preventDefault()
                void submit(answer)
              }}
            >
              <input
                ref={input}
                value={answer}
                onChange={(e) => setAnswer(e.target.value)}
                lang="de"
                autoComplete="off"
                autoCorrect="off"
                autoCapitalize="off"
                spellCheck={false}
                aria-label="Your answer in German"
                placeholder="Your best guess in German"
                className="font-german w-full rounded-md border border-line-strong bg-surface px-4 py-3 text-[1.25rem] text-ink placeholder:font-sans placeholder:text-base placeholder:text-ink-muted focus:border-ink focus:outline-none focus:ring-2 focus:ring-ink/10"
              />
              <UmlautKeys onKey={(ch) => setAnswer((v) => insertAt(input.current, v, ch))} />
              <div className="flex flex-wrap items-center gap-3 pt-1">
                <Button kind="primary" type="submit">
                  Check
                </Button>
                <Button onClick={() => submit('')}>I don’t know</Button>
                <span className="ml-auto flex items-center gap-1.5 text-xs text-ink-muted">
                  <Kbd>Enter</Kbd>
                  <span>checks · answer shows after your attempt</span>
                </span>
              </div>
            </form>
          </>
        ) : (
          <NextStep
            message={
              <div className="flex flex-col gap-1">
                <p className="font-semibold text-ink">Sabaq done. {data.items.length} new items added.</p>
                <p className="text-sm text-ink-secondary">They return automatically in Sabqi and Manzil.</p>
              </div>
            }
          />
        )}
      </div>
    </Column>
  )
}
