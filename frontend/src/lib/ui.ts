export type Skill = 'read' | 'listen' | 'write' | 'speak' | 'grammar' | 'vocab'

export const SKILL_COLOR: Record<Skill, string> = {
  read: 'var(--color-skill-read)',
  listen: 'var(--color-skill-listen)',
  write: 'var(--color-skill-write)',
  speak: 'var(--color-skill-speak)',
  grammar: 'var(--color-skill-grammar)',
  vocab: 'var(--color-skill-vocab)',
}

export const SKILL_LABEL: Record<Skill, string> = {
  read: 'Lesen',
  listen: 'Hören',
  write: 'Schreiben',
  speak: 'Sprechen',
  grammar: 'Grammatik',
  vocab: 'Wortschatz',
}

/** One-line plain English for every Urdu/Arabic study name in the app. */
export const GLOSSARY = {
  Manzil: 'older cards due today',
  Sabqi: 'yesterday’s cards and mistakes',
  Sabaq: 'today’s new cards',
  Pahara: 'forms by heart (cases, endings)',
  Ghalti: 'things you got wrong before',
  Diktat: 'listen and write what you hear',
  Takrar: 'hear a sentence, repeat it',
  Gupshup: 'free German chat',
  Tagebuch: 'short daily diary entry',
} as const

export const TONE_BORDER = {
  ok: 'border-ok-line',
  fix: 'border-fix-line',
  warn: 'border-warn-line',
  neutral: 'border-line',
} as const

export type Tone = keyof typeof TONE_BORDER

export const TONE_TEXT: Record<Tone, string> = {
  ok: 'text-ok',
  fix: 'text-fix',
  warn: 'text-warn',
  neutral: 'text-ink-muted',
}

export const TONE_SURFACE: Record<Tone, string> = {
  ok: 'bg-ok-soft border-ok-line text-ok',
  fix: 'bg-fix-soft border-fix-line text-fix',
  warn: 'bg-warn-soft border-warn-line text-warn',
  neutral: 'bg-surface border-line text-ink',
}

export type ButtonKind = 'primary' | 'secondary' | 'quiet'

export function buttonClass(kind: ButtonKind = 'secondary'): string {
  const base =
    'inline-flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0 rounded-md font-medium transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink disabled:cursor-not-allowed disabled:opacity-40'
  if (kind === 'primary') {
    return `${base} bg-accent px-5 py-2.5 text-sm font-semibold text-white hover:bg-accent-hover`
  }
  if (kind === 'quiet') {
    return `${base} px-2.5 py-1.5 text-sm text-ink-secondary hover:bg-subtle hover:text-ink`
  }
  return `${base} border border-line-strong bg-surface px-4 py-2 text-sm text-ink hover:border-ink hover:bg-canvas`
}

export const INPUT_CLASS =
  'w-full rounded-md border border-line-strong bg-surface px-3.5 py-2.5 text-base text-ink placeholder:text-ink-muted transition-colors duration-150 focus:border-ink focus:outline-none focus:ring-2 focus:ring-ink/10 disabled:bg-canvas disabled:opacity-60'
