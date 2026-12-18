import type { ButtonHTMLAttributes, ReactNode } from 'react'
import { Link } from 'react-router'
import { buttonClass, SKILL_COLOR, SKILL_LABEL, TONE_SURFACE, TONE_TEXT, type ButtonKind, type Skill, type Tone } from '../lib/ui'

/** Standard desktop page container: editorial breathing room inside the study rail. */
export function Page({ children, wide = false }: { children: ReactNode; wide?: boolean }) {
  return <div className={`mx-auto w-full px-10 py-9 ${wide ? 'max-w-[1120px]' : 'max-w-[960px]'}`}>{children}</div>
}

/** Focused single-column workspace for drills, cards, recitation, and dictation. */
export function Column({ children }: { children: ReactNode }) {
  return <div className="mx-auto w-full max-w-[700px] px-8 py-9">{children}</div>
}

export function PageHeader({
  title,
  subtitle,
  backTo,
  backLabel = 'Back',
  meta,
  right,
}: {
  title: string
  subtitle?: string
  backTo?: string
  backLabel?: string
  meta?: ReactNode
  right?: ReactNode
}) {
  return (
    <header className="mb-7 border-b border-line pb-5">
      {backTo && (
        <div className="mb-2.5">
          <Link
            to={backTo}
            className="inline-flex items-center gap-1.5 text-sm text-ink-muted transition-colors duration-150 hover:text-ink"
          >
            <span aria-hidden="true">←</span>
            <span>{backLabel}</span>
          </Link>
        </div>
      )}
      <div className="flex items-end justify-between gap-6">
        <div className="min-w-0">
          <h1 className="font-serif text-[1.95rem] font-semibold leading-tight tracking-[-0.015em] text-ink">
            {title}
          </h1>
          {subtitle && <p className="mt-1.5 max-w-[66ch] text-[0.95rem] text-ink-secondary">{subtitle}</p>}
          {meta && <div className="mt-2 text-xs text-ink-muted">{meta}</div>}
        </div>
        {right && <div className="shrink-0">{right}</div>}
      </div>
    </header>
  )
}

export function SectionTitle({
  children,
  meta,
  hint,
  action,
  className = '',
}: {
  children: ReactNode
  meta?: ReactNode
  hint?: ReactNode
  action?: ReactNode
  className?: string
}) {
  return (
    <div className={`flex flex-col gap-1 ${className}`}>
      <div className="flex items-baseline justify-between gap-4">
        <div className="flex items-baseline gap-2.5">
          <h2 className="text-sm font-semibold text-ink">{children}</h2>
          {meta && <span className="num text-xs text-ink-muted">{meta}</span>}
        </div>
        {action && <div className="shrink-0">{action}</div>}
      </div>
      {hint && <p className="text-sm text-ink-secondary">{hint}</p>}
    </div>
  )
}

export function Card({
  children,
  className = '',
  skill,
  tone,
}: {
  children: ReactNode
  className?: string
  skill?: Skill
  tone?: Tone
}) {
  const border = tone ? TONE_SURFACE[tone].split(' ').find((c) => c.startsWith('border-')) ?? 'border-line' : 'border-line'
  return (
    <div className={`rounded-lg border ${border} bg-surface p-6 ${className}`}>
      {skill && (
        <p className="mb-2.5 text-xs font-semibold" style={{ color: SKILL_COLOR[skill] }}>
          {SKILL_LABEL[skill]}
        </p>
      )}
      {children}
    </div>
  )
}

export function Button({
  kind = 'secondary',
  className = '',
  type = 'button',
  to,
  children,
  ...rest
}: ButtonHTMLAttributes<HTMLButtonElement> & { kind?: ButtonKind; to?: string }) {
  if (to) {
    return (
      <Link to={to} title={rest.title} className={`${buttonClass(kind)} ${className}`}>
        {children}
      </Link>
    )
  }
  return (
    <button type={type} className={`${buttonClass(kind)} ${className}`} {...rest}>
      {children}
    </button>
  )
}

/** Short tutor briefing on warm archival paper. No thick stripes, no uppercase micro-labels. */
export function TutorNote({ children, label = 'Ustad' }: { children: ReactNode; label?: string }) {
  return (
    <div className="rounded-lg border border-line bg-note px-5 py-4 text-[0.95rem] leading-relaxed text-ink">
      <p className="mb-1 font-serif text-xs font-semibold text-ink-secondary">{label}</p>
      <div>{children}</div>
    </div>
  )
}

export function NextStep({
  message,
  primaryTo = '/',
  primaryLabel = 'Back to today',
  secondary,
}: {
  message?: ReactNode
  primaryTo?: string
  primaryLabel?: string
  secondary?: ReactNode
}) {
  return (
    <div className="animate-fade flex flex-col gap-4 rounded-lg border border-line bg-surface p-6">
      {message && <div className="text-base text-ink">{message}</div>}
      <div className="flex flex-wrap items-center gap-3">
        <Link to={primaryTo} className={buttonClass('primary')}>
          {primaryLabel}
        </Link>
        {secondary}
      </div>
    </div>
  )
}

/** Unboxed typographic status text. Always conveys state via words, weight, and underline so it stays readable in B/W. */
export function StatusChip({ tone = 'neutral', children }: { tone?: Tone | 'accent'; children: ReactNode }) {
  const color = tone === 'accent' ? 'text-accent' : TONE_TEXT[tone]
  const emphasis =
    tone === 'neutral'
      ? 'font-medium'
      : 'font-semibold underline decoration-1 underline-offset-4'
  return <span className={`inline-block whitespace-nowrap text-xs ${color} ${emphasis}`}>{children}</span>
}

export { StatusChip as StatusPill }

/** One-line outcome banner after grading an answer. */
export function Verdict({ tone, children }: { tone: Tone; children: ReactNode }) {
  return (
    <div role="status" className={`rounded-md border px-4 py-2.5 text-sm font-semibold ${TONE_SURFACE[tone]}`}>
      {children}
    </div>
  )
}

/** Tactile monospace keycap for keyboard shortcuts. */
export function Kbd({ children }: { children: ReactNode }) {
  return (
    <kbd className="inline-flex items-center rounded border border-line-strong bg-canvas px-1.5 py-0.5 font-mono text-[11px] font-medium leading-none text-ink-secondary">
      {children}
    </kbd>
  )
}

/** Thin linear progress bar for focused study sessions. */
export function SessionProgress({ done, total, label }: { done: number; total: number; label?: string }) {
  const pct = total > 0 ? Math.min(100, Math.round((done / total) * 100)) : 0
  return (
    <div className="flex flex-col gap-1.5">
      <div className="flex items-center justify-between text-xs text-ink-muted">
        <span>{label ?? 'Session'}</span>
        <span className="num font-mono">
          {done} / {total}
        </span>
      </div>
      <div className="h-1 w-full overflow-hidden rounded-full bg-subtle" role="progressbar" aria-valuenow={done} aria-valuemin={0} aria-valuemax={total}>
        <div className="h-full bg-ink transition-[width] duration-200" style={{ width: `${pct}%` }} />
      </div>
    </div>
  )
}

/** Structured study ledger row used on Today, Grammatik, Lesen, Hören, Sprechen, and Ghalti. */
export function ListRow({
  title,
  sub,
  status,
  to,
  onClick,
  right,
  skill,
  active,
}: {
  title: ReactNode
  sub?: ReactNode
  status?: ReactNode
  to?: string
  onClick?: () => void
  right?: ReactNode
  skill?: Skill
  active?: boolean
}) {
  const body = (
    <>
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
          <span className="font-semibold text-ink">{title}</span>
          {sub && <span className="text-sm text-ink-muted">{sub}</span>}
        </div>
      </div>
      {status && (
        <div className="num shrink-0 text-right text-sm text-ink-secondary">
          {status}
        </div>
      )}
      {skill && !right && (
        <span className="shrink-0 text-xs font-medium" style={{ color: SKILL_COLOR[skill] }}>
          {SKILL_LABEL[skill]}
        </span>
      )}
      {right && <div className="shrink-0">{right}</div>}
    </>
  )

  const cls = `flex w-full items-center gap-4 rounded-lg border px-4 py-3.5 text-left transition-colors duration-150 ${
    active
      ? 'border-ink bg-surface'
      : 'border-line bg-surface hover:border-line-strong hover:bg-canvas/40'
  }`

  if (to) {
    return (
      <Link to={to} className={`${cls} focus-visible:outline-2 focus-visible:outline-ink`}>
        {body}
      </Link>
    )
  }
  if (onClick) {
    return (
      <button type="button" onClick={onClick} className={`${cls} focus-visible:outline-2 focus-visible:outline-ink`}>
        {body}
      </button>
    )
  }
  return <div className={cls}>{body}</div>
}
