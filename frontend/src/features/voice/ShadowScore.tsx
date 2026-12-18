import { shadowLine } from '../../lib/shadow'
import type { ShadowResult } from '../../lib/voice'

// Word-match result. Checked = heard; struck-through = not heard.
// No time, pace or fluency shown unless Zee turned fluency on and an engine provides it.
export function ShadowScore({ r, showFluency }: { r: ShadowResult; showFluency: boolean }) {
  return (
    <div className="animate-fade flex flex-col gap-3 rounded-lg border border-line bg-surface p-5" role="status">
      <p className="text-sm font-semibold text-ink">{shadowLine(r.matched, r.total)}</p>
      <p className="flex flex-wrap gap-2" lang="de">
        {r.words.map((w, i) => (
          <span
            key={i}
            className={`font-german inline-flex items-center gap-1 rounded-md border px-2.5 py-0.5 text-base ${
              w.ok
                ? 'border-ok-line bg-ok-soft font-semibold text-ok'
                : 'border-line-strong bg-canvas text-ink-muted line-through decoration-2'
            }`}
            aria-label={w.ok ? `${w.word} (heard)` : `${w.word} (not heard)`}
          >
            {w.ok && <span aria-hidden="true">✓</span>}
            {w.word}
          </span>
        ))}
      </p>
      <p className="text-xs text-ink-muted" lang="de">
        Heard: <span className="font-german text-sm text-ink-secondary">{r.heard || '(nothing)'}</span>
      </p>
      {showFluency && typeof r.fluency === 'number' && <p className="num text-xs text-ink-secondary">Fluency: {r.fluency}</p>}
    </div>
  )
}
