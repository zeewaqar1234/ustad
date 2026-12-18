const KEYS = ['ä', 'ö', 'ü', 'ß', 'Ä', 'Ö', 'Ü'] as const

/** Inserts a German special character without stealing focus from the active input. */
export function UmlautKeys({ onKey, disabled }: { onKey: (ch: string) => void; disabled?: boolean }) {
  return (
    <div className="flex flex-wrap gap-1.5" role="group" aria-label="German letters">
      {KEYS.map((ch) => (
        <button
          key={ch}
          type="button"
          disabled={disabled}
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => onKey(ch)}
          className="h-8 min-w-8 rounded-md border border-line-strong bg-surface px-2 font-german text-base font-medium text-ink shadow-[0_1px_0_var(--color-line-strong)] transition-colors duration-100 hover:border-ink hover:bg-canvas active:translate-y-px disabled:opacity-40"
        >
          {ch}
        </button>
      ))}
    </div>
  )
}
