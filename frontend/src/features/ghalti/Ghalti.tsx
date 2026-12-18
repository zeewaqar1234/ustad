import { useQuery } from '@tanstack/react-query'
import { useState } from 'react'
import { Link } from 'react-router'
import { Card, Page, PageHeader, SectionTitle, StatusChip } from '../../components/ui'
import { api } from '../../lib/api'
import { humanTag, shortDate, type Register } from '../../lib/grammar'
import { GLOSSARY } from '../../lib/ui'

export function Ghalti() {
  const [selectedTag, setSelectedTag] = useState<string | null>(null)
  const q = useQuery({ queryKey: ['mistakes'], queryFn: () => api<Register>('/api/mistakes') })

  const reg = q.data
  const rows = reg?.rows ?? []
  const shown = selectedTag ? rows.filter((r) => r.tag === selectedTag) : rows

  return (
    <Page>
      <PageHeader
        title="Ghalti"
        subtitle={`Mistake register: ${GLOSSARY.Ghalti}. Recurring patterns drive your Sabqi drills.`}
        meta={reg ? <span className="num">{reg.total} logged mistakes</span> : undefined}
      />

      {q.isLoading && <p className="text-sm text-ink-muted">Loading mistake register…</p>}
      {q.error && <p className="text-sm text-fix">Could not load mistakes: {(q.error as Error).message}</p>}

      {reg && (
        <div className="flex flex-col gap-8">
          {reg.top_tags.length > 0 && (
            <section className="flex flex-col gap-3">
              <SectionTitle
                action={
                  selectedTag ? (
                    <button
                      type="button"
                      onClick={() => setSelectedTag(null)}
                      className="text-xs font-semibold text-ink underline decoration-line-strong underline-offset-4 hover:decoration-ink"
                    >
                      Show all tags
                    </button>
                  ) : undefined
                }
              >
                By error type (last 30 days)
              </SectionTitle>
              <div className="grid grid-cols-3 gap-3">
                {reg.top_tags.map((t) => {
                  const active = selectedTag === t.tag
                  return (
                    <button
                      key={t.tag}
                      type="button"
                      onClick={() => setSelectedTag(active ? null : t.tag)}
                      className={`flex flex-col gap-1.5 rounded-lg border p-4 text-left transition-colors duration-150 ${
                        active ? 'border-ink bg-surface' : 'border-line bg-surface hover:border-line-strong'
                      }`}
                    >
                      <div className="flex items-baseline justify-between gap-2">
                        <span className="font-semibold text-ink">{humanTag(t.tag)}</span>
                        {t.recurring && <StatusChip tone="warn">Recurring</StatusChip>}
                      </div>
                      <p className="num text-xs text-ink-muted">
                        {t.errors} {t.errors === 1 ? 'error' : 'errors'}
                        {t.rate !== null ? ` · ${Math.round(t.rate * 100)}% error rate` : ''}
                      </p>
                      {t.pattern && (
                        <Link
                          to={`/grammar/${t.pattern}`}
                          onClick={(e) => e.stopPropagation()}
                          className="mt-0.5 self-start text-xs font-medium text-ink underline decoration-line-strong underline-offset-4 hover:decoration-ink"
                        >
                          Rule: {t.pattern}
                        </Link>
                      )}
                    </button>
                  )
                })}
              </div>
            </section>
          )}

          <section className="flex flex-col gap-3">
            <SectionTitle meta={`${shown.length} shown`}>
              {selectedTag ? `Logged: ${humanTag(selectedTag)}` : 'All logged mistakes'}
            </SectionTitle>

            {shown.length === 0 ? (
              <Card className="text-sm text-ink-secondary">
                No mistakes logged yet. Errors from Schreibaufgaben, Tagebuch, and drills appear here automatically.
              </Card>
            ) : (
              <div className="divide-y divide-line overflow-hidden rounded-lg border border-line bg-surface">
                {shown.map((m) => (
                  <div key={m.id} className="flex items-start justify-between gap-6 px-5 py-4">
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-baseline gap-x-2.5 gap-y-1">
                        <del className="font-german text-lg text-fix decoration-2" lang="de">
                          {m.orig}
                        </del>
                        <span className="text-xs text-ink-muted" aria-hidden="true">
                          →
                        </span>
                        <ins className="font-german text-lg font-semibold text-ok no-underline" lang="de">
                          {m.fix}
                        </ins>
                      </div>
                      {m.note && <p className="mt-1.5 text-sm text-ink-secondary">{m.note}</p>}
                      <div className="num mt-2 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-ink-muted">
                        <span>{humanTag(m.tag)}</span>
                        <span aria-hidden="true">·</span>
                        <span>Seen {m.count}×</span>
                        <span aria-hidden="true">·</span>
                        <span>Last {shortDate(m.last_ts)}</span>
                        {m.source && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span>{m.source}</span>
                          </>
                        )}
                      </div>
                    </div>
                    <div className="shrink-0">
                      {m.recurring && <StatusChip tone="warn">Recurring</StatusChip>}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      )}
    </Page>
  )
}
