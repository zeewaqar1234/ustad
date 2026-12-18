import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Button, Card, Page, PageHeader } from '../../components/ui'
import { api } from '../../lib/api'
import { type Episode, minutes, type PodcastStatus, type ScriptLine } from '../../lib/reading'
import { buttonClass } from '../../lib/ui'

function Script({ lines }: { lines: ScriptLine[] }) {
  return (
    <details open className="rounded-lg border border-line bg-surface p-5">
      <summary className="cursor-pointer text-sm font-semibold text-ink">
        Script ({lines.filter((l) => l.kind !== 'pause').length} lines)
      </summary>
      <ol className="mt-4 flex flex-col gap-2 text-sm">
        {lines.map((l, i) =>
          l.kind === 'pause' ? (
            <li key={i} className="font-mono text-xs text-ink-muted">
              [pause {l.text}]
            </li>
          ) : (
            <li
              key={i}
              className={
                l.kind === 'title'
                  ? 'mt-2 font-semibold text-ink'
                  : l.kind === 'answer'
                    ? 'font-german pl-4 text-base text-ink'
                    : 'text-ink-secondary'
              }
              lang={l.kind === 'prompt' ? undefined : 'de'}
            >
              {l.text}
            </li>
          ),
        )}
      </ol>
    </details>
  )
}

function Player({ ep }: { ep: Episode }) {
  return (
    <Card className="flex flex-col gap-3">
      <p className="num text-sm font-semibold text-ink">
        Episode of {ep.date} · {minutes(ep.duration_s)}
      </p>
      <audio controls preload="none" src={ep.url} className="w-full" />
      <a href={ep.url} download={`ustad-podcast-${ep.date}.${ep.format}`} className={`self-start ${buttonClass('secondary')}`}>
        Download audio
      </a>
    </Card>
  )
}

export function Podcast() {
  const qc = useQueryClient()
  const status = useQuery({ queryKey: ['podcast'], queryFn: () => api<PodcastStatus>('/api/podcast/status') })
  const piper = status.data?.piper
  const script = useQuery({
    queryKey: ['podcast', 'script'],
    queryFn: () => api<{ items: ScriptLine[] }>('/api/podcast/script'),
    enabled: piper === false,
  })
  const build = useMutation({
    mutationFn: () => api<Episode>('/api/podcast/build', {}),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['podcast'] }),
  })

  if (status.error) {
    return (
      <Page>
        <p className="text-sm text-fix">Error: {(status.error as Error).message}</p>
      </Page>
    )
  }
  if (!status.data) {
    return (
      <Page>
        <p className="text-sm text-ink-muted">Loading podcast…</p>
      </Page>
    )
  }
  const ep = build.data ?? status.data.latest

  return (
    <Page>
      <PageHeader
        backTo="/listen"
        backLabel="Hören"
        title="Commute Podcast"
        subtitle="Today’s sentences and yesterday’s mistakes, read slowly. Answer in your head during each pause, then hear the German."
      />
      <div className="flex flex-col gap-5">
        {piper ? (
          <div>
            <Button kind="primary" onClick={() => build.mutate()} disabled={build.isPending}>
              {build.isPending ? 'Building episode…' : 'Build today’s episode'}
            </Button>
          </div>
        ) : (
          <Card className="bg-note/70 p-4 text-sm text-ink-secondary">
            Audio synthesis is not configured on this server, so today’s episode is shown as a readable script below.
          </Card>
        )}
        {build.isError && <p className="text-sm text-fix">{(build.error as Error).message}</p>}
        {piper && !status.data.english_voice && (
          <p className="text-xs text-ink-muted">Prompts are German sentences to repeat (no English voice configured).</p>
        )}
        {ep && <Player ep={ep} />}
        {ep && <Script lines={ep.script} />}
        {!ep && script.data && <Script lines={script.data.items} />}
      </div>
    </Page>
  )
}
