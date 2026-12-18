import type { ItemReveal } from '../lib/api'
import { StatusChip } from './ui'

/** Shown only after Zee has attempted the prompt, never before. */
export function ItemCard({ item }: { item: ItemReveal }) {
  return (
    <div className="animate-fade flex flex-col gap-3 rounded-lg border border-line bg-note/70 p-5">
      <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-line pb-2.5">
        <p className="font-german text-[1.35rem] font-semibold text-ink" lang="de">
          {item.symbol && <span className="mr-1.5 font-sans text-sm text-ink-muted">{item.symbol}</span>}
          {item.de}
          {item.plural && <span className="ml-2 font-sans text-sm font-normal text-ink-secondary">pl. {item.plural}</span>}
        </p>
        <div className="flex items-center gap-2.5">
          <span className="text-sm text-ink-secondary">{item.en}</span>
          {item.status === 'needs_review' && <StatusChip tone="warn">Unchecked</StatusChip>}
        </div>
      </div>
      {item.example_de && (
        <div className="flex flex-col gap-0.5">
          <p className="font-german text-[1.05rem] leading-relaxed text-ink" lang="de">
            {item.example_de}
          </p>
          {item.example_en && <p className="text-sm text-ink-muted">{item.example_en}</p>}
        </div>
      )}
    </div>
  )
}
