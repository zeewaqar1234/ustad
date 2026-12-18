import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { Link } from 'react-router'
import { Button, StatusChip } from '../../components/ui'
import { api } from '../../lib/api'
import { dayText, hours, pct, trendText, type InsightOut, type Readiness, type SkillReadiness } from '../../lib/readiness'
import { INPUT_CLASS, SKILL_COLOR, type Skill, type Tone } from '../../lib/ui'

const MEASURE_TO: Record<string, string> = {
  grammar: '/grammar',
  vocab: '/sabaq',
  reading: '/read',
  listening: '/listen',
  writing: '/homework',
  speaking: '/voice',
}

const STATUS_TONE: Record<SkillReadiness['status'], Tone> = {
  at_or_above: 'ok',
  near: 'warn',
  below: 'fix',
  few: 'neutral',
  none: 'neutral',
}

const SKILL_KEY: Record<string, Skill> = {
  grammar: 'grammar',
  vocab: 'vocab',
  reading: 'read',
  listening: 'listen',
  writing: 'write',
  speaking: 'speak',
}

function Ladder({ level, exam }: { level: Readiness['level']; exam: string }) {
  const bands = level.bands.length ? level.bands : ['A1', 'A2', 'B1', 'B2']
  const W = 400
  const pad = 28
  const step = bands.length > 1 ? (W - pad * 2) / (bands.length - 1) : 0
  const x = (i: number) => pad + i * step
  const targetIdx = Math.max(0, bands.indexOf(level.goal_band))
  const currentIdx = level.working_on ? bands.indexOf(level.working_on) : level.passed.length ? bands.indexOf(level.passed[level.passed.length - 1]) : -1

  return (
    <svg
      viewBox={`0 0 ${W} 64`}
      className="mt-1 w-full max-w-[400px]"
      role="img"
      aria-label={level.label ? `Level ladder: ${level.plain ?? level.label}, target ${exam}` : `Level ladder: not placed yet, target ${exam}`}
    >
      <line x1={x(0)} x2={x(bands.length - 1)} y1="30" y2="30" stroke="#D8D3C7" strokeWidth="2.5" strokeLinecap="round" />
      <line x1={x(targetIdx)} x2={x(targetIdx)} y1="12" y2="46" stroke="var(--color-accent)" strokeWidth="2" />
      <text x={x(targetIdx)} y="9" textAnchor="middle" fontSize="10.5" fontWeight="600" fill="var(--color-accent)">
        {exam}
      </text>
      {bands.map((b, i) => {
        const passed = level.passed.includes(b)
        return (
          <g key={b}>
            <circle
              cx={x(i)}
              cy="30"
              r="3.8"
              fill={passed ? '#166534' : '#FFFFFF'}
              stroke={passed ? '#166534' : '#A6A095'}
              strokeWidth="1.5"
            />
            <text x={x(i)} y="57" textAnchor="middle" fontSize="11.5" fontWeight={i === targetIdx ? '600' : '500'} fill="#57534E">
              {b}
            </text>
          </g>
        )
      })}
      {currentIdx >= 0 && (
        <g>
          <circle cx={x(currentIdx)} cy="30" r="6.5" fill="#1A1917" />
          <circle cx={x(currentIdx)} cy="30" r="2.2" fill="#FFFFFF" />
          <text x={x(currentIdx)} y="18" textAnchor="middle" fontSize="10.5" fontWeight="700" fill="#1A1917">
            You
          </text>
        </g>
      )}
    </svg>
  )
}

function SplitBar({ label, done, left, doneText, leftText }: { label: string; done: number; left: number | null; doneText: string; leftText: string }) {
  const total = done + (left ?? 0)
  const share = total > 0 ? Math.min(1, Math.max(0, done / total)) : 0
  return (
    <div className="flex flex-col gap-1.5">
      <div className="num flex flex-wrap items-baseline justify-between gap-2 text-xs text-ink-secondary">
        <span className="font-semibold text-ink">{label}</span>
        <span>
          {doneText} · {leftText}
        </span>
      </div>
      <div className="h-2.5 w-full overflow-hidden rounded-sm border border-line bg-canvas" aria-hidden="true">
        <div className="h-full bg-ink transition-[width] duration-200" style={{ width: `${share * 100}%` }} />
      </div>
    </div>
  )
}

function GoalPrompt({ goals }: { goals: Readiness['goals'] }) {
  const qc = useQueryClient()
  const [date, setDate] = useState(goals.target_date ?? '')
  const save = useMutation({
    mutationFn: () =>
      api('/api/goals', {
        target_exam: goals.target_exam,
        target_date: date || null,
        weekly_hours: goals.weekly_hours,
      }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['readiness'] }),
  })
  return (
    <form
      className="flex flex-wrap items-center gap-2 text-sm"
      onSubmit={(e) => {
        e.preventDefault()
        if (date) save.mutate()
      }}
    >
      <label htmlFor="goal-date" className="text-ink-secondary">
        Set your exam date:
      </label>
      <input
        id="goal-date"
        type="date"
        value={date}
        onChange={(e) => setDate(e.target.value)}
        className={`${INPUT_CLASS} !w-auto py-1.5 text-sm`}
      />
      <Button type="submit" disabled={!date || save.isPending}>
        Save
      </Button>
    </form>
  )
}

function TimeToGoal({ d }: { d: Readiness }) {
  const m = d.milestone
  const done = d.hours_since_placement
  const pace = d.pace.measured ? (d.pace.hours_per_week ?? 0) : null
  return (
    <div className="flex flex-col gap-3.5">
      <h3 className="text-sm font-semibold text-ink">Time to goal</h3>
      {d.goals.target_date ? (
        <p className="num text-sm text-ink-secondary">
          <span className="font-semibold text-ink">{d.target.exam}</span> by {dayText(d.goals.target_date)}
          {m.days_left !== null && m.days_left >= 0 ? `, ${m.days_left} days left` : ', the date has passed'}.{' '}
          <Link to="/settings#goal" className="font-medium text-ink underline decoration-line-strong underline-offset-4 hover:decoration-ink">
            Change
          </Link>
        </p>
      ) : (
        <GoalPrompt goals={d.goals} />
      )}
      {done !== null && m.hours_needed === null ? (
        <p className="num text-sm text-ink-secondary">
          <span className="font-semibold text-ink">{hours(done)}</span> practised since placement.{' '}
          {m.state === 'reached' ? 'Every practised skill is at the line.' : 'Hours still needed: not known yet.'}
        </p>
      ) : done !== null ? (
        <SplitBar
          label="Hours"
          done={done}
          left={m.hours_needed}
          doneText={`${hours(done)} practised since placement`}
          leftText={`about ${hours(m.hours_needed!)} more`}
        />
      ) : (
        <p className="text-sm text-ink-secondary">
          Hours are counted from your placement test.{' '}
          <Link to="/placement" className="font-semibold text-ink underline underline-offset-4">
            Take it
          </Link>
          .
        </p>
      )}
      <dl className="num grid grid-cols-[110px_1fr] gap-x-4 gap-y-1.5 border-t border-line pt-3 text-sm">
        <dt className="font-medium text-ink-muted">Your pace</dt>
        <dd className="text-ink">{pace !== null ? `${pace.toFixed(1)} h/week, last 4 weeks` : d.pace.note}</dd>
        {m.needed_per_week !== null && (
          <>
            <dt className="font-medium text-ink-muted">Needed</dt>
            <dd className="text-ink">
              {m.needed_per_week.toFixed(1)} h/week to make your date
              {pace !== null &&
                (m.needed_per_week > pace
                  ? `, ${(m.needed_per_week - pace).toFixed(1)} h/week more than now`
                  : ', you are on track')}
            </dd>
          </>
        )}
        <dt className="font-medium text-ink-muted">At your pace</dt>
        <dd className="text-ink">
          {m.state === 'reached'
            ? 'Every practised skill is at the line now.'
            : m.state === 'date' && m.forecast_date
              ? `Practised skills at the line about ${dayText(m.forecast_date)}${m.slowest ? ` (${m.slowest} is slowest)` : ''}${m.unclear.length ? `. ${m.unclear.join(', ')}: more answers decide` : ''}`
              : m.state === 'none'
                ? 'Not measured yet.'
                : (m.text ?? 'Not measured yet.')}
        </dd>
      </dl>
    </div>
  )
}

function RangeBar({ s, line }: { s: SkillReadiness; line: number }) {
  const W = 200
  const x = (v: number) => 2 + v * (W - 4)
  if (s.mean === null || s.lo === null || s.hi === null) return null
  return (
    <svg viewBox={`0 0 ${W} 18`} className="w-[196px]" aria-hidden="true">
      <rect x="2" y="7" width={W - 4} height="4" rx="1" fill="#EAE6DC" />
      <rect x={x(s.lo)} y="4" width={Math.max(3, x(s.hi) - x(s.lo))} height="10" rx="1.5" fill="#B5AFA3" data-testid="range" />
      <line x1={x(line)} x2={x(line)} y1="1" y2="17" stroke="var(--color-accent)" strokeWidth="2" />
      <circle cx={x(s.mean)} cy="9" r="4" fill="#1A1917" />
    </svg>
  )
}

export function SkillTable({ d }: { d: Readiness }) {
  const notes = d.skills.filter((s) => s.proxy)
  return (
    <div className="border-t border-line pt-5">
      <table className="w-full border-collapse text-left text-sm" aria-label="Skills">
        <thead>
          <tr className="border-b border-line-strong text-xs font-semibold text-ink-muted">
            <th className="py-2 pr-4">Skill</th>
            <th className="py-2 pr-4">Right in practice</th>
            <th className="py-2 pr-4">Likely range (line: {pct(d.line.share)})</th>
            <th className="py-2 pr-4 text-right">Answers</th>
            <th className="py-2 pr-4">Last 4 weeks</th>
            <th className="py-2 text-right">Status</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-line">
          {d.skills.map((s) => (
            <tr key={s.skill} data-testid={`skill-${s.skill}`}>
              <td className="py-2.5 pr-4 font-semibold" style={{ color: SKILL_COLOR[SKILL_KEY[s.skill] ?? 'grammar'] }}>
                {s.label}
                {s.proxy && <sup>*</sup>}
              </td>
              {s.measured ? (
                <>
                  <td className="num py-2.5 pr-4">
                    <span className="font-semibold text-ink">{pct(s.mean)}</span>{' '}
                    <span className="text-xs text-ink-muted">
                      ({pct(s.lo)} to {pct(s.hi)})
                    </span>
                  </td>
                  <td className="py-2.5 pr-4">
                    <RangeBar s={s} line={d.line.share} />
                  </td>
                  <td className="num py-2.5 pr-4 text-right font-mono text-xs text-ink-secondary">{s.n}</td>
                  <td className="num py-2.5 pr-4 text-xs text-ink-secondary">
                    {s.placement_only ? 'Placement test only' : trendText(s.trend_pts)}
                  </td>
                  <td className="py-2.5 text-right">
                    <StatusChip tone={STATUS_TONE[s.status]}>{s.status_word}</StatusChip>
                  </td>
                </>
              ) : (
                <td colSpan={5} className="py-2.5 text-sm text-ink-muted">
                  {s.status === 'few' ? `${s.status_word}.` : 'Not measured yet.'}{' '}
                  <Link to={MEASURE_TO[s.skill]} className="font-medium text-ink underline decoration-line-strong underline-offset-4 hover:decoration-ink">
                    {s.measure}
                  </Link>
                </td>
              )}
            </tr>
          ))}
        </tbody>
      </table>
      <details className="mt-3 text-xs text-ink-muted">
        <summary className="cursor-pointer font-semibold text-ink-secondary hover:text-ink">How these numbers are made</summary>
        <div className="mt-2 flex max-w-[76ch] flex-col gap-1.5 leading-relaxed">
          <p>
            Right in practice: the share of your answers in the app that were right. The app’s lessons are written at B1, so these are percents on B1 material, not a level.
          </p>
          <p>
            Likely range: where the true share probably lies (95%). Few answers give a wide range; more practice narrows it. Older answers count less. A percent appears after 10 answers.
          </p>
          <p>
            Status compares the range with the {pct(d.line.share)} line, the placement test’s pass rule. Last 4 weeks: share right in the last 4 weeks minus the 4 weeks before, once each has 10 answers.
          </p>
          {notes.map((s) => (
            <p key={s.skill}>
              * {s.label}: {s.proxy}
            </p>
          ))}
        </div>
      </details>
    </div>
  )
}

export function InsightPanel() {
  const [data, setData] = useState<InsightOut | null>(null)
  const [err, setErr] = useState('')
  const run = useMutation({
    mutationFn: (refresh: boolean) => api<InsightOut>(`/api/readiness/insight${refresh ? '?refresh=true' : ''}`, {}),
    onSuccess: setData,
    onError: (e: Error) => setErr(e.message),
  })
  return (
    <div className="border-t border-line pt-4">
      <div className="flex flex-wrap items-center gap-4">
        <Button
          disabled={run.isPending}
          onClick={() => {
            setErr('')
            run.mutate(!!data)
          }}
        >
          {data ? 'Explain again' : 'Explain in words'}
        </Button>
        <span className="text-xs text-ink-muted">
          {run.isPending ? 'Reading your numbers…' : 'Summarises the numbers above in plain words without altering them.'}
        </span>
        {err && (
          <span role="alert" className="text-xs font-medium text-fix">
            {err}
          </span>
        )}
      </div>
      {data && (
        <div className="animate-fade mt-4 rounded-md border border-line bg-note px-5 py-4 text-sm leading-relaxed text-ink" data-testid="insight">
          <p>{data.summary}</p>
          {(['strengths', 'weaknesses', 'next_steps'] as const).map(
            (k) =>
              data[k].length > 0 && (
                <div key={k} className="mt-3">
                  <p className="text-xs font-semibold text-ink-secondary">
                    {{ strengths: 'Holding up', weaknesses: 'Needs work', next_steps: 'Next' }[k]}
                  </p>
                  <ul className="mt-1 ml-4 list-disc space-y-0.5 text-ink">
                    {data[k].map((t) => (
                      <li key={t}>{t}</li>
                    ))}
                  </ul>
                </div>
              ),
          )}
          <p className="mt-3 text-xs text-ink-muted">
            {data.source === 'model'
              ? 'Checked summary: any figure not present in your ledger is rejected.'
              : 'Deterministic summary generated directly from your recorded numbers.'}
          </p>
        </div>
      )}
    </div>
  )
}

/** Top of Fortschritt: level ladder, time to goal, skills table, and plain-language summary. */
export function LevelBox() {
  const { data, error } = useQuery({ queryKey: ['readiness'], queryFn: () => api<Readiness>('/api/readiness') })
  if (error) return <p className="text-sm text-fix">Error: {(error as Error).message}</p>
  if (!data) return null
  const lv = data.level
  return (
    <section aria-label="Your level" className="flex flex-col gap-6 rounded-lg border border-line bg-surface p-6">
      <div className="grid grid-cols-2 gap-10">
        <div className="flex flex-col gap-2.5">
          <h3 className="text-sm font-semibold text-ink">Your level</h3>
          {lv.label ? (
            <div>
              <p className="font-serif text-[1.7rem] font-semibold leading-tight text-ink">{lv.plain ?? lv.label}</p>
              <p className="mt-1 text-sm text-ink-secondary">
                From the placement test{lv.taken ? `, ${dayText(lv.taken)}` : ''} (band {lv.label}). Not an official CEFR certificate. Only a retake moves it.
              </p>
            </div>
          ) : (
            <p className="text-sm text-ink-secondary">
              Not placed yet.{' '}
              <Link to="/placement" className="font-semibold text-ink underline underline-offset-4">
                Take the placement test
              </Link>{' '}
              (about 20 minutes).
            </p>
          )}
          <Ladder level={lv} exam={data.target.exam.replace('Goethe-Zertifikat ', '') + ' exam'} />
          <p
            className={`text-sm ${
              data.move_up.ready
                ? 'rounded-md border border-ok-line bg-ok-soft px-3.5 py-2.5 font-medium text-ok'
                : 'text-ink-secondary'
            }`}
          >
            {data.move_up.text}
            {data.move_up.ready && (
              <>
                {' '}
                <Link to="/placement" className="font-semibold underline underline-offset-4">
                  Retake the placement test
                </Link>
              </>
            )}
          </p>
          {data.b2_note && <p className="text-xs text-ink-muted">{data.b2_note}</p>}
        </div>
        <TimeToGoal d={data} />
      </div>
      <SkillTable d={data} />
      {data.milestone.note && <p className="-mt-2 text-xs text-ink-muted">{data.milestone.note}</p>}
      <InsightPanel />
    </section>
  )
}
