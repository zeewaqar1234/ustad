import { useState } from 'react'
import { useNavigate } from 'react-router'
import { Button, Card } from '../components/ui'
import { api } from '../lib/api'
import { INPUT_CLASS } from '../lib/ui'

export function Login({ onLoggedIn }: { onLoggedIn: () => void }) {
  const nav = useNavigate()
  const [password, setPassword] = useState('')
  const [err, setErr] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    setErr(null)
    setBusy(true)
    try {
      await api('/auth/login', { password })
      onLoggedIn()
      nav('/', { replace: true })
    } catch (e) {
      setErr((e as Error).message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-canvas px-6">
      <div className="w-full max-w-[400px]">
        <div className="mb-6">
          <h1 className="font-serif text-[2rem] font-semibold tracking-tight text-ink">Ustad</h1>
          <p className="mt-1 text-sm text-ink-secondary">Personal German study studio · Goethe B1/B2</p>
        </div>

        <Card>
          <form onSubmit={submit} className="flex flex-col gap-4">
            <label className="flex flex-col gap-1.5 text-xs font-semibold text-ink-secondary">
              Password
              <input
                type="password"
                autoFocus
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className={INPUT_CLASS}
                placeholder="Enter password"
              />
            </label>
            {err && <p className="text-sm font-medium text-fix">{err}</p>}
            <Button type="submit" kind="primary" disabled={busy} className="w-full">
              {busy ? 'Signing in…' : 'Sign in'}
            </Button>
          </form>
        </Card>
      </div>
    </div>
  )
}
