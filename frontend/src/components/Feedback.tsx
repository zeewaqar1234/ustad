import type { Grade } from '../lib/api'
import { Diff } from './Diff'
import { Verdict } from './ui'

const HEADING: Record<Grade['verdict'], { tone: 'ok' | 'warn' | 'fix'; text: string }> = {
  exact: { tone: 'ok', text: 'Right.' },
  close: { tone: 'warn', text: 'Almost right. Check the detail below.' },
  wrong: { tone: 'fix', text: 'Not right. Compare with the expected form.' },
}

export function Feedback({ grade, given }: { grade: Grade; given: string }) {
  const h = HEADING[grade.verdict]
  return (
    <div className="animate-fade flex flex-col gap-3 rounded-lg border border-line bg-surface p-5">
      <Verdict tone={h.tone}>{h.text}</Verdict>
      {grade.verdict !== 'exact' && (
        <div className="flex flex-col gap-2 rounded-md border border-line bg-canvas px-4 py-3">
          {!given.trim() ? (
            <p className="text-sm text-ink-muted">No answer typed.</p>
          ) : (
            <Diff parts={grade.diff} />
          )}
        </div>
      )}
      {grade.notes.length > 0 && (
        <ul className="list-disc pl-5 text-sm leading-relaxed text-ink-secondary">
          {grade.notes.map((n, i) => (
            <li key={i}>{n}</li>
          ))}
        </ul>
      )}
      <div className="border-t border-line pt-3">
        <p className="text-xs font-medium text-ink-muted">Expected</p>
        <p className="font-german mt-1 text-lg font-medium text-ink" lang="de">
          {grade.expected}
        </p>
      </div>
    </div>
  )
}
