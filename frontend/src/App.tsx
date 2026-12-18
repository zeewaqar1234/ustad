import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useEffect, type ReactNode } from 'react'
import { Link, Navigate, NavLink, Route, Routes, useNavigate } from 'react-router'
import { Home } from './features/daily/Home'
import { Ghalti } from './features/ghalti/Ghalti'
import { Drills } from './features/grammar/Drills'
import { PatternCard } from './features/grammar/PatternCard'
import { PatternList } from './features/grammar/PatternList'
import { Diktat } from './features/listening/Diktat'
import { ListenHome } from './features/listening/ListenHome'
import { Podcast } from './features/listening/Podcast'
import { Sources } from './features/listening/Sources'
import { Placement } from './features/placement/Placement'
import { Reader } from './features/reader/Reader'
import { ReaderList } from './features/reader/ReaderList'
import { Recitation } from './features/recitation/Recitation'
import { RecitationList } from './features/recitation/RecitationList'
import { ReviewSession } from './features/review/ReviewSession'
import { Sabaq } from './features/sabaq/Sabaq'
import { Session } from './features/voice/Session'
import { Shadowing } from './features/voice/Shadowing'
import { VoiceHome } from './features/voice/VoiceHome'
import { Homework } from './features/writing/Homework'
import { api, AuthError } from './lib/api'
import { SKILL_COLOR, type Skill } from './lib/ui'
import { CheckQueue } from './pages/CheckQueue'
import { Login } from './pages/Login'
import { Progress } from './pages/Progress'
import { Settings } from './pages/Settings'

const STUDY_NAV: { to: string; label: string; hint?: string; skill?: Skill; end?: boolean }[] = [
  { to: '/', label: 'Today', end: true },
  { to: '/grammar', label: 'Grammatik', hint: 'Rules', skill: 'grammar' },
  { to: '/read', label: 'Lesen', hint: 'Read', skill: 'read' },
  { to: '/listen', label: 'Hören', hint: 'Listen', skill: 'listen' },
  { to: '/homework', label: 'Schreiben', hint: 'Write', skill: 'write' },
  { to: '/voice', label: 'Sprechen', hint: 'Speak', skill: 'speak' },
  { to: '/ghalti', label: 'Ghalti', hint: 'Mistakes' },
]

const LEDGER_NAV: { to: string; label: string; hint?: string }[] = [
  { to: '/progress', label: 'Fortschritt', hint: 'Level' },
  { to: '/settings', label: 'Settings' },
]

function Shell({ children, onLogout }: { children: ReactNode; onLogout: () => void }) {
  return (
    <div className="flex min-h-screen bg-canvas text-ink">
      <aside className="sticky top-0 flex h-screen w-[232px] shrink-0 flex-col border-r border-line bg-rail px-4 py-7">
        <div className="mb-7 px-2.5">
          <Link to="/" className="block focus-visible:outline-2 focus-visible:outline-ink">
            <span className="block font-serif text-[1.45rem] font-semibold leading-none tracking-[-0.02em] text-ink">
              Ustad
            </span>
            <span className="mt-1.5 block text-xs text-ink-muted">Deutsch · Goethe B1/B2</span>
          </Link>
        </div>

        <nav className="flex flex-1 flex-col gap-6" aria-label="Main">
          <div className="flex flex-col gap-0.5">
            {STUDY_NAV.map((item) => (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.end}
                className={({ isActive }) =>
                  `group flex items-center justify-between rounded-md px-2.5 py-2 text-sm transition-colors duration-150 ${
                    isActive
                      ? 'border border-line bg-surface font-semibold text-ink shadow-[0_1px_2px_rgba(26,25,23,0.04)]'
                      : 'border border-transparent text-ink-secondary hover:bg-subtle/70 hover:text-ink'
                  }`
                }
              >
                {({ isActive }) => (
                  <>
                    <span className="truncate">{item.label}</span>
                    {item.hint && (
                      <span
                        className={`text-xs ${isActive && item.skill ? 'font-medium' : 'font-normal text-ink-muted'}`}
                        style={isActive && item.skill ? { color: SKILL_COLOR[item.skill] } : undefined}
                      >
                        {item.hint}
                      </span>
                    )}
                  </>
                )}
              </NavLink>
            ))}
          </div>

          <div className="border-t border-line pt-4">
            <div className="flex flex-col gap-0.5">
              {LEDGER_NAV.map((item) => (
                <NavLink
                  key={item.to}
                  to={item.to}
                  className={({ isActive }) =>
                    `flex items-center justify-between rounded-md px-2.5 py-2 text-sm transition-colors duration-150 ${
                      isActive
                        ? 'border border-line bg-surface font-semibold text-ink shadow-[0_1px_2px_rgba(26,25,23,0.04)]'
                        : 'border border-transparent text-ink-secondary hover:bg-subtle/70 hover:text-ink'
                    }`
                  }
                >
                  <span>{item.label}</span>
                  {item.hint && <span className="text-xs text-ink-muted">{item.hint}</span>}
                </NavLink>
              ))}
            </div>
          </div>
        </nav>

        <div className="mt-4 border-t border-line pt-4">
          <button
            type="button"
            onClick={onLogout}
            className="w-full rounded-md px-2.5 py-2 text-left text-xs font-medium text-ink-muted transition-colors duration-150 hover:bg-subtle/70 hover:text-ink"
          >
            Sign out
          </button>
        </div>
      </aside>
      <main className="min-w-0 flex-1 bg-canvas">{children}</main>
    </div>
  )
}

function Gate() {
  const nav = useNavigate()
  const qc = useQueryClient()
  const me = useQuery({
    queryKey: ['me'],
    queryFn: () => api<{ ok: boolean; user?: string }>('/auth/me'),
    retry: (_, err) => !(err instanceof AuthError),
  })
  const unauthed = me.error instanceof AuthError

  useEffect(() => {
    if (unauthed) nav('/login', { replace: true })
  }, [unauthed, nav])

  async function logout() {
    await api('/auth/logout', {})
    qc.clear()
    nav('/login', { replace: true })
  }

  return (
    <Routes>
      <Route path="/login" element={<Login onLoggedIn={() => qc.invalidateQueries({ queryKey: ['me'] })} />} />
      <Route
        path="*"
        element={
          me.isLoading || unauthed ? (
            <div className="flex min-h-screen items-center justify-center bg-canvas text-sm text-ink-muted">
              Loading Ustad…
            </div>
          ) : me.error ? (
            <div className="mx-auto max-w-md px-6 py-16 text-sm text-fix">
              Could not reach Ustad: {(me.error as Error).message}
            </div>
          ) : (
            <Shell onLogout={logout}>
              <Routes>
                <Route path="/" element={<Home />} />
                <Route path="/sabaq" element={<Sabaq />} />
                <Route path="/review/manzil" element={<ReviewSession block="manzil" />} />
                <Route path="/review/sabqi" element={<ReviewSession block="sabqi" />} />
                <Route path="/grammar" element={<PatternList />} />
                <Route path="/grammar/:code" element={<PatternCard />} />
                <Route path="/grammar/:code/drills" element={<Drills />} />
                <Route path="/recitation" element={<RecitationList />} />
                <Route path="/recitation/:code" element={<Recitation />} />
                <Route path="/homework" element={<Homework />} />
                <Route path="/ghalti" element={<Ghalti />} />
                <Route path="/placement" element={<Placement />} />
                <Route path="/read" element={<ReaderList />} />
                <Route path="/read/:id" element={<Reader />} />
                <Route path="/listen" element={<ListenHome />} />
                <Route path="/listen/diktat" element={<Diktat />} />
                <Route path="/listen/podcast" element={<Podcast />} />
                <Route path="/listen/sources" element={<Sources />} />
                <Route path="/voice" element={<VoiceHome />} />
                <Route path="/voice/session/:id" element={<Session />} />
                <Route path="/voice/shadow" element={<Shadowing />} />
                <Route path="/progress" element={<Progress />} />
                <Route path="/settings" element={<Settings />} />
                <Route path="/check" element={<CheckQueue />} />
                <Route path="*" element={<Navigate to="/" replace />} />
              </Routes>
            </Shell>
          )
        }
      />
    </Routes>
  )
}

export function App() {
  return <Gate />
}

export default App
