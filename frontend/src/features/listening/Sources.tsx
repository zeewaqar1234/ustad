import { useState } from 'react'
import { Button, Card, Page, PageHeader, SectionTitle } from '../../components/ui'
import { INPUT_CLASS } from '../../lib/ui'
import { embedUrl, youtubeId } from './youtube'

interface Source {
  name: string
  url: string
  use: string
  licence: string
}

const GROUPS: { title: string; note: string; items: Source[] }[] = [
  {
    title: 'Free to store with credit',
    note: 'Storing allowed with credit. Do not change the text.',
    items: [
      {
        name: 'Deutsche Bundesbank',
        url: 'https://www.bundesbank.de/de',
        use: 'Press releases and speeches: finance reading',
        licence: 'Copy allowed with "Quelle: Deutsche Bundesbank", text unchanged',
      },
      {
        name: 'BaFin',
        url: 'https://www.bafin.de',
        use: 'Press and regulation news',
        licence: 'Copy allowed with source credit',
      },
      {
        name: 'tagesschau CC videos',
        url: 'https://www.tagesschau.de',
        use: 'Short news videos for listening',
        licence: 'CC BY-SA 4.0 videos only, credit "tagesschau"',
      },
    ],
  },
  {
    title: 'Personal use, links only',
    note: 'Fine for you to read and hear. Never republish.',
    items: [
      {
        name: 'tagesschau',
        url: 'https://www.tagesschau.de',
        use: 'Daily news, Wirtschaft, "100 Sekunden" podcast',
        licence: 'Private non-commercial use; no publication',
      },
      {
        name: 'tagesschau Wirtschaft',
        url: 'https://www.tagesschau.de/wirtschaft',
        use: 'Economy and markets news',
        licence: 'Private non-commercial use; no publication',
      },
      {
        name: 'nachrichtenleicht',
        url: 'https://www.nachrichtenleicht.de',
        use: 'News in easy German, weekly podcast',
        licence: 'No text licence found; personal reading only',
      },
      {
        name: 'DW Top-Thema mit Vokabeln (B1)',
        url: 'https://learngerman.dw.com',
        use: 'Audio here; transcript on DW in the "Manuskript" tab',
        licence: 'No reuse licence found; read the transcript on dw.com',
      },
      {
        name: 'DW Langsam gesprochene Nachrichten (B2)',
        url: 'https://learngerman.dw.com',
        use: 'Slow news audio',
        licence: 'No reuse licence found; listen on dw.com',
      },
    ],
  },
  {
    title: 'Link or embed only',
    note: 'Official player or link. No transcript copying.',
    items: [
      {
        name: 'Easy German (YouTube)',
        url: 'https://www.youtube.com/@EasyGerman',
        use: 'Street interviews with German subtitles',
        licence: 'Embed with the official player only',
      },
      {
        name: 'Deutsch für Euch (YouTube)',
        url: 'https://www.youtube.com/results?search_query=Deutsch+f%C3%BCr+Euch',
        use: 'Grammar explained in German',
        licence: 'Embed with the official player only',
      },
      {
        name: 'DW Learn German (YouTube)',
        url: 'https://www.youtube.com/results?search_query=DW+Learn+German',
        use: 'Courses and short videos',
        licence: 'Embed with the official player only',
      },
      {
        name: 'DW Nicos Weg',
        url: 'https://learngerman.dw.com',
        use: 'Video course A1 to B1',
        licence: 'Link to the course pages only',
      },
    ],
  },
]

function YouTubeBox() {
  const [url, setUrl] = useState('')
  const [id, setId] = useState<string | null>(null)
  const [bad, setBad] = useState(false)
  return (
    <Card className="flex flex-col gap-3">
      <div>
        <h2 className="text-sm font-semibold text-ink">Watch a YouTube video here</h2>
        <p className="mt-0.5 text-xs text-ink-secondary">Paste a link. German captions are enabled in the embedded player.</p>
      </div>
      <div className="flex gap-2.5">
        <input
          value={url}
          onChange={(e) => setUrl(e.target.value)}
          aria-label="YouTube link"
          placeholder="https://www.youtube.com/watch?v=…"
          className={INPUT_CLASS}
        />
        <Button
          onClick={() => {
            const v = youtubeId(url)
            setId(v)
            setBad(!v)
          }}
        >
          Open
        </Button>
      </div>
      {bad && <p className="text-xs font-medium text-fix">That is not a valid YouTube video link.</p>}
      {id && (
        <div className="aspect-video w-full overflow-hidden rounded-md border border-line">
          <iframe
            title="YouTube video"
            src={embedUrl(id)}
            className="h-full w-full"
            allow="encrypted-media; picture-in-picture"
            allowFullScreen
            referrerPolicy="strict-origin-when-cross-origin"
          />
        </div>
      )}
    </Card>
  )
}

export function Sources() {
  return (
    <Page>
      <PageHeader
        backTo="/listen"
        backLabel="Hören"
        title="Sources"
        subtitle="Trusted German reading, audio, and video sources for private study."
      />
      <div className="flex flex-col gap-7">
        {GROUPS.map((g) => (
          <section key={g.title} className="flex flex-col gap-2.5">
            <SectionTitle hint={g.note}>{g.title}</SectionTitle>
            <div className="divide-y divide-line overflow-hidden rounded-lg border border-line bg-surface">
              {g.items.map((s) => (
                <a
                  key={s.name}
                  href={s.url}
                  target="_blank"
                  rel="noreferrer"
                  className="flex flex-col gap-0.5 px-5 py-3.5 transition-colors duration-150 hover:bg-canvas/60 focus-visible:outline-2 focus-visible:outline-ink"
                >
                  <span className="font-semibold text-ink">
                    {s.name} <span className="font-normal text-ink-muted">↗</span>
                  </span>
                  <span className="text-sm text-ink-secondary">{s.use}</span>
                  <span className="text-xs text-ink-muted">{s.licence}</span>
                </a>
              ))}
            </div>
          </section>
        ))}
        <YouTubeBox />
      </div>
    </Page>
  )
}
