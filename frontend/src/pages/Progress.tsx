import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { Link } from 'react-router'
import { Button, Card, Page, PageHeader, SectionTitle, StatusChip } from '../components/ui'
import { LevelBox } from '../features/standing/LevelBox'
import { api } from '../lib/api'
import { humanTag } from '../lib/grammar'
import { usePlans } from '../lib/plan'
import { formatDate, KIND_LABEL, rangeText, type ModuleKey, type Progress as ProgressData } from '../lib/standing'
import { INPUT_CLASS, SKILL_COLOR, type Skill, type Tone } from '../lib/ui'

interface RecordedExam {
  id: number
  taken: string
  level: 'B1' | 'B2'
  module: ModuleKey
  kind: 'practice_full' | 'practice_teil' | 'real_exam'
  teil: number | null
  raw: number | null
  raw_max: number | null
  points: number
  points_max: number
  note: string
  voided: boolean
}

const MOD_SKILL: Record<ModuleKey, Skill> = {
  lesen: 'read',
  hoeren: 'listen',
  schreiben: 'write',
  sprechen: 'speak',
}

const GRAMMAR_TONE: Record<string, Tone> = {
  solid: 'ok',
  ok: 'ok',
  shaky: 'warn',
  new: 'neutral',
}

function HoursChart({ weeks }: { weeks: { week_start: string; hours: Record<string, number> }[] }) {
  const totals = weeks.map((w) => ({
    week: w.week_start,
    total: Object.values(w.hours).reduce((a, b) => a + b, 0),
  }))
  const max = Math.max(1, ...totals.map((w) => w.total))
  const W = 560
  const H = 136
  const barW = Math.max(16, Math.floor((W - 24) / Math.max(1, totals.length)) - 6)
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="w-full max-w-[560px]" role="img" aria-label="Practice hours per week">
      <line x1="8" x2={W - 8} y1={H - 22} y2={H - 22} stroke="#D8D3C7" strokeWidth="1" />
      {totals.map((w, i) => {
        const h = Math.max(2, Math.round((w.total / max) * (H - 46)))
        const x = 12 + i * (barW + 6)
        const y = H - 22 - h
        return (
          <g key={w.week}>
            <rect x={x} y={y} width={barW} height={h} rx="2" fill={w.total > 0 ? '#1A1917' : '#EAE6DC'} />
            {w.total > 0 && (
              <text x={x + barW / 2} y={y - 5} textAnchor="middle" fontSize="9.5" fontFamily="var(--font-mono)" fill="#4D4943">
                {w.total.toFixed(1)}
              </text>
            )}
            <text x={x + barW / 2} y={H - 7} textAnchor="middle" fontSize="9.5" fontFamily="var(--font-mono)" fill="#726D65">
              {w.week.slice(5)}
            </text>
          </g>
        )
      })}
    </svg>
  )
}

function ExamSection() {
  const qc = useQueryClient()
  const q = useQuery({ queryKey: ['exam-results'], queryFn: () => api<{ results: RecordedExam[] }>('/api/exam-results') })
  const [open, setOpen] = useState(false)
  const [level, setLevel] = useState<'B1' | 'B2'>('B1')
  const [mod, setMod] = useState<ModuleKey>('lesen')
  const [kind, setKind] = useState<'real_exam' | 'practice_full'>('real_exam')
  const [taken, setTaken] = useState(() => new Date().toISOString().slice(0, 10))
  const [points, setPoints] = useState('')
  const [note, setNote] = useState('')
  const [err, setErr] = useState('')

  const add = useMutation({
    mutationFn: () =>
      api('/api/exam-results', {
        level,
        module: mod,
        kind,
        taken,
        points: Number(points),
        teile: kind === 'practice_full' ? { 1: Number(points) } : undefined,
        note: note.trim(),
      }),
    onSuccess: () => {
      setOpen(false)
      setPoints('')
      setNote('')
      setErr('')
      qc.invalidateQueries({ queryKey: ['exam-results'] })
      qc.invalidateQueries({ queryKey: ['progress'] })
      qc.invalidateQueries({ queryKey: ['readiness'] })
    },
    onError: (e: Error) => setErr(e.message),
  })

  const toggleVoid = useMutation({
    mutationFn: ({ id, voided }: { id: number; voided: boolean }) => api(`/api/exam-results/${id}/void`, { voided }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['exam-results'] })
      qc.invalidateQueries({ queryKey: ['progress'] })
      qc.invalidateQueries({ queryKey: ['readiness'] })
    },
  })

  const rows = (q.data?.results ?? []).filter((r) => !r.voided)

  return (
    <Card className="flex flex-col gap-4">
      <SectionTitle
        meta={rows.length > 0 ? `${rows.length} recorded` : 'None yet'}
        action={
          <Button onClick={() => setOpen((o) => !o)}>{open ? 'Cancel' : 'Record exam score'}</Button>
        }
      >
        Practice & official exam scores
      </SectionTitle>

      {open && (
        <form
          className="animate-fade flex flex-col gap-4 rounded-md border border-line bg-canvas p-4"
          onSubmit={(e) => {
            e.preventDefault()
            if (!points) return
            add.mutate()
          }}
        >
          <div className="grid grid-cols-4 gap-3">
            <label className="flex flex-col gap-1 text-xs font-semibold text-ink-secondary">
              Level
              <select value={level} onChange={(e) => setLevel(e.target.value as 'B1' | 'B2')} className={INPUT_CLASS}>
                <option value="B1">Goethe B1</option>
                <option value="B2">Goethe B2</option>
              </select>
            </label>
            <label className="flex flex-col gap-1 text-xs font-semibold text-ink-secondary">
              Module
              <select value={mod} onChange={(e) => setMod(e.target.value as ModuleKey)} className={INPUT_CLASS}>
                <option value="lesen">Lesen</option>
                <option value="hoeren">Hören</option>
                <option value="schreiben">Schreiben</option>
                <option value="sprechen">Sprechen</option>
              </select>
            </label>
            <label className="flex flex-col gap-1 text-xs font-semibold text-ink-secondary">
              Type
              <select value={kind} onChange={(e) => setKind(e.target.value as 'real_exam' | 'practice_full')} className={INPUT_CLASS}>
                <option value="real_exam">Official result (0-100)</option>
                <option value="practice_full">Whole practice test</option>
              </select>
            </label>
            <label className="flex flex-col gap-1 text-xs font-semibold text-ink-secondary">
              Date
              <input type="date" value={taken} onChange={(e) => setTaken(e.target.value)} className={INPUT_CLASS} required />
            </label>
          </div>

          <div className="grid grid-cols-[160px_1fr] gap-3">
            <label className="flex flex-col gap-1 text-xs font-semibold text-ink-secondary">
              {kind === 'real_exam' ? 'Points (0-100)' : 'Score'}
              <input
                type="number"
                min={0}
                max={100}
                required
                value={points}
                onChange={(e) => setPoints(e.target.value)}
                className={`${INPUT_CLASS} num`}
              />
            </label>
            <label className="flex flex-col gap-1 text-xs font-semibold text-ink-secondary">
              Note
              <input
                type="text"
                value={note}
                onChange={(e) => setNote(e.target.value)}
                className={INPUT_CLASS}
                placeholder="Model test or exam centre"
              />
            </label>
          </div>
          {err && <p className="text-xs font-semibold text-fix">{err}</p>}
          <div>
            <Button type="submit" kind="primary" disabled={!points || add.isPending}>
              {add.isPending ? 'Saving…' : 'Save score'}
            </Button>
          </div>
        </form>
      )}

      {rows.length === 0 ? (
        <p className="text-sm text-ink-muted">
          No practice or official Goethe exam scores recorded yet. Pass line is 60/100 per module.
        </p>
      ) : (
        <table className="w-full border-collapse text-left text-sm">
          <thead>
            <tr className="border-b border-line-strong text-xs font-semibold text-ink-muted">
              <th className="py-2 pr-3">Date</th>
              <th className="py-2 pr-3">Exam</th>
              <th className="py-2 pr-3">Module</th>
              <th className="py-2 pr-3">Type</th>
              <th className="py-2 pr-3 text-right">Points</th>
              <th className="py-2 pr-3">Note</th>
              <th className="py-2 text-right">Action</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-line">
            {rows.map((r) => (
              <tr key={r.id}>
                <td className="num py-2.5 pr-3 font-mono text-xs text-ink-secondary">{formatDate(r.taken)}</td>
                <td className="py-2.5 pr-3 font-medium text-ink">Goethe {r.level}</td>
                <td className="py-2.5 pr-3 font-semibold" style={{ color: SKILL_COLOR[MOD_SKILL[r.module]] }}>
                  {r.module[0].toUpperCase() + r.module.slice(1)}
                </td>
                <td className="py-2.5 pr-3 text-xs text-ink-secondary">{KIND_LABEL[r.kind] ?? r.kind}</td>
                <td className="num py-2.5 pr-3 text-right font-mono text-xs font-semibold">
                  <span className={r.points >= 60 ? 'text-ok' : 'text-fix'}>
                    {r.points}/{r.points_max}
                  </span>
                </td>
                <td className="py-2.5 pr-3 text-xs text-ink-muted">{r.note || 'None'}</td>
                <td className="py-2.5 text-right">
                  <button
                    type="button"
                    onClick={() => toggleVoid.mutate({ id: r.id, voided: true })}
                    className="text-xs text-ink-muted underline decoration-line-strong underline-offset-4 hover:text-fix"
                  >
                    Void
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </Card>
  )
}

export function Progress() {
  const prog = useQuery({ queryKey: ['progress'], queryFn: () => api<ProgressData>('/api/progress') })
  const plans = usePlans()
  const d = prog.data

  const grammarSolid = d?.grammar.filter((g) => g.state === 'solid' || g.state === 'ok').length ?? 0
  const grammarShaky = d?.grammar.filter((g) => g.state === 'shaky').length ?? 0
  const grammarTotal = d?.grammar.length ?? 0

  return (
    <Page wide>
      <PageHeader
        title="Fortschritt"
        subtitle="Measured strictly from your own answers, hours, and recorded exams. No numbers are invented."
      />

      <div className="flex flex-col gap-7">
        <LevelBox />

        {prog.isLoading && <p className="text-sm text-ink-muted">Loading detailed ledger…</p>}
        {prog.error && <p className="text-sm text-fix">Could not load progress: {(prog.error as Error).message}</p>}

        {d && (
          <>
            {/* Goethe Modules Breakdown */}
            <Card className="flex flex-col gap-4">
              <SectionTitle meta={`Pass line: ${d.pass_points}/${d.module_max_points} per module`}>
                {d.exam} modules
              </SectionTitle>
              <div className="grid grid-cols-4 gap-4">
                {d.modules.map((m) => (
                  <div key={m.module} className="flex flex-col justify-between gap-2.5 rounded-md border border-line bg-canvas/60 p-4">
                    <div>
                      <p className="text-xs font-semibold" style={{ color: SKILL_COLOR[MOD_SKILL[m.module]] }}>
                        {m.label}
                      </p>
                      <p className="num font-serif mt-1.5 text-2xl font-semibold text-ink">
                        {m.state === 'none' ? 'Not measured' : rangeText(m)}
                      </p>
                      <p className="mt-1 text-xs text-ink-muted">{m.status_word}</p>
                    </div>
                    <p className="text-xs text-ink-secondary">{m.forecast.text}</p>
                  </div>
                ))}
              </div>
            </Card>

            <ExamSection />

            <div className="grid grid-cols-2 gap-6">
              <Card className="flex flex-col gap-4">
                <SectionTitle meta="Logged hours per week">Practice hours</SectionTitle>
                {d.weekly_hours.weeks.length > 0 ? (
                  <HoursChart weeks={d.weekly_hours.weeks} />
                ) : (
                  <p className="text-sm text-ink-muted">No logged study hours yet.</p>
                )}
              </Card>

              <Card className="flex flex-col gap-4">
                <SectionTitle>Wordlist & error rate</SectionTitle>
                <dl className="num grid grid-cols-2 gap-4 text-sm">
                  <div className="rounded-md border border-line bg-canvas/60 p-4">
                    <dt className="text-xs font-semibold" style={{ color: SKILL_COLOR.vocab }}>
                      {d.wordlist.list}
                    </dt>
                    {d.wordlist.measured ? (
                      <>
                        <dd className="font-serif mt-1.5 text-2xl font-semibold text-ink">
                          {d.wordlist.mature}
                          <span className="font-sans text-sm font-normal text-ink-muted"> / {d.wordlist.list_size_official}</span>
                        </dd>
                        <p className="mt-1 text-xs text-ink-muted">mature lemmas</p>
                      </>
                    ) : (
                      <dd className="mt-1.5 text-sm text-ink-muted">{d.wordlist.note ?? 'Not measured yet.'}</dd>
                    )}
                  </div>
                  <div className="rounded-md border border-line bg-canvas/60 p-4">
                    <dt className="text-xs font-semibold text-ink-secondary">30-day error rate</dt>
                    {d.error_rate.measured ? (
                      <>
                        <dd className="font-serif mt-1.5 text-2xl font-semibold text-ink">{d.error_rate.rate_pct}%</dd>
                        <p className="mt-1 text-xs text-ink-muted">
                          target under {d.error_rate.target_pct}% ({d.error_rate.opportunities} uses)
                        </p>
                      </>
                    ) : (
                      <dd className="mt-1.5 text-sm text-ink-muted">{d.error_rate.note ?? 'Not measured yet.'}</dd>
                    )}
                  </div>
                </dl>
              </Card>
            </div>

            {/* Grammar Pattern Mastery Ledger */}
            {grammarTotal > 0 && (
              <Card className="flex flex-col gap-4">
                <SectionTitle
                  meta={`${grammarSolid} solid or ok · ${grammarShaky} shaky · ${grammarTotal} total`}
                  action={
                    <Link to="/grammar" className="text-xs font-semibold text-ink underline decoration-line-strong underline-offset-4 hover:decoration-ink">
                      Open Grammatik →
                    </Link>
                  }
                >
                  Grammar patterns
                </SectionTitle>
                <div className="grid grid-cols-3 gap-x-6 gap-y-2">
                  {d.grammar.map((g) => (
                    <Link
                      key={g.code}
                      to={`/grammar/${g.code}`}
                      className="flex items-baseline justify-between gap-2 border-b border-line py-1.5 text-sm transition-colors duration-100 hover:border-ink"
                    >
                      <span className="truncate text-ink">{g.title}</span>
                      <StatusChip tone={GRAMMAR_TONE[g.state] ?? 'neutral'}>
                        {g.accuracy !== null ? `${Math.round(g.accuracy * 100)}%` : g.state}
                      </StatusChip>
                    </Link>
                  ))}
                </div>
              </Card>
            )}

            {/* Recent Daily Plans */}
            {plans.data && plans.data.plans.length > 0 && (
              <Card className="flex flex-col gap-3">
                <SectionTitle>Recent daily plans</SectionTitle>
                <div className="divide-y divide-line">
                  {plans.data.plans.slice(0, 5).map((pl) => (
                    <div key={pl.date} className="flex items-baseline gap-4 py-2.5 text-sm">
                      <span className="num w-24 shrink-0 font-mono text-xs text-ink-muted">{formatDate(pl.date)}</span>
                      <span className="flex-1 text-ink-secondary">{pl.why}</span>
                      {pl.focus[0] && (
                        <span className="shrink-0 text-xs font-medium text-ink">
                          Focus: {humanTag(pl.focus[0].tag)}
                        </span>
                      )}
                    </div>
                  ))}
                </div>
              </Card>
            )}
          </>
        )}
      </div>
    </Page>
  )
}
