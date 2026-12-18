import { useQuery } from '@tanstack/react-query'
import { ListRow, Page, PageHeader, StatusChip } from '../../components/ui'
import { api } from '../../lib/api'
import { humanGroup, STAGE_NAME, type RecitationRow } from '../../lib/grammar'
import { GLOSSARY } from '../../lib/ui'
import { useRecitationMode } from './useRecitationMode'

export function RecitationList() {
  const [mode, setMode] = useRecitationMode()
  const { data, error } = useQuery({
    queryKey: ['recitation'],
    queryFn: () => api<RecitationRow[]>('/api/recitation'),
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
        <p className="text-sm text-ink-muted">Loading Pahara tables…</p>
      </Page>
    )
  }
  return (
    <Page>
      <PageHeader
        backTo="/grammar"
        backLabel="Grammatik"
        title="Pahara"
        subtitle={`${GLOSSARY.Pahara}. Stage 1 shows the full table, stage 2 has gaps, stage 3 is blank. A clean recital opens the next stage the next day.`}
        right={
          <div className="inline-flex overflow-hidden rounded-md border border-line-strong bg-surface" role="group" aria-label="How to recite">
            {(['type', 'speak'] as const).map((m) => (
              <button
                key={m}
                type="button"
                aria-pressed={mode === m}
                onClick={() => setMode(m)}
                className={`px-3.5 py-2 text-sm font-medium transition-colors duration-150 ${
                  mode === m ? 'bg-ink text-white' : 'bg-surface text-ink-secondary hover:bg-canvas hover:text-ink'
                }`}
              >
                {m === 'type' ? 'Type' : 'Speak'}
              </button>
            ))}
          </div>
        }
      />

      <div className="flex flex-col gap-2.5">
        {data.map((t) => (
          <ListRow
            key={t.code}
            to={`/recitation/${t.code}${mode === 'speak' ? '?mode=speak' : ''}`}
            title={t.title}
            sub={humanGroup(t.group)}
            status={`Stage ${t.stage + 1}: ${STAGE_NAME[t.stage] ?? t.stage}${t.passes > 0 ? ` · ${t.passes} clean` : ''}`}
            right={t.passed_today ? <StatusChip tone="ok">Clean today</StatusChip> : undefined}
          />
        ))}
      </div>
    </Page>
  )
}
