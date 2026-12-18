import { useQuery } from '@tanstack/react-query'
import { ListRow, Page, PageHeader } from '../../components/ui'
import { api } from '../../lib/api'
import type { DiktatToday } from '../../lib/reading'
import { GLOSSARY } from '../../lib/ui'

export function ListenHome() {
  const d = useQuery({ queryKey: ['dictation'], queryFn: () => api<DiktatToday>('/api/dictation/today') })
  const diktat = d.data ? `${d.data.done} of ${d.data.total} today` : '…'
  return (
    <Page>
      <PageHeader
        title="Hören"
        subtitle="Train your ear through dictation, read-aloud texts, and daily commute review."
      />
      <p className="mb-5 text-sm text-ink-secondary">Read first if you want, then listen, then answer.</p>
      <div className="flex flex-col gap-2.5">
        <ListRow skill="listen" title="Diktat" sub={GLOSSARY.Diktat} status={diktat} to="/listen/diktat" />
        <ListRow skill="listen" title="Lesen with audio" sub="read and listen" status="Every text can be read aloud" to="/read" />
        <ListRow skill="listen" title="Commute Podcast" status="Today’s sentences and yesterday’s mistakes" to="/listen/podcast" />
        <ListRow skill="listen" title="Sources" status="News, podcasts, and videos for personal listening" to="/listen/sources" />
      </div>
    </Page>
  )
}
