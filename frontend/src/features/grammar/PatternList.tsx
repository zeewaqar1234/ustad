import { useQuery } from '@tanstack/react-query'
import { Link } from 'react-router'
import { Button, Card, Page, PageHeader, SectionTitle, StatusChip, TutorNote } from '../../components/ui'
import { api } from '../../lib/api'
import { humanGroup, type PatternList as Patterns, type PatternRow } from '../../lib/grammar'
import { GLOSSARY, SKILL_COLOR } from '../../lib/ui'

function chip(p: PatternRow, current: string | null) {
  if (p.status === 'needs_review') return <StatusChip tone="warn">In check queue</StatusChip>
  if ((p.done || p.known) && p.state === 'shaky') return <StatusChip tone="warn">Shaky</StatusChip>
  if (p.done) return <StatusChip tone="ok">Done</StatusChip>
  if (p.known) return <StatusChip tone="ok">Known</StatusChip>
  if (p.code === current) return <StatusChip tone="accent">Today</StatusChip>
  if (p.rounds > 0) return <StatusChip>Best {Math.round(p.best_pct * 100)}%</StatusChip>
  return <StatusChip>Not started</StatusChip>
}

export function PatternList() {
  const { data, error } = useQuery({ queryKey: ['patterns'], queryFn: () => api<Patterns>('/api/patterns') })
  if (error) {
    return (
      <Page wide>
        <p className="text-sm text-fix">Error: {(error as Error).message}</p>
      </Page>
    )
  }
  if (!data) {
    return (
      <Page wide>
        <p className="text-sm text-ink-muted">Loading grammar patterns…</p>
      </Page>
    )
  }

  const current = data.patterns.find((p) => p.code === data.current)
  const done = data.patterns.filter((p) => p.done || p.known).length

  // Group patterns cleanly while preserving original curriculum order
  const groups: { name: string; items: PatternRow[] }[] = []
  for (const p of data.patterns) {
    const label = humanGroup(p.group)
    let g = groups.find((x) => x.name === label)
    if (!g) {
      g = { name: label, items: [] }
      groups.push(g)
    }
    g.items.push(p)
  }

  return (
    <Page wide>
      <PageHeader
        title="Grammatik"
        subtitle={`Work and exam German patterns. ${done} of ${data.patterns.length} done or known from placement.`}
        right={
          <Button to="/recitation" title={`Pahara: ${GLOSSARY.Pahara}`}>
            Pahara (tables)
          </Button>
        }
      />

      <div className="flex flex-col gap-8">
        {current ? (
          <section className="flex flex-col gap-2.5">
            <SectionTitle>Today’s pattern</SectionTitle>
            <Card className="flex items-center justify-between gap-6 p-5">
              <div className="min-w-0">
                <p className="text-xs font-semibold" style={{ color: SKILL_COLOR.grammar }}>
                  Pattern {current.order} · {humanGroup(current.group)}
                </p>
                <p className="font-serif mt-1 text-[1.35rem] font-semibold text-ink">{current.title}</p>
                <div className="mt-1.5">{chip(current, data.current)}</div>
              </div>
              <Button kind="primary" to={`/grammar/${current.code}`}>
                Open pattern
              </Button>
            </Card>
          </section>
        ) : (
          <TutorNote>
            <p>All patterns done. Revisit any shaky rule below or practise Pahara tables.</p>
          </TutorNote>
        )}

        <div className="flex flex-col gap-7">
          {groups.map((g) => {
            const gDone = g.items.filter((p) => p.done || p.known).length
            return (
              <section key={g.name} className="flex flex-col gap-2.5">
                <SectionTitle meta={`${gDone} of ${g.items.length}`}>{g.name}</SectionTitle>
                <ul className="grid grid-cols-2 gap-2.5">
                  {g.items.map((p) => {
                    const isCurrent = p.code === data.current
                    return (
                      <li key={p.code}>
                        <Link
                          to={`/grammar/${p.code}`}
                          className={`flex items-center gap-3.5 rounded-lg border px-4 py-3 transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-ink ${
                            isCurrent
                              ? 'border-accent/50 bg-accent-soft/40 hover:border-accent'
                              : 'border-line bg-surface hover:border-line-strong hover:bg-canvas/40'
                          }`}
                        >
                          <span className="num w-6 shrink-0 font-mono text-xs text-ink-muted">
                            {String(p.order).padStart(2, '0')}
                          </span>
                          <span className="min-w-0 flex-1 truncate font-medium text-ink">{p.title}</span>
                          {chip(p, data.current)}
                        </Link>
                      </li>
                    )
                  })}
                </ul>
              </section>
            )
          })}
        </div>
      </div>
    </Page>
  )
}
