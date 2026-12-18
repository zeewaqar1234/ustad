import { useQuery } from '@tanstack/react-query'
import { Link, useParams } from 'react-router'
import { Button, Card as Box, Page, PageHeader, SectionTitle } from '../../components/ui'
import { api } from '../../lib/api'
import { CONTEXT_LABEL, humanGroup, humanTag, type PatternCard as Card } from '../../lib/grammar'
import { SKILL_COLOR } from '../../lib/ui'

export function PatternCard() {
  const { code = '' } = useParams()
  const { data, error } = useQuery({
    queryKey: ['pattern', code],
    queryFn: () => api<Card>(`/api/patterns/${code}`),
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
        <p className="text-sm text-ink-muted">Loading pattern…</p>
      </Page>
    )
  }
  const { slot_diagram: slots, common_error: err } = data
  const blocked = data.status === 'needs_review'

  return (
    <Page>
      <PageHeader
        backTo="/grammar"
        backLabel="Grammatik"
        title={data.title}
        subtitle={`Pattern ${data.order} · ${humanGroup(data.group)}${data.done ? ' · Done' : ''}`}
      />

      <div className="flex flex-col gap-6">
        <Box className="bg-note/60">
          <p className="text-xs font-semibold" style={{ color: SKILL_COLOR.grammar }}>
            The rule
          </p>
          <p className="mt-2 text-[1.05rem] leading-relaxed text-ink">{data.rule_en}</p>
        </Box>

        <section className="flex flex-col gap-2.5">
          <SectionTitle>Sentence structure</SectionTitle>
          <div className="max-w-full overflow-x-auto rounded-lg border border-line bg-surface">
            <table className="w-full border-collapse text-sm" lang="de">
              <thead>
                <tr className="border-b border-line-strong bg-canvas/70">
                  {slots.labels.map((l, i) => (
                    <th
                      key={i}
                      lang="en"
                      className="px-4 py-2.5 text-left font-mono text-xs font-semibold whitespace-nowrap text-ink-secondary"
                    >
                      {l}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {slots.rows.map((r, ri) => (
                  <tr key={ri}>
                    {r.map((c, ci) => (
                      <td key={ci} className="font-german px-4 py-3 text-[1.05rem] whitespace-nowrap text-ink">
                        {c}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        <section className="flex flex-col gap-2.5">
          <SectionTitle>Examples in context</SectionTitle>
          <div className="divide-y divide-line overflow-hidden rounded-lg border border-line bg-surface">
            {data.examples.map((ex) => (
              <div key={ex.de} className="px-5 py-4">
                <p className="text-xs font-medium text-ink-muted">{CONTEXT_LABEL[ex.context] ?? ex.context}</p>
                <p className="font-german mt-1 text-[1.15rem] font-medium text-ink" lang="de">
                  {ex.de}
                </p>
                <p className="mt-0.5 text-sm text-ink-secondary">{ex.en}</p>
              </div>
            ))}
          </div>
        </section>

        <section className="rounded-lg border border-line bg-surface p-5">
          <p className="text-xs font-semibold text-ink-muted">Common error · {humanTag(err.tag)}</p>
          <div className="mt-2.5 flex flex-col gap-1">
            <p className="font-german text-[1.1rem] text-fix line-through decoration-2" lang="de">
              {err.wrong}
            </p>
            <p className="font-german text-[1.15rem] font-semibold text-ok" lang="de">
              {err.right}
            </p>
          </div>
          <p className="mt-2 text-sm leading-relaxed text-ink-secondary">{err.note_en}</p>
        </section>

        <div className="flex flex-wrap items-center gap-3 pt-1">
          {blocked ? (
            <p className="w-full rounded-md border border-warn-line bg-warn-soft px-4 py-3 text-sm text-warn">
              In check queue. Drills open after you approve this pattern.{' '}
              <Link to="/check" className="font-semibold underline underline-offset-4">
                Check queue
              </Link>
            </p>
          ) : (
            <Button kind="primary" to={`/grammar/${data.code}/drills`}>
              Start drills
            </Button>
          )}
          <Button to="/homework">Homework for this pattern</Button>
        </div>
      </div>
    </Page>
  )
}
