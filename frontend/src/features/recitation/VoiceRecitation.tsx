import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { useParams } from 'react-router'
import { Button, Column, NextStep, PageHeader, SessionProgress, Verdict } from '../../components/ui'
import { api } from '../../lib/api'
import { STAGE_NAME, type RecitationResult, type RecitationTable } from '../../lib/grammar'
import { TalkInput, type SendMeta } from '../voice/TalkInput'

// One row at a time: Zee says the row, checks the text, then advances.
// No timer, no auto turn-end: only Send ends a row.
export function VoiceRecitation() {
  const { code = '' } = useParams()
  const qc = useQueryClient()
  const { data, error, refetch } = useQuery({
    queryKey: ['recitation', code],
    queryFn: () => api<RecitationTable>(`/api/recitation/${code}`),
    refetchOnWindowFocus: false,
  })
  const [said, setSaid] = useState<string[]>([])
  const [result, setResult] = useState<(RecitationResult & { heard: string[] }) | null>(null)
  const [err, setErr] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [elapsed, setElapsed] = useState(0)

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
        <p className="text-sm text-ink-muted">Loading spoken table…</p>
      </Column>
    )
  }
  const row = said.length

  async function submit(rows: string[]) {
    setBusy(true)
    setErr(null)
    try {
      setResult(await api(`/api/recitation/${code}/voice`, { rows, elapsed_ms: elapsed }))
      qc.invalidateQueries({ queryKey: ['recitation'] })
    } catch (e) {
      setErr((e as Error).message)
    } finally {
      setBusy(false)
    }
  }

  async function again() {
    setResult(null)
    setSaid([])
    setElapsed(0)
    await refetch()
  }

  function next(text: string, meta: SendMeta) {
    const rows = [...said, text]
    setSaid(rows)
    setElapsed((ms) => ms + meta.elapsed_ms)
    if (rows.length === data!.rows.length) void submit(rows)
  }

  return (
    <Column>
      <PageHeader
        backTo="/recitation?mode=speak"
        backLabel="Pahara"
        title={data.title}
        subtitle={`Spoken · Stage ${data.stage + 1}: ${STAGE_NAME[data.stage] ?? data.stage_name}. No clock. Say each row at your own pace.`}
      />

      <div className="flex flex-col gap-5">
        <SessionProgress done={Math.min(row, data.rows.length)} total={data.rows.length} label="Rows recited" />

        {result && (
          <Verdict tone={result.passed ? 'ok' : 'fix'}>
            {result.passed ? 'Clean table.' : `${result.wrong} ${result.wrong === 1 ? 'cell' : 'cells'} to fix.`}
          </Verdict>
        )}

        <ol className="flex flex-col gap-2.5">
          {data.rows.map((cells, r) => (
            <li
              key={r}
              className={`rounded-lg border px-5 py-4 transition-colors duration-150 ${
                r === row && !result ? 'border-ink bg-surface' : 'border-line bg-surface/80'
              }`}
            >
              <p className="font-german text-lg text-ink" lang="de">
                <span className="font-semibold">{cells[0]}</span>{' '}
                {result
                  ? result.cells[r].slice(1).map((c, i) => (
                      <span key={i} className={`mr-2.5 inline-block ${c.ok ? 'text-ok' : 'font-semibold text-fix underline'}`}>
                        <span aria-label={c.ok ? 'right' : 'wrong'}>{c.ok ? '✓' : '✗'}</span>{' '}
                        {c.ok ? c.expected : `${c.expected} (missed)`}
                      </span>
                    ))
                  : cells.slice(1).map((c, i) => (
                      <span key={i} className="mr-2 text-ink-secondary">
                        {c ?? '____'}
                      </span>
                    ))}
              </p>
              {said[r] !== undefined && (
                <p className="mt-1 text-xs text-ink-muted" lang="de">
                  Heard: {said[r]}
                </p>
              )}
            </li>
          ))}
        </ol>

        {!result && row < data.rows.length && (
          <div className="flex flex-col gap-2.5 rounded-lg border border-line bg-surface p-5">
            <p className="text-xs font-semibold text-ink-secondary">
              Row {row + 1} of {data.rows.length}
            </p>
            <TalkInput key={row} busy={busy} sendLabel="Next row" onSend={next} />
          </div>
        )}

        {!result && err && said.length === data.rows.length && (
          <div>
            <Button kind="primary" onClick={() => submit(said)} disabled={busy}>
              Check again
            </Button>
          </div>
        )}

        {result &&
          (result.passed ? (
            <NextStep
              primaryTo="/recitation?mode=speak"
              primaryLabel="Back to Pahara"
              secondary={
                <Button kind="quiet" onClick={again}>
                  Practise again
                </Button>
              }
            />
          ) : (
            <div className="flex items-center gap-3">
              <Button kind="primary" onClick={again}>
                Try again
              </Button>
              <Button kind="quiet" to="/recitation?mode=speak">
                Back to Pahara
              </Button>
            </div>
          ))}
        {err && <p className="text-sm text-fix">Error: {err}</p>}
      </div>
    </Column>
  )
}
