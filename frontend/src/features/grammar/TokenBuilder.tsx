/** Sentence surgery: click word tiles to assemble the German sentence; click a placed tile to return it. */
export function TokenBuilder(props: {
  tokens: string[]
  placed: number[]
  onChange: (placed: number[]) => void
  disabled?: boolean
}) {
  const { tokens, placed, onChange, disabled } = props
  return (
    <div className="flex flex-col gap-3.5">
      <div
        className="flex min-h-[72px] flex-wrap content-start gap-2 rounded-lg border border-line-strong bg-surface p-3"
        aria-label="Your sentence"
        lang="de"
      >
        {placed.length === 0 && <span className="p-1.5 text-sm text-ink-muted">Click the words below in order.</span>}
        {placed.map((ti, pi) => (
          <button
            key={`${ti}-${pi}`}
            type="button"
            disabled={disabled}
            onClick={() => onChange(placed.filter((_, j) => j !== pi))}
            className="font-german min-h-10 rounded-md border border-ink bg-ink px-3.5 text-[1.1rem] text-white transition-colors duration-100 hover:bg-ink-secondary disabled:opacity-50"
            aria-label={`Remove ${tokens[ti]}`}
          >
            {tokens[ti]}
          </button>
        ))}
      </div>
      <div className="flex flex-wrap gap-2" lang="de">
        {tokens.map((t, ti) =>
          placed.includes(ti) ? (
            <span
              key={ti}
              className="font-german min-h-10 rounded-md border border-dashed border-line-strong px-3.5 text-[1.1rem] leading-9 text-transparent select-none"
              aria-hidden="true"
            >
              {t}
            </span>
          ) : (
            <button
              key={ti}
              type="button"
              disabled={disabled}
              data-token
              onClick={() => onChange([...placed, ti])}
              className="font-german min-h-10 rounded-md border border-line-strong bg-surface px-3.5 text-[1.1rem] text-ink shadow-[0_1px_0_var(--color-line-strong)] transition-colors duration-100 hover:border-ink hover:bg-canvas active:translate-y-px disabled:opacity-50"
            >
              {t}
            </button>
          ),
        )}
      </div>
    </div>
  )
}
