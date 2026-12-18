import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { useNavigate } from 'react-router'
import { Button, Card, ListRow, Page, PageHeader, SectionTitle } from '../../components/ui'
import { api } from '../../lib/api'
import { recognitionCtor } from '../../lib/speech'
import { GLOSSARY, SKILL_COLOR } from '../../lib/ui'
import type { Scenario, VoiceSession, VoiceSettings } from '../../lib/voice'
import { useVoiceSettings } from './useVoiceSettings'

export function VoiceHome() {
  const qc = useQueryClient()
  const nav = useNavigate()
  const settings = useVoiceSettings()
  const sc = useQuery({ queryKey: ['voice', 'scenarios'], queryFn: () => api<Scenario[]>('/api/voice/scenarios') })
  const [open, setOpen] = useState<string | null>(null)
  const [err, setErr] = useState<string | null>(null)
  const [starting, setStarting] = useState<string | null>(null)

  async function save(next: VoiceSettings) {
    qc.setQueryData(['voice', 'settings'], next)
    await api('/api/voice/settings', next)
  }

  async function begin(code: string) {
    setErr(null)
    setStarting(code)
    try {
      const s = await api<VoiceSession>('/api/voice/session', { scenario_code: code })
      nav(`/voice/session/${s.id}`)
    } catch (e) {
      setErr((e as Error).message)
    } finally {
      setStarting(null)
    }
  }

  const roleplays = sc.data?.filter((s) => s.kind === 'roleplay') ?? []
  const free = sc.data?.find((s) => s.kind === 'free')

  return (
    <Page>
      <PageHeader
        title="Sprechen"
        subtitle="Talk without a clock. Nothing ends your turn but you."
      />

      <div className="flex flex-col gap-8">
        {!recognitionCtor() && (
          <Card className="bg-note/70 p-4 text-sm text-ink-secondary">
            This browser does not expose speech recognition. Every conversation and drill works cleanly by typing.
          </Card>
        )}
        {err && <p className="text-sm font-semibold text-fix">Error: {err}</p>}

        <section className="flex flex-col gap-2.5">
          <SectionTitle>Quick start</SectionTitle>
          {free && (
            <ListRow
              title="Gupshup"
              sub={GLOSSARY.Gupshup}
              status={free.goal_en}
              right={
                <Button kind="primary" onClick={() => begin(free.code)} disabled={starting !== null}>
                  {starting === free.code ? 'Starting…' : 'Start'}
                </Button>
              }
            />
          )}
          <ListRow
            skill="speak"
            title="Takrar"
            sub={GLOSSARY.Takrar}
            status="Hear a sentence from today’s lesson, say it after."
            to="/voice/shadow"
          />
        </section>

        <section className="flex flex-col gap-2.5">
          <SectionTitle meta={`${roleplays.length} scenarios`}>Roleplays</SectionTitle>
          {roleplays.map((s) => {
            const isOpen = open === s.code
            return (
              <div
                key={s.code}
                className={`overflow-hidden rounded-lg border bg-surface transition-colors duration-150 ${
                  isOpen ? 'border-ink' : 'border-line hover:border-line-strong'
                }`}
              >
                <button
                  type="button"
                  className="flex w-full items-center gap-4 px-5 py-4 text-left transition-colors duration-150 hover:bg-canvas/50 focus-visible:outline-2 focus-visible:outline-ink"
                  onClick={() => setOpen(isOpen ? null : s.code)}
                  aria-expanded={isOpen}
                >
                  <span className="min-w-0 flex-1">
                    <span className="block font-semibold text-ink">{s.title}</span>
                    <span className="mt-0.5 block text-sm text-ink-secondary">{s.goal_en}</span>
                  </span>
                  <span className="shrink-0 text-xs font-semibold" style={{ color: SKILL_COLOR.speak }}>
                    Level {s.level}
                  </span>
                  <span className="shrink-0 text-xs font-medium text-ink-muted underline decoration-line-strong underline-offset-4">
                    {isOpen ? 'Hide' : 'Preview'}
                  </span>
                </button>
                {isOpen && (
                  <div className="animate-fade flex flex-col gap-4 border-t border-line bg-canvas/40 px-5 py-4">
                    <p className="text-sm leading-relaxed text-ink-secondary">{s.setting_en}</p>
                    <div>
                      <p className="mb-2 text-xs font-semibold text-ink-muted">Useful phrases</p>
                      <ul className="grid grid-cols-2 gap-2">
                        {s.chunks.map((c) => (
                          <li key={c.de} className="rounded-md border border-line bg-surface px-3.5 py-2.5 text-sm">
                            <span lang="de" className="font-german block text-base font-medium text-ink">
                              {c.de}
                            </span>
                            <span className="text-xs text-ink-muted">{c.en}</span>
                          </li>
                        ))}
                      </ul>
                    </div>
                    <div>
                      <Button kind="primary" onClick={() => begin(s.code)} disabled={starting !== null}>
                        {starting === s.code ? 'Starting…' : 'Start roleplay'}
                      </Button>
                    </div>
                  </div>
                )}
              </div>
            )
          })}
        </section>

        <Card className="flex flex-col gap-3 p-5">
          <SectionTitle>Speaking preferences</SectionTitle>
          <label className="flex items-start gap-3">
            <input
              type="checkbox"
              checked={settings.show_fluency}
              onChange={(e) => save({ ...settings, show_fluency: e.target.checked })}
              className="mt-0.5 size-4 accent-ink"
            />
            <span className="text-sm text-ink">
              <span className="block font-medium">Show fluency score</span>
              <span className="block text-xs text-ink-muted">
                Off by default. Results count your German only, never pace or pauses.
              </span>
            </span>
          </label>
          <details className="text-xs text-ink-muted">
            <summary className="cursor-pointer font-semibold text-ink-secondary hover:text-ink">How browser speech works</summary>
            <p className="mt-1.5 max-w-[66ch] leading-relaxed">
              Browser speech recognition gives no fluency score today, so this setting changes nothing yet. Spoken turns go to the browser’s speech service.
            </p>
          </details>
        </Card>
      </div>
    </Page>
  )
}
