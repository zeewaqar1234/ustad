import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useEffect, useState } from 'react'
import { Link } from 'react-router'
import { Button, Card, Page, PageHeader, SectionTitle, StatusChip } from '../components/ui'
import { api } from '../lib/api'
import { INPUT_CLASS } from '../lib/ui'
import type { VoiceSettings } from '../lib/voice'

interface Goals {
  target_exam: 'B1' | 'B2'
  target_date: string | null
  weekly_hours: number | null
}

export function Settings() {
  const qc = useQueryClient()
  const goals = useQuery({ queryKey: ['goals'], queryFn: () => api<Goals>('/api/goals') })
  const voice = useQuery({ queryKey: ['voice', 'settings'], queryFn: () => api<VoiceSettings>('/api/voice/settings') })

  const [exam, setExam] = useState<'B1' | 'B2'>('B1')
  const [date, setDate] = useState('')
  const [weeklyHours, setWeeklyHours] = useState('')
  const [saved, setSaved] = useState(false)

  useEffect(() => {
    if (!goals.data) return
    setExam(goals.data.target_exam)
    setDate(goals.data.target_date ?? '')
    setWeeklyHours(goals.data.weekly_hours != null ? String(goals.data.weekly_hours) : '')
  }, [goals.data])

  const saveGoals = useMutation({
    mutationFn: () =>
      api<Goals>('/api/goals', {
        target_exam: exam,
        target_date: date || null,
        weekly_hours: weeklyHours.trim() ? Number(weeklyHours) : null,
      }),
    onSuccess: () => {
      setSaved(true)
      qc.invalidateQueries({ queryKey: ['goals'] })
      qc.invalidateQueries({ queryKey: ['readiness'] })
      qc.invalidateQueries({ queryKey: ['progress'] })
    },
  })

  const saveVoice = useMutation({
    mutationFn: (show_fluency: boolean) => api('/api/voice/settings', { show_fluency }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['voice', 'settings'] }),
  })

  return (
    <Page>
      <PageHeader title="Settings" subtitle="Exam target, weekly study goal, and speaking preferences." />

      <div className="flex max-w-[680px] flex-col gap-6">
        <Card className="flex flex-col gap-5">
          <div id="goal">
            <SectionTitle>Exam goal</SectionTitle>
            <p className="mt-1 text-sm text-ink-secondary">
              Used by the planner and the Time to goal ledger. Changing this never deletes practice history.
            </p>
          </div>

          <form
            className="flex flex-col gap-4"
            onSubmit={(e) => {
              e.preventDefault()
              setSaved(false)
              saveGoals.mutate()
            }}
          >
            <div className="grid grid-cols-2 gap-4">
              <label className="flex flex-col gap-1.5 text-xs font-semibold text-ink-secondary">
                Target exam
                <select
                  value={exam}
                  onChange={(e) => {
                    setExam(e.target.value as 'B1' | 'B2')
                    setSaved(false)
                  }}
                  className={INPUT_CLASS}
                >
                  <option value="B1">Goethe-Zertifikat B1</option>
                  <option value="B2">Goethe-Zertifikat B2</option>
                </select>
              </label>

              <label className="flex flex-col gap-1.5 text-xs font-semibold text-ink-secondary">
                Target date
                <input
                  type="date"
                  value={date}
                  onChange={(e) => {
                    setDate(e.target.value)
                    setSaved(false)
                  }}
                  className={INPUT_CLASS}
                />
              </label>
            </div>

            <label className="flex max-w-[240px] flex-col gap-1.5 text-xs font-semibold text-ink-secondary">
              Weekly target (hours)
              <input
                type="number"
                min={1}
                max={40}
                step={0.5}
                value={weeklyHours}
                onChange={(e) => {
                  setWeeklyHours(e.target.value)
                  setSaved(false)
                }}
                placeholder="Optional, e.g. 6"
                className={`${INPUT_CLASS} num`}
              />
            </label>

            <div className="flex items-center gap-3 pt-1">
              <Button type="submit" kind="primary" disabled={saveGoals.isPending}>
                {saveGoals.isPending ? 'Saving…' : 'Save goal'}
              </Button>
              {saved && <StatusChip tone="ok">Saved</StatusChip>}
              {saveGoals.isError && <span className="text-xs font-medium text-fix">{(saveGoals.error as Error).message}</span>}
            </div>
          </form>
        </Card>

        <Card className="flex flex-col gap-3">
          <SectionTitle>Speaking</SectionTitle>
          <label className="flex items-start gap-3">
            <input
              type="checkbox"
              checked={voice.data?.show_fluency ?? false}
              onChange={(e) => saveVoice.mutate(e.target.checked)}
              className="mt-1 size-4 accent-ink"
            />
            <span className="text-sm text-ink">
              <span className="block font-medium">Show fluency score</span>
              <span className="block text-xs text-ink-muted">
                Off by default. Speaking sessions never run a clock, never auto-end your turn, and strip disfluencies before grading.
              </span>
            </span>
          </label>
        </Card>

        <Card className="flex flex-col gap-3">
          <SectionTitle>Placement & check queue</SectionTitle>
          <p className="text-sm text-ink-secondary">
            Only a placement test sets or updates your band on the level ladder.
          </p>
          <div className="flex flex-wrap gap-5">
            <Link to="/placement" className="text-sm font-semibold text-ink underline decoration-line-strong underline-offset-4 hover:decoration-ink">
              Open placement test →
            </Link>
            <Link to="/check" className="text-sm font-semibold text-ink underline decoration-line-strong underline-offset-4 hover:decoration-ink">
              Generated item check queue →
            </Link>
          </div>
        </Card>
      </div>
    </Page>
  )
}
