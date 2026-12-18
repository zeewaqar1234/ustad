import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Button, Card, Page, PageHeader, SectionTitle, StatusChip } from '../components/ui'
import { api } from '../lib/api'
import type { GrammarReview, ReviewNote } from '../lib/grammar'

interface FlaggedItem {
  id: number
  deck: string
  de: string
  en: string
  example_de: string | null
  notes: ReviewNote[]
}

export function CheckQueue() {
  const qc = useQueryClient()
  const itemsQ = useQuery({ queryKey: ['check-items'], queryFn: () => api<FlaggedItem[]>('/api/items/needs-review') })
  const grammarQ = useQuery({ queryKey: ['check-grammar'], queryFn: () => api<GrammarReview>('/api/items/needs-review/grammar') })

  const approveItem = useMutation({
    mutationFn: (id: number) => api(`/api/items/${id}/approve`, {}),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['check-items'] }),
  })
  const approvePattern = useMutation({
    mutationFn: (code: string) => api(`/api/items/patterns/${code}/approve`, {}),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['check-grammar'] }),
  })
  const approvePlacement = useMutation({
    mutationFn: (id: string) => api(`/api/items/placement/${id}/approve`, {}),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['check-grammar'] }),
  })

  const items = itemsQ.data ?? []
  const patterns = grammarQ.data?.patterns ?? []
  const placement = grammarQ.data?.placement ?? []
  const total = items.length + patterns.length + placement.length

  return (
    <Page>
      <PageHeader
        title="Check queue"
        subtitle="Generated German items flagged by LanguageTool before entering normal rotation."
        backTo="/settings"
        backLabel="Settings"
        meta={<span className="num">{total} waiting</span>}
      />

      {itemsQ.isLoading || grammarQ.isLoading ? (
        <p className="text-sm text-ink-muted">Loading queue…</p>
      ) : total === 0 ? (
        <Card className="text-sm text-ink-secondary">No items waiting for review.</Card>
      ) : (
        <div className="flex flex-col gap-7">
          {items.length > 0 && (
            <section className="flex flex-col gap-3">
              <SectionTitle meta={`${items.length}`}>Vocabulary items</SectionTitle>
              {items.map((item) => (
                <Card key={item.id} className="flex items-start justify-between gap-6 p-5">
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-baseline gap-2.5">
                      <p className="font-german text-lg font-semibold text-ink" lang="de">
                        {item.de}
                      </p>
                      <StatusChip tone="warn">Needs review</StatusChip>
                    </div>
                    <p className="mt-1 text-sm text-ink-secondary">{item.en}</p>
                    {item.example_de && (
                      <p className="font-german mt-1 text-sm text-ink-muted" lang="de">
                        {item.example_de}
                      </p>
                    )}
                    {item.notes.length > 0 && (
                      <ul className="mt-2 ml-4 list-disc text-xs text-warn">
                        {item.notes.map((n, i) => (
                          <li key={i}>{n.message}</li>
                        ))}
                      </ul>
                    )}
                  </div>
                  <Button kind="primary" disabled={approveItem.isPending} onClick={() => approveItem.mutate(item.id)}>
                    Approve
                  </Button>
                </Card>
              ))}
            </section>
          )}

          {patterns.length > 0 && (
            <section className="flex flex-col gap-3">
              <SectionTitle meta={`${patterns.length}`}>Grammar patterns</SectionTitle>
              {patterns.map((p) => (
                <Card key={p.code} className="flex items-start justify-between gap-6 p-5">
                  <div className="min-w-0 flex-1">
                    <p className="font-semibold text-ink">
                      {p.title} <span className="font-mono text-xs text-ink-muted">{p.code}</span>
                    </p>
                    {p.notes.length > 0 && (
                      <ul className="mt-2 ml-4 list-disc text-xs text-warn">
                        {p.notes.map((n, i) => (
                          <li key={i}>{n.message}</li>
                        ))}
                      </ul>
                    )}
                  </div>
                  <Button kind="primary" disabled={approvePattern.isPending} onClick={() => approvePattern.mutate(p.code)}>
                    Approve
                  </Button>
                </Card>
              ))}
            </section>
          )}

          {placement.length > 0 && (
            <section className="flex flex-col gap-3">
              <SectionTitle meta={`${placement.length}`}>Placement items</SectionTitle>
              {placement.map((pl) => (
                <Card key={pl.id} className="flex items-start justify-between gap-6 p-5">
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-medium text-ink">{pl.prompt}</p>
                    <p className="font-german mt-1 text-base text-ink-secondary" lang="de">
                      {pl.answer}
                    </p>
                  </div>
                  <Button kind="primary" disabled={approvePlacement.isPending} onClick={() => approvePlacement.mutate(pl.id)}>
                    Approve
                  </Button>
                </Card>
              ))}
            </section>
          )}
        </div>
      )}
    </Page>
  )
}
