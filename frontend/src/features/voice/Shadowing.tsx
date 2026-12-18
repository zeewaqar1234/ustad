import { useQuery } from '@tanstack/react-query'
import { useState } from 'react'
import { Button, Card, Column, NextStep, PageHeader, SessionProgress } from '../../components/ui'
import { api } from '../../lib/api'
import { speak } from '../../lib/tts'
import { GLOSSARY, SKILL_COLOR } from '../../lib/ui'
import type { ShadowResult, ShadowSentence } from '../../lib/voice'
import { ShadowScore } from './ShadowScore'
import { TalkInput, type SendMeta } from './TalkInput'
import { useVoiceSettings } from './useVoiceSettings'

export function Shadowing() {
  const settings = useVoiceSettings()
  const { data, error } = useQuery({
    queryKey: ['voice', 'shadow'],
    queryFn: () => api<{ source: 'sabaq' | 'recent'; sentences: ShadowSentence[] }>('/api/voice/shadow'),
    refetchOnWindowFocus: false,
  })
  const [i, setI] = useState(0)
  const [result, setResult] = useState<ShadowResult | null>(null)
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState<string | null>(null)
  const [noAudio, setNoAudio] = useState(false)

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
        <p className="text-sm text-ink-muted">Loading Takrar sentences…</p>
      </Column>
    )
  }
  const subtitle = `${GLOSSARY.Takrar[0].toUpperCase()}${GLOSSARY.Takrar.slice(1)}. No clock.`

  if (!data.sentences.length) {
    return (
      <Column>
        <PageHeader backTo="/voice" backLabel="Sprechen" title="Takrar" subtitle={subtitle} />
        <Card className="text-sm text-ink-secondary">
          No sentences yet. Complete today’s Sabaq first so its sentences appear here.
        </Card>
      </Column>
    )
  }

  const n = data.sentences.length
  if (i >= n) {
    return (
      <Column>
        <PageHeader backTo="/voice" backLabel="Sprechen" title="Takrar" subtitle={subtitle} />
        <NextStep
          primaryTo="/voice"
          primaryLabel="Back to Sprechen"
          message={
            <p className="num font-semibold text-ink">
              All {n} {n === 1 ? 'sentence' : 'sentences'} practised.
            </p>
          }
          secondary={
            <Button kind="secondary" onClick={() => setI(0)}>
              Go through them again
            </Button>
          }
        />
      </Column>
    )
  }

  const s = data.sentences[i]
  const last = i === n - 1

  async function play() {
    setNoAudio((await speak(s.de)) === 'none')
  }

  async function check(text: string, meta: SendMeta) {
    setBusy(true)
    setErr(null)
    try {
      setResult(await api<ShadowResult>('/api/voice/shadow', { item_id: s.item_id, transcript: text, ...meta }))
      return true
    } catch (e) {
      setErr(`${(e as Error).message}. Your text is kept; click Check again.`)
      return false
    } finally {
      setBusy(false)
    }
  }

  return (
    <Column>
      <PageHeader
        backTo="/voice"
        backLabel="Sprechen"
        title="Takrar"
        subtitle={`${subtitle} ${data.source === 'sabaq' ? 'Today’s lesson' : 'Recent sentences'} · ${i + 1} of ${n}.`}
      />

      <div className="flex flex-col gap-5">
        <SessionProgress done={i + (result ? 1 : 0)} total={n} label="Shadowing progress" />

        <Card className="flex flex-col gap-3">
          <p className="text-xs font-semibold" style={{ color: SKILL_COLOR.speak }}>
            Listen and repeat
          </p>
          <p className="font-german text-[1.45rem] font-semibold leading-snug text-ink" lang="de">
            {s.de}
          </p>
          <p className="text-sm text-ink-secondary">{s.en}</p>
          <div className="pt-1">
            <Button onClick={play}>
              <svg viewBox="0 0 24 24" className="size-3.5" fill="currentColor" aria-hidden="true">
                <path d="M8 5v14l11-7z" />
              </svg>
              <span>Play sentence</span>
            </Button>
          </div>
          {noAudio && <p className="text-xs text-ink-muted">No German voice on this device. Read it directly from the card.</p>}
        </Card>

        {result ? (
          <div className="flex flex-col gap-4">
            <ShadowScore r={result} showFluency={settings.show_fluency} />
            <div className="flex gap-3">
              <Button onClick={() => setResult(null)}>Try again</Button>
              <Button
                kind="primary"
                onClick={() => {
                  setResult(null)
                  setI((k) => k + 1)
                }}
              >
                {last ? 'Finish' : 'Next sentence'}
              </Button>
            </div>
          </div>
        ) : (
          <Card className="p-5">
            <TalkInput key={s.item_id} busy={busy} sendLabel="Check" onSend={check} />
          </Card>
        )}
        {err && <p className="text-sm font-semibold text-fix">Error: {err}</p>}
      </div>
    </Column>
  )
}
