import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useEffect, useRef, useState } from 'react'
import { useParams } from 'react-router'
import { Button, Column, Kbd, NextStep, PageHeader, Verdict } from '../../components/ui'
import { UmlautKeys } from '../../components/UmlautKeys'
import { api } from '../../lib/api'
import { STAGE_NAME, type RecitationResult, type RecitationTable } from '../../lib/grammar'
import { insertAt } from '../../lib/insertAt'
import { buttonClass } from '../../lib/ui'
import { useRecitationMode } from './useRecitationMode'
import { VoiceRecitation } from './VoiceRecitation'

function passLine(r: RecitationResult): string {
  if (r.next_from !== 'tomorrow') return 'Clean table.'
  if (r.stage === 0) return 'Clean table. Gaps open tomorrow.'
  if (r.stage === 1) return 'Clean table. Blank table opens tomorrow.'
  return 'Clean table.'
}

/** /recitation/:code. ?mode=speak switches to the spoken version. */
export function Recitation() {
  const [mode] = useRecitationMode()
  return mode === 'speak' ? <VoiceRecitation /> : <TypedRecitation />
}

function TypedRecitation() {
  const { code = '' } = useParams()
  const qc = useQueryClient()
  const { data, error, refetch } = useQuery({
    queryKey: ['recitation', code],
    queryFn: () => api<RecitationTable>(`/api/recitation/${code}`),
    refetchOnWindowFocus: false,
  })
  const [typed, setTyped] = useState<Record<string, string>>({})
  const [result, setResult] = useState<RecitationResult | null>(null)
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState<string | null>(null)
  const [focus, setFocus] = useState<string | null>(null)
  const refs = useRef<Record<string, HTMLInputElement | null>>({})
  const shownAt = useRef(0)
  useEffect(() => {
    shownAt.current = Date.now()
  }, [data?.code])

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
        <p className="text-sm text-ink-muted">Loading table…</p>
      </Column>
    )
  }

  const key = (r: number, c: number) => `${r}:${c}`

  async function submit() {
    if (!data) return
    const rows = data.rows.map((row, r) => row.map((cell, c) => (c === 0 ? (cell ?? '') : (typed[key(r, c)] ?? '').trim())))
    setBusy(true)
    setErr(null)
    try {
      const res = await api<RecitationResult>(`/api/recitation/${code}`, {
        rows,
        elapsed_ms: Date.now() - shownAt.current,
      })
      setResult(res)
      qc.invalidateQueries({ queryKey: ['recitation'] })
    } catch (e) {
      setErr((e as Error).message)
    } finally {
      setBusy(false)
    }
  }

  async function again() {
    setResult(null)
    setTyped({})
    shownAt.current = Date.now()
    await refetch()
  }

  return (
    <Column>
      <PageHeader
        backTo="/recitation"
        backLabel="Pahara"
        title={data.title}
        subtitle={`Typed · Stage ${data.stage + 1}: ${STAGE_NAME[data.stage] ?? data.stage_name}. ${
          data.stage === 0
            ? 'Read each row, then type it.'
            : data.stage === 1
              ? 'Some cells are hidden. Type every cell.'
              : 'Only the first column is shown. Type the rest.'
        }`}
      />

      <div className="flex flex-col gap-5">
        {result && (
          <Verdict tone={result.passed ? 'ok' : 'fix'}>
            {result.passed ? passLine(result) : `${result.wrong} ${result.wrong === 1 ? 'cell' : 'cells'} to fix.`}
          </Verdict>
        )}

        <form
          className="flex flex-col gap-3.5"
          onSubmit={(e) => {
            e.preventDefault()
            if (!result && !busy) void submit()
          }}
        >
          {data.rows.map((row, r) => (
            <section key={r} className="rounded-lg border border-line bg-surface p-5">
              <p className="font-german text-lg font-semibold text-ink" lang="de">
                {row[0]}
              </p>
              <div className="mt-3 grid grid-cols-2 gap-3.5">
                {row.slice(1).map((cell, i) => {
                  const c = i + 1
                  const k = key(r, c)
                  const res = result?.cells[r]?.[c]
                  return (
                    <label key={c} className="flex flex-col gap-1">
                      <span className="flex items-baseline justify-between gap-2 text-xs text-ink-muted">
                        <span className="font-medium">{data.columns[c]}</span>
                        {!result && cell !== null && (
                          <span className="font-german text-sm font-medium text-ink" lang="de">
                            {cell}
                          </span>
                        )}
                      </span>
                      {res ? (
                        <span className="flex items-baseline gap-2 py-1" lang="de">
                          <span className={`font-semibold ${res.ok ? 'text-ok' : 'text-fix'}`} aria-label={res.ok ? 'right' : 'wrong'}>
                            {res.ok ? '✓' : '✗'}
                          </span>
                          <span className={`font-german text-base ${res.ok ? 'text-ok' : 'text-fix line-through'}`}>
                            {res.given || '(nothing)'}
                          </span>
                          {!res.ok && <span className="font-german text-base font-semibold text-ok">→ {res.expected}</span>}
                        </span>
                      ) : (
                        <input
                          ref={(el) => {
                            refs.current[k] = el
                          }}
                          value={typed[k] ?? ''}
                          onChange={(e) => setTyped((t) => ({ ...t, [k]: e.target.value }))}
                          onFocus={() => setFocus(k)}
                          lang="de"
                          autoComplete="off"
                          autoCorrect="off"
                          autoCapitalize="off"
                          spellCheck={false}
                          aria-label={`${row[0] ?? ''} ${data.columns[c]}`}
                          className="font-german w-full rounded-md border border-line-strong bg-canvas/40 px-3 py-2 text-base text-ink focus:border-ink focus:bg-surface focus:outline-none focus:ring-2 focus:ring-ink/10"
                        />
                      )}
                    </label>
                  )
                })}
              </div>
            </section>
          ))}
          {!result && (
            <div className="flex flex-col gap-3 pt-1">
              <UmlautKeys
                onKey={(ch) => {
                  if (!focus) return
                  const v = insertAt(refs.current[focus] ?? null, typed[focus] ?? '', ch)
                  setTyped((t) => ({ ...t, [focus]: v }))
                }}
              />
              <div className="flex items-center gap-4">
                <Button kind="primary" type="submit" disabled={busy}>
                  Check table
                </Button>
                <span className="flex items-center gap-1.5 text-xs text-ink-muted">
                  <Kbd>Enter</Kbd>
                  <span>in any cell checks the table</span>
                </span>
              </div>
            </div>
          )}
        </form>

        {err && <p className="text-sm text-fix">Error: {err}</p>}

        {result &&
          (result.passed ? (
            <NextStep
              primaryTo="/recitation"
              primaryLabel="Back to Pahara"
              secondary={
                <Button kind="quiet" onClick={again}>
                  Practise again
                </Button>
              }
            />
          ) : (
            <div className="flex items-center gap-3">
              <button onClick={again} autoFocus className={buttonClass('primary')}>
                Try again
              </button>
              <Button kind="quiet" to="/recitation">
                Back to Pahara
              </Button>
            </div>
          ))}
      </div>
    </Column>
  )
}
