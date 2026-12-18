import { humanTag, type WritingGrade } from '../lib/grammar'
import { marked } from './marked'
import { StatusChip, TutorNote } from './ui'

/** Red-pen manuscript view of graded German writing. Numbered spans match the ledger below. */
export function RedPen({ grade }: { grade: WritingGrade }) {
  return (
    <div className="animate-fade flex flex-col gap-4 rounded-lg border border-line bg-surface p-6">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line pb-3">
        <div className="flex items-baseline gap-3">
          <p className="text-sm font-semibold text-ink">Marked text</p>
          {grade.score_10 !== null && (
            <span className="num font-mono text-sm font-semibold text-ink">{grade.score_10}/10</span>
          )}
        </div>
        <div className="flex flex-wrap items-center gap-3 text-xs text-ink-muted">
          <span className="num">
            {grade.errors.length === 0
              ? 'No errors found'
              : `${grade.errors.length} ${grade.errors.length === 1 ? 'note' : 'notes'}`}
          </span>
          {grade.needs_review && (
            <>
              <span aria-hidden="true">·</span>
              <StatusChip tone="warn">Needs review</StatusChip>
            </>
          )}
        </div>
      </div>

      {grade.fallback_reason && (
        <p className="rounded-md border border-warn-line bg-warn-soft px-3.5 py-2 text-xs text-warn">
          {grade.fallback_reason}
        </p>
      )}

      <p
        className="font-german whitespace-pre-wrap rounded-md border border-line bg-canvas px-5 py-4 text-[1.15rem] leading-[1.75] text-ink"
        lang="de"
      >
        {marked(grade.original, grade.errors)}
      </p>

      {grade.errors.length === 0 ? (
        <p className="text-sm font-semibold text-ok">No corrections needed on this piece.</p>
      ) : (
        <ol className="flex flex-col divide-y divide-line border-t border-line">
          {grade.errors.map((e, i) => (
            <li key={i} className="flex gap-3.5 py-3.5 text-sm">
              <span className="num flex size-6 shrink-0 items-center justify-center rounded border border-fix-line bg-fix-soft font-mono text-xs font-semibold text-fix">
                {i + 1}
              </span>
              <div className="min-w-0 flex-1">
                <p className="font-german text-base">
                  <del className="text-fix decoration-2" lang="de">
                    {e.span}
                  </del>
                  <span className="mx-2 font-sans text-xs text-ink-muted" aria-hidden="true">
                    →
                  </span>
                  <ins className="font-semibold text-ok no-underline" lang="de">
                    {e.fix}
                  </ins>
                </p>
                <p className="mt-1 text-ink-secondary">{e.reason_en}</p>
                <p className="mt-1 text-xs text-ink-muted">{humanTag(e.tag)}</p>
              </div>
            </li>
          ))}
        </ol>
      )}

      {grade.corrected_text && grade.corrected_text.trim() !== grade.original.trim() && (
        <div className="border-t border-line pt-3.5">
          <p className="text-xs font-semibold text-ink-muted">Clean version</p>
          <p className="font-german mt-1.5 whitespace-pre-wrap text-[1.05rem] leading-relaxed text-ink" lang="de">
            {grade.corrected_text}
          </p>
        </div>
      )}

      {grade.teaching_points.length > 0 && (
        <TutorNote label="Notes">
          <ul className="ml-4 list-disc space-y-1 text-sm">
            {grade.teaching_points.map((pt, i) => (
              <li key={i}>{pt}</li>
            ))}
          </ul>
        </TutorNote>
      )}

      {grade.review_notes.length > 0 && (
        <div className="rounded-md border border-warn-line bg-warn-soft px-4 py-3 text-xs text-warn">
          <p className="font-semibold">LanguageTool notes</p>
          <ul className="mt-1 ml-4 list-disc space-y-0.5">
            {grade.review_notes.map((n, i) => (
              <li key={i}>{n.message}</li>
            ))}
          </ul>
        </div>
      )}
    </div>
  )
}
