import { useQueryClient } from '@tanstack/react-query'
import { useCallback, useEffect, useRef, useState } from 'react'
import { Feedback } from '../../components/Feedback'
import { ItemCard } from '../../components/ItemCard'
import { Button, Card, Column, Kbd, NextStep, PageHeader, SessionProgress } from '../../components/ui'
import { UmlautKeys } from '../../components/UmlautKeys'
import { api, RATING_LABEL, type AnswerResult, type CardPrompt, type ItemReveal } from '../../lib/api'
import { insertAt } from '../../lib/insertAt'
import { GLOSSARY } from '../../lib/ui'

type Block = 'manzil' | 'sabqi'

const TITLE: Record<Block, 'Manzil' | 'Sabqi'> = { manzil: 'Manzil', sabqi: 'Sabqi' }

export function ReviewSession({ block }: { block: Block }) {
  const qc = useQueryClient()
  const [card, setCard] = useState<CardPrompt | null | undefined>(undefined)
  const [left, setLeft] = useState(0)
  const [initialTotal, setInitialTotal] = useState<number | null>(null)
  const [answer, setAnswer] = useState('')
  const [result, setResult] = useState<AnswerResult | null>(null)
  const [revealed, setRevealed] = useState<ItemReveal | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [count, setCount] = useState({ done: 0, right: 0 })
  const shownAt = useRef(0)
  const input = useRef<HTMLInputElement>(null)

  const loadNext = useCallback(async () => {
    setResult(null)
    setRevealed(null)
    setAnswer('')
    try {
      const r = await api<{ card: CardPrompt | null; left: number }>(`/api/review/next?block=${block}`)
      setCard(r.card)
      setLeft(r.left)
      setInitialTotal((prev) => (prev === null ? r.left : prev))
      shownAt.current = Date.now()
      if (!r.card) qc.invalidateQueries({ queryKey: ['daily'] })
    } catch (e) {
      setError((e as Error).message)
    }
  }, [block, qc])

  useEffect(() => {
    void loadNext()
  }, [loadNext])

  useEffect(() => {
    if (card?.mode === 'type' && !result) input.current?.focus()
  }, [card, result])

  async function submit(payload: { answer?: string; self_rating?: number }) {
    if (!card) return
    try {
      const r = await api<AnswerResult>('/api/review/answer', {
        card_id: card.card_id,
        block,
        elapsed_ms: Date.now() - shownAt.current,
        ...payload,
      })
      setCount((c) => ({ done: c.done + 1, right: c.right + (r.rating >= 3 ? 1 : 0) }))
      if (card.mode === 'reveal') return loadNext()
      setResult(r)
    } catch (e) {
      setError((e as Error).message)
    }
  }

  async function reveal() {
    if (!card) return
    const r = await api<{ item: ItemReveal }>('/api/review/reveal', { card_id: card.card_id })
    setRevealed(r.item)
  }

  // Keyboard: Enter continues or shows the answer, 1 to 4 rate (or pick a choice).
  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (!card || e.metaKey || e.ctrlKey || e.altKey) return
      const inField = e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement
      if (e.key === 'Enter' && !inField && !(e.target instanceof HTMLButtonElement)) {
        if (result) void loadNext()
        else if (card.mode === 'reveal' && !revealed) void reveal()
      } else if (!inField && /^[1-4]$/.test(e.key)) {
        const n = Number(e.key)
        if (card.mode === 'reveal' && revealed) void submit({ self_rating: n })
        else if (card.mode === 'choice' && !result && card.choices?.[n - 1]) {
          setAnswer(card.choices[n - 1])
          void submit({ answer: card.choices[n - 1] })
        }
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  })

  if (error) {
    return (
      <Column>
        <p className="text-sm text-fix">Error: {error}</p>
      </Column>
    )
  }
  if (card === undefined) {
    return (
      <Column>
        <p className="text-sm text-ink-muted">Loading cards…</p>
      </Column>
    )
  }
  if (card === null) {
    return (
      <Column>
        <PageHeader backTo="/" backLabel="Today" title={TITLE[block]} subtitle={`${GLOSSARY[TITLE[block]]}.`} />
        <NextStep
          message={
            <p className="num">
              <span className="font-semibold text-ink">{TITLE[block]} done.</span> {count.done}{' '}
              {count.done === 1 ? 'card' : 'cards'} reviewed, {count.right} right first time.
            </p>
          }
        />
      </Column>
    )
  }

  const total = Math.max(initialTotal ?? left, count.done + left)

  return (
    <Column>
      <PageHeader
        backTo="/"
        backLabel="Today"
        title={TITLE[block]}
        subtitle={`${GLOSSARY[TITLE[block]]}. ${left} left in queue.`}
      />

      <div className="flex flex-col gap-5">
        <SessionProgress done={count.done} total={total} label={`${left} remaining`} />

        <Card className="flex flex-col gap-2">
          <p className="text-xs font-semibold text-ink-muted">{promptLabel(card)}</p>
          <p
            className="font-german text-[1.45rem] font-medium leading-snug text-ink"
            lang={card.mode === 'type' && card.card_type === 'produce' ? 'en' : 'de'}
          >
            {card.symbol && card.card_type !== 'gender' && <span className="mr-2 font-sans text-base text-ink-muted">{card.symbol}</span>}
            {card.prompt}
          </p>
          {card.hint && <p className="text-sm text-ink-secondary">{card.hint}</p>}
        </Card>

        {result ? (
          <div className="flex flex-col gap-4">
            {result.grade && <Feedback grade={result.grade} given={answer} />}
            <ItemCard item={result.item} />
            <div className="flex items-center gap-4 pt-1">
              <Button kind="primary" onClick={loadNext}>
                Next card
              </Button>
              <span className="flex items-center gap-1.5 text-xs text-ink-muted">
                <Kbd>Enter</Kbd>
                <span>continues</span>
              </span>
            </div>
          </div>
        ) : card.mode === 'type' ? (
          <form
            className="flex flex-col gap-3"
            onSubmit={(e) => {
              e.preventDefault()
              void submit({ answer })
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
              placeholder="Type in German"
              className="font-german w-full rounded-md border border-line-strong bg-surface px-4 py-3 text-[1.25rem] text-ink placeholder:font-sans placeholder:text-base placeholder:text-ink-muted focus:border-ink focus:outline-none focus:ring-2 focus:ring-ink/10"
            />
            <UmlautKeys onKey={(ch) => setAnswer((v) => insertAt(input.current, v, ch))} />
            <div className="flex flex-wrap items-center gap-3 pt-1">
              <Button kind="primary" type="submit">
                Check
              </Button>
              <Button onClick={() => submit({ answer: '' })}>I don’t know</Button>
              <span className="ml-auto flex items-center gap-1.5 text-xs text-ink-muted">
                <Kbd>Enter</Kbd>
                <span>checks, then continues</span>
              </span>
            </div>
          </form>
        ) : card.mode === 'choice' ? (
          <div className="flex flex-col gap-3">
            <div className="grid grid-cols-3 gap-3">
              {card.choices?.map((c, i) => (
                <button
                  key={c}
                  type="button"
                  onClick={() => {
                    setAnswer(c)
                    void submit({ answer: c })
                  }}
                  className="flex items-center justify-between rounded-lg border border-line-strong bg-surface px-4 py-3.5 text-left font-german text-xl font-medium text-ink transition-colors duration-150 hover:border-ink hover:bg-canvas"
                >
                  <span>{c}</span>
                  <Kbd>{i + 1}</Kbd>
                </button>
              ))}
            </div>
            <p className="flex items-center gap-1.5 text-xs text-ink-muted">
              Press <Kbd>1</Kbd> <Kbd>2</Kbd> or <Kbd>3</Kbd> to choose.
            </p>
          </div>
        ) : revealed ? (
          <div className="flex flex-col gap-4">
            <ItemCard item={revealed} />
            <div className="flex flex-col gap-2.5">
              <p className="text-xs font-semibold text-ink-secondary">How well did you know it?</p>
              <div className="grid grid-cols-4 gap-2.5">
                {[1, 2, 3, 4].map((r) => (
                  <button
                    key={r}
                    type="button"
                    onClick={() => submit({ self_rating: r })}
                    className="flex items-center justify-between rounded-md border border-line-strong bg-surface px-3.5 py-2.5 text-sm font-medium text-ink transition-colors duration-150 hover:border-ink hover:bg-canvas"
                  >
                    <span>{RATING_LABEL[r]}</span>
                    <Kbd>{r}</Kbd>
                  </button>
                ))}
              </div>
              <p className="flex items-center gap-1.5 text-xs text-ink-muted">
                Press <Kbd>1</Kbd> to <Kbd>4</Kbd> to rate.
              </p>
            </div>
          </div>
        ) : (
          <div className="flex items-center gap-4">
            <Button kind="primary" onClick={reveal}>
              Show answer
            </Button>
            <span className="flex items-center gap-1.5 text-xs text-ink-muted">
              <Kbd>Enter</Kbd>
              <span>reveals</span>
            </span>
          </div>
        )}
      </div>
    </Column>
  )
}

function promptLabel(card: CardPrompt): string {
  switch (card.card_type) {
    case 'produce':
      return 'Say it in German'
    case 'recog':
      return 'What does it mean?'
    case 'gender':
      return 'der, die or das?'
    case 'cloze':
      return 'Fill the gap'
    case 'fix_sentence':
      return 'Fix this sentence'
    default:
      return card.card_type
  }
}
