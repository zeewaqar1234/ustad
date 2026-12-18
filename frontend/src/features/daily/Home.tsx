import { useQuery } from '@tanstack/react-query'
import { Link } from 'react-router'
import { Card, Page, PageHeader, SectionTitle, StatusChip, TutorNote } from '../../components/ui'
import { api, type Daily } from '../../lib/api'
import { usePlan } from '../../lib/plan'
import type { Readiness } from '../../lib/readiness'
import { buttonClass, GLOSSARY, SKILL_COLOR, type Skill } from '../../lib/ui'

function greeting(hour: number) {
  if (hour < 12) return 'Good morning'
  if (hour < 18) return 'Good afternoon'
  return 'Good evening'
}

interface SessionStep {
  key: string
  label: string
  sub?: string
  why?: string | null
  done: boolean
  locked?: string | null
  status?: string
  to: string
}

function StandSummary({ r }: { r: Readiness }) {
  const lv = r.level
  const m = r.milestone
  const examShort = r.target.exam.replace('Goethe-Zertifikat ', '')
  return (
    <Card className="flex h-full flex-col justify-between gap-4 p-5">
      <div className="flex items-start justify-between gap-4">
        <div className="min-w-0">
          <p className="text-xs font-semibold text-ink-muted">Current standing</p>
          {lv.label ? (
            <p className="font-serif mt-1 text-[1.45rem] font-semibold leading-tight text-ink">
              {lv.plain ?? lv.label}
            </p>
          ) : (
            <p className="font-serif mt-1 text-[1.25rem] font-semibold leading-tight text-ink">
              Not placed yet
            </p>
          )}
        </div>
        <Link
          to="/progress"
          className="shrink-0 text-xs font-semibold text-ink-secondary underline decoration-line-strong underline-offset-4 transition-colors duration-150 hover:text-ink hover:decoration-ink"
        >
          Fortschritt →
        </Link>
      </div>

      <dl className="grid grid-cols-2 gap-4 border-t border-line pt-3.5 text-sm">
        <div>
          <dt className="text-xs text-ink-muted">Target</dt>
          <dd className="num mt-0.5 font-medium text-ink">
            {examShort}
            {r.goals.target_date ? (
              <span className="text-ink-secondary">
                {m.days_left !== null && m.days_left >= 0 ? ` · ${m.days_left}d left` : ' · past due'}
              </span>
            ) : (
              <span className="text-ink-muted"> · no date set</span>
            )}
          </dd>
        </div>
        <div>
          <dt className="text-xs text-ink-muted">Pace</dt>
          <dd className="num mt-0.5 font-medium text-ink">
            {r.pace.measured && r.pace.hours_per_week !== undefined
              ? `${r.pace.hours_per_week.toFixed(1)} h/week`
              : 'Not measured yet'}
          </dd>
        </div>
      </dl>

      {!lv.label && (
        <div className="border-t border-line pt-3 text-xs text-ink-secondary">
          <Link to="/placement" className="font-semibold text-ink underline underline-offset-4">
            Take the placement test
          </Link>{' '}
          to anchor your starting band.
        </div>
      )}
    </Card>
  )
}

const SKILLS: { to: string; title: string; skill: Skill; desc: string }[] = [
  { to: '/read', title: 'Lesen', skill: 'read', desc: 'Graded texts, word gloss, and comprehension checks.' },
  { to: '/listen', title: 'Hören', skill: 'listen', desc: 'Diktat, read-aloud audio, and commute scripts.' },
  { to: '/homework', title: 'Schreiben', skill: 'write', desc: 'Daily homework and Tagebuch with red-pen notes.' },
  { to: '/voice', title: 'Sprechen', skill: 'speak', desc: 'Unhurried roleplays, Gupshup, and Takrar.' },
]

export function Home() {
  const daily = useQuery({ queryKey: ['daily'], queryFn: () => api<Daily>('/api/daily') })
  const plan = usePlan()
  const readiness = useQuery({ queryKey: ['readiness'], queryFn: () => api<Readiness>('/api/readiness') })

  if (daily.isLoading) {
    return (
      <Page>
        <p className="text-sm text-ink-muted">Preparing today’s desk…</p>
      </Page>
    )
  }
  if (daily.error) {
    return (
      <Page>
        <p className="text-sm text-fix">Could not load today’s data: {(daily.error as Error).message}</p>
      </Page>
    )
  }

  const d = daily.data!
  const p = plan.data

  const steps: SessionStep[] = [
    {
      key: 'manzil',
      label: 'Manzil',
      sub: GLOSSARY.Manzil,
      done: d.manzil.done,
      status: d.manzil.done ? 'Done' : `${d.manzil.due} due`,
      to: '/review/manzil',
    },
    {
      key: 'sabqi',
      label: 'Sabqi',
      sub: GLOSSARY.Sabqi,
      why: p?.blocks.sabqi,
      done: d.sabqi.done,
      status: d.sabqi.done ? 'Done' : `${d.sabqi.left} left`,
      to: '/review/sabqi',
    },
    {
      key: 'sabaq',
      label: d.sabaq.unit ? `Sabaq: ${d.sabaq.unit.title}` : 'Sabaq',
      sub: GLOSSARY.Sabaq,
      why: (() => {
        const candidate = p?.blocks.sabaq ?? d.sabaq.unit?.scenario
        return candidate && candidate !== d.sabaq.unit?.title ? candidate : undefined
      })(),
      done: d.sabaq.done,
      locked: d.sabaq.locked,
      status: d.sabaq.done ? 'Done' : d.sabaq.unit ? `${d.sabaq.unit.items} items` : 'None left',
      to: '/sabaq',
    },
  ]

  if (p?.sabqi_drills && p.sabqi_drills.length > 0) {
    const drill = p.sabqi_drills[0]
    steps.push({
      key: 'sabqi-drill',
      label: `Drill: ${drill.title}`,
      sub: drill.reteach ? 're-read rule first' : 'short repair drill',
      why: drill.reason,
      done: false,
      status: `${drill.n} items`,
      to: drill.reteach ? `/grammar/${drill.pattern_code}` : `/grammar/${drill.pattern_code}/drills?limit=${drill.n}`,
    })
  } else if (p?.new_unit.pattern) {
    steps.push({
      key: 'grammar',
      label: `Grammatik: ${p.new_unit.pattern.title}`,
      sub: p.new_unit.pattern.pulled_forward ? 'pulled forward for a recent mistake' : 'next pattern',
      done: false,
      status: p.new_unit.pattern.code,
      to: `/grammar/${p.new_unit.pattern.code}`,
    })
  }

  if (p?.use_task) {
    steps.push({
      key: 'use',
      label: 'Use it today',
      sub: 'apply in writing',
      why: p.use_task.text,
      done: false,
      to: '/homework',
    })
  }

  const nextIndex = steps.findIndex((s) => !s.done && !s.locked)
  const doneCount = steps.filter((s) => s.done).length

  const todayFormatted = new Intl.DateTimeFormat('en-GB', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
  }).format(new Date())

  const metaItems = [
    todayFormatted,
    `${d.minutes} min active today`,
    d.streak.current > 0 ? `${d.streak.current} day streak` : 'No streak yet',
    `${d.streak.studied_week} of ${d.streak.days_in_week_so_far} days this week`,
  ]

  return (
    <Page>
      <PageHeader
        title={`${greeting(new Date().getHours())}, Zee.`}
        subtitle="Work through the session in order. Every exercise asks before it tells."
        meta={
          <p className="num flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-ink-muted">
            {metaItems.map((item, idx) => (
              <span key={idx} className="inline-flex items-center gap-2">
                {idx > 0 && <span aria-hidden="true">·</span>}
                <span>{item}</span>
              </span>
            ))}
          </p>
        }
      />

      <div className="flex flex-col gap-9">
        {/* Briefing + Standing Ledger */}
        <section className="grid grid-cols-[minmax(0,1.25fr)_minmax(0,1fr)] items-stretch gap-5" aria-label="Briefing and standing">
          <TutorNote label="Today’s briefing">
            <p className="text-[0.95rem] text-ink">
              {p?.why || 'Start with Manzil and Sabqi, then move into today’s Sabaq.'}
            </p>
            {d.makeup && (
              <p className="mt-2 text-sm text-warn">
                Catch-up day: clear due reviews first before starting new material.
              </p>
            )}
            {p?.focus && p.focus.length > 0 && (
              <p className="mt-2.5 text-sm text-ink-secondary">
                Main focus: <span className="font-semibold text-ink">{p.focus[0].label}</span>
                {p.focus[0].taught_pattern && (
                  <>
                    {' · '}
                    <Link
                      to={`/grammar/${p.focus[0].taught_pattern}`}
                      className="font-medium text-ink underline decoration-line-strong underline-offset-4 hover:decoration-ink"
                    >
                      Open rule
                    </Link>
                  </>
                )}
              </p>
            )}
          </TutorNote>
          {readiness.data ? (
            <StandSummary r={readiness.data} />
          ) : (
            <Card className="p-5 text-sm text-ink-muted">Loading standing…</Card>
          )}
        </section>

        {/* Ordered Daily Hifz Session */}
        <section className="flex flex-col gap-3" aria-label="Today's session">
          <SectionTitle meta={`${doneCount} of ${steps.length} done`}>Today’s session</SectionTitle>

          <ol className="divide-y divide-line overflow-hidden rounded-lg border border-line bg-surface">
            {steps.map((s, idx) => {
              const isNext = idx === nextIndex
              return (
                <li
                  key={s.key}
                  data-testid={`plan-step-${s.key}`}
                  className={`flex items-center gap-5 px-5 py-4 transition-colors duration-150 ${
                    isNext ? 'bg-accent-soft/45' : s.done ? 'bg-canvas/40' : 'bg-surface'
                  }`}
                >
                  <span
                    className={`num w-7 shrink-0 font-mono text-xs font-semibold ${
                      isNext ? 'text-accent' : s.done ? 'text-ok' : 'text-ink-muted'
                    }`}
                  >
                    {s.done ? 'OK' : String(idx + 1).padStart(2, '0')}
                  </span>

                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-baseline gap-x-2.5 gap-y-0.5">
                      <span className={`font-semibold ${s.done ? 'text-ink-muted line-through decoration-line-strong' : 'text-ink'}`}>
                        {s.label}
                      </span>
                      {s.sub && <span className="text-xs text-ink-muted">{s.sub}</span>}
                    </div>
                    {s.why && <p className="mt-0.5 text-sm text-ink-secondary">{s.why}</p>}
                    {s.locked && <p className="mt-0.5 text-xs text-ink-muted">{s.locked}</p>}
                  </div>

                  {s.status && (
                    <div className="num shrink-0 text-right text-xs text-ink-muted">
                      {s.done ? <StatusChip tone="ok">Done</StatusChip> : <span>{s.status}</span>}
                    </div>
                  )}

                  <div className="shrink-0">
                    {s.locked ? (
                      <span className="text-xs text-ink-muted">Locked</span>
                    ) : isNext ? (
                      <Link to={s.to} className={buttonClass('primary')}>
                        Start
                      </Link>
                    ) : (
                      <Link to={s.to} className={buttonClass(s.done ? 'quiet' : 'secondary')}>
                        {s.done ? 'Revisit' : 'Open'}
                      </Link>
                    )}
                  </div>
                </li>
              )
            })}
          </ol>

          {nextIndex === -1 && (
            <div className="rounded-lg border border-ok-line bg-ok-soft px-5 py-3.5 text-sm font-medium text-ok">
              Today’s core session is complete. Review your standing in{' '}
              <Link to="/progress" className="font-semibold underline underline-offset-4">
                Fortschritt
              </Link>{' '}
              or pick skill practice below.
            </div>
          )}
        </section>

        {/* Four Goethe Skills + Core Reference Tools */}
        <section className="flex flex-col gap-3" aria-label="Skill practice">
          <SectionTitle>Practice by skill</SectionTitle>
          <div className="grid grid-cols-4 gap-3.5">
            {SKILLS.map((item) => (
              <Link
                key={item.to}
                to={item.to}
                className="group flex flex-col justify-between gap-3 rounded-lg border border-line bg-surface p-4 transition-colors duration-150 hover:border-ink focus-visible:outline-2 focus-visible:outline-ink"
              >
                <div>
                  <span className="text-xs font-semibold" style={{ color: SKILL_COLOR[item.skill] }}>
                    {item.title}
                  </span>
                  <p className="mt-1.5 text-sm leading-snug text-ink-secondary">{item.desc}</p>
                </div>
                <span className="text-xs font-semibold text-ink group-hover:underline">Open →</span>
              </Link>
            ))}
          </div>

          <div className="mt-1 grid grid-cols-3 gap-3.5">
            <Link
              to="/grammar"
              className="flex items-center justify-between rounded-lg border border-line bg-surface px-4 py-3 text-sm transition-colors duration-150 hover:border-line-strong"
            >
              <div>
                <span className="font-semibold text-ink">Grammatik</span>
                <span className="ml-2 text-xs text-ink-muted">patterns and drills</span>
              </div>
              <span className="text-xs text-ink-muted">→</span>
            </Link>
            <Link
              to="/recitation"
              className="flex items-center justify-between rounded-lg border border-line bg-surface px-4 py-3 text-sm transition-colors duration-150 hover:border-line-strong"
            >
              <div>
                <span className="font-semibold text-ink">Pahara</span>
                <span className="ml-2 text-xs text-ink-muted">{GLOSSARY.Pahara}</span>
              </div>
              <span className="text-xs text-ink-muted">→</span>
            </Link>
            <Link
              to="/ghalti"
              className="flex items-center justify-between rounded-lg border border-line bg-surface px-4 py-3 text-sm transition-colors duration-150 hover:border-line-strong"
            >
              <div>
                <span className="font-semibold text-ink">Ghalti</span>
                <span className="ml-2 text-xs text-ink-muted">{GLOSSARY.Ghalti}</span>
              </div>
              <span className="text-xs text-ink-muted">→</span>
            </Link>
          </div>
        </section>
      </div>
    </Page>
  )
}
