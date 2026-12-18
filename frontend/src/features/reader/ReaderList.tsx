import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Button, ListRow, Page, PageHeader, SectionTitle, StatusChip } from '../../components/ui'
import { api } from '../../lib/api'
import type { TextList, TextSummary } from '../../lib/reading'

const TOPICS: Record<string, string> = {
  serial: 'Serial',
  markets: 'Markets',
  crypto: 'Crypto',
  history: 'History',
  pk_de: 'Pakistan and Germany',
  life: 'Life',
  work: 'Work',
}

/** Known-word share meter. Print-safe: outlined track, solid ink fill, 95% target tick, tabular label. */
export function DensityMeter({ pct, unknown }: { pct: number; unknown?: number }) {
  const v = Math.max(0, Math.min(100, pct))
  return (
    <div className="num flex items-center gap-3 text-xs text-ink-secondary">
      <div
        className="relative h-2.5 min-w-28 flex-1 overflow-hidden rounded-sm border border-line-strong bg-canvas"
        role="meter"
        aria-label="Known words"
        aria-valuenow={Math.round(v)}
        aria-valuemin={0}
        aria-valuemax={100}
      >
        <div className="h-full bg-ink" style={{ width: `${v}%` }} />
        <div className="absolute inset-y-0 w-0.5 bg-accent" style={{ left: '95%' }} aria-hidden="true" />
      </div>
      <span className="shrink-0 font-mono">
        {Math.round(v)}% known{unknown != null ? ` · ${unknown} new` : ''}
      </span>
    </div>
  )
}

function TextChip({ t }: { t: TextSummary }) {
  if (t.status === 'needs_review') return <StatusChip tone="warn">Needs check</StatusChip>
  if (t.read) return <StatusChip tone="ok">Read</StatusChip>
  return <StatusChip tone="accent">New</StatusChip>
}

function TextRow({ t }: { t: TextSummary }) {
  return (
    <ListRow
      to={`/read/${t.id}`}
      title={t.title}
      sub={t.series_episode != null ? `Episode ${t.series_episode}` : undefined}
      status={`${TOPICS[t.topic] ?? t.topic} · ${t.level} · ${t.words} words`}
      right={<TextChip t={t} />}
    />
  )
}

export function ReaderList() {
  const qc = useQueryClient()
  const { data, error } = useQuery({ queryKey: ['texts'], queryFn: () => api<TextList>('/api/texts') })
  const gen = useMutation({
    mutationFn: () => api<{ made: number }>('/api/texts/generate', {}),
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
        <p className="text-sm text-ink-muted">Loading texts…</p>
      </Page>
    )
  }
  return (
    <Page>
      <PageHeader
        title="Lesen"
        subtitle="Short German texts graded to your vocabulary, with tap-to-gloss and comprehension checks."
        right={
          <Button onClick={() => gen.mutate()} disabled={gen.isPending}>
            {gen.isPending ? 'Writing texts…' : 'Generate texts'}
          </Button>
        }
      />

      <div className="flex flex-col gap-8">
        {gen.isError && <p className="text-sm text-fix">{(gen.error as Error).message}</p>}
        {gen.data && <p className="text-sm text-ok">{gen.data.made} new texts added.</p>}

        <section className="flex flex-col gap-2.5">
          <SectionTitle meta={`${data.today.length}`}>Today</SectionTitle>
          {data.today.length === 0 ? (
            <p className="text-sm text-ink-muted">No text scheduled for today yet.</p>
          ) : (
            data.today.map((t) => <TextRow key={t.id} t={t} />)
          )}
        </section>

        {data.library.length > 0 && (
          <section className="flex flex-col gap-2.5">
            <SectionTitle meta={`${data.library.length}`}>Library</SectionTitle>
            {data.library.map((t) => (
              <TextRow key={t.id} t={t} />
            ))}
          </section>
        )}
      </div>
    </Page>
  )
}
