import type { DiffPart } from '../lib/api'

/** Your answer vs the expected one. Struck through = remove, bold underlined = add. Print-safe. */
export function Diff({ parts }: { parts: DiffPart[] }) {
  return (
    <p className="font-mono text-[0.95rem] leading-relaxed break-words text-ink" aria-label="Difference to the correct answer">
      {parts.map(([op, text], i) =>
        op === 'equal' ? (
          <span key={i}>{text}</span>
        ) : op === 'delete' ? (
          <del key={i} className="rounded-sm bg-fix-soft px-0.5 text-fix decoration-2" title="remove">
            {text}
          </del>
        ) : (
          <ins key={i} className="rounded-sm bg-ok-soft px-0.5 font-semibold text-ok underline decoration-2 underline-offset-2" title="add">
            {text}
          </ins>
        ),
      )}
    </p>
  )
}
