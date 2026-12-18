import { useEffect, useRef, useState } from 'react'
import { Kbd } from '../../components/ui'
import { FATAL_MESSAGE, Recognizer, recognitionCtor } from '../../lib/speech'
import { stopSpeaking } from '../../lib/tts'
import { buttonClass } from '../../lib/ui'

export interface SendMeta {
  input_mode: 'voice' | 'text'
  stt_restarts: number
  elapsed_ms: number // active time for the day's minutes; never shown, never a limit
}

type Phase = 'idle' | 'listening' | 'finishing' | 'ready'

// One turn of speech or typing. Stammer rules: no timer, no auto-stop, nothing shown about pace.
// Click Start, click Stop (Space does the same when focus is not in a text field or on a button).
// Stop never sends: the turn ends only when Zee checks the text and clicks Send.
export function TalkInput(props: {
  busy?: boolean
  sendLabel?: string
  placeholder?: string
  onSend: (text: string, meta: SendMeta) => void | boolean | Promise<void | boolean>
}) {
  const ctor = recognitionCtor()
  const rec = useRef<Recognizer | null>(null)
  const [phase, setPhase] = useState<Phase>('idle')
  const [text, setText] = useState('')
  const [interim, setInterim] = useState('')
  const [fatal, setFatal] = useState<string | null>(null)
  const [typing, setTyping] = useState(!ctor)
  const restarts = useRef(0)
  const spoke = useRef(false)
  const startedAt = useRef<number | null>(null)

  useEffect(() => () => rec.current?.stop(), [])

  const toggle = useRef<() => void>(() => {})
  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.key !== ' ' || e.repeat || e.defaultPrevented || e.ctrlKey || e.metaKey || e.altKey) return
      const el = e.target instanceof HTMLElement ? e.target : null
      if (el && (el.closest('input, textarea, select, button, a, [contenteditable]:not([contenteditable="false"])') || el.isContentEditable)) return
      e.preventDefault()
      toggle.current()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  function recognizer(): Recognizer | null {
    if (!ctor) return null
    rec.current ??= new Recognizer(ctor, {
      onText: (t, i) => {
        setText(t)
        setInterim(i)
      },
      onFatal: (e) => {
        setFatal(e)
        setTyping(true)
      },
      onStopped: (t) => {
        restarts.current += rec.current?.restarts ?? 0
        setText(t)
        setInterim('')
        setPhase(t ? 'ready' : 'idle')
      },
    })
    return rec.current
  }

  function start(keep = '') {
    const r = recognizer()
    if (!r || r.active) return
    stopSpeaking()
    spoke.current = true
    startedAt.current ??= Date.now()
    setFatal(null)
    setPhase('listening')
    r.start(keep)
  }

  function stop() {
    if (!rec.current?.active) return
    setPhase('finishing')
    rec.current.stop()
  }

  async function send() {
    const t = text.trim()
    if (!t) return
    const meta = {
      input_mode: spoke.current && !typing ? ('voice' as const) : ('text' as const),
      stt_restarts: restarts.current,
      elapsed_ms: startedAt.current === null ? 0 : Date.now() - startedAt.current,
    }
    let ok: void | boolean = false
    try {
      ok = await props.onSend(t, meta)
    } catch {
      ok = false
    }
    if (ok === false) return
    setText('')
    setPhase('idle')
    restarts.current = 0
    spoke.current = false
    startedAt.current = null
  }

  const listening = phase === 'listening'
  const finishing = phase === 'finishing'
  const sendLabel = props.sendLabel ?? 'Send'
  useEffect(() => {
    toggle.current = () => {
      if (typing || props.busy || finishing || phase === 'ready') return
      if (listening) stop()
      else start()
    }
  })

  if (typing) {
    return (
      <div className="flex flex-col gap-2.5">
        {fatal && (
          <p className="rounded-md border border-warn-line bg-warn-soft px-3.5 py-2 text-xs text-warn">
            {FATAL_MESSAGE[fatal] ?? fatal}
          </p>
        )}
        {!ctor && <p className="text-xs text-ink-muted">Speech recognition is unavailable in this browser. Type your turn below.</p>}
        <div className="flex items-end gap-2.5">
          <textarea
            value={text}
            onChange={(e) => {
              startedAt.current ??= Date.now()
              setText(e.target.value)
            }}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && (e.metaKey || e.ctrlKey) && text.trim() && !props.busy) {
                e.preventDefault()
                void send()
              }
            }}
            lang="de"
            rows={2}
            aria-label="Your answer in German"
            placeholder={props.placeholder ?? 'Auf Deutsch…'}
            autoCorrect="off"
            autoCapitalize="sentences"
            spellCheck={false}
            className="font-german min-h-[52px] flex-1 resize-none rounded-md border border-line-strong bg-surface px-3.5 py-2.5 text-[1.12rem] text-ink placeholder:font-sans placeholder:text-base placeholder:text-ink-muted focus:border-ink focus:outline-none focus:ring-2 focus:ring-ink/10"
          />
          <button
            type="button"
            onClick={send}
            disabled={!!props.busy || !text.trim()}
            className={`h-[52px] ${buttonClass('primary')}`}
          >
            {sendLabel}
          </button>
        </div>
        <div className="flex items-center justify-between text-xs text-ink-muted">
          {ctor ? (
            <button type="button" onClick={() => setTyping(false)} className="font-medium text-ink underline decoration-line-strong underline-offset-4 hover:decoration-ink">
              Speak instead
            </button>
          ) : (
            <span />
          )}
          <span className="flex items-center gap-1.5">
            <Kbd>⌘ Enter</Kbd>
            <span>sends</span>
          </span>
        </div>
      </div>
    )
  }

  return (
    <div className="flex flex-col gap-3">
      {(listening || finishing) && (
        <p className="font-german rounded-md border border-line-strong bg-surface px-4 py-3 text-lg text-ink" lang="de" aria-live="polite">
          {text || interim ? (
            <>
              {text} <span className="italic text-ink-muted">{interim}</span>
            </>
          ) : (
            <span className="font-sans text-sm text-ink-muted">Speak when you are ready. Take all the time you need.</span>
          )}
        </p>
      )}

      {phase === 'ready' && (
        <div className="flex flex-col gap-2.5">
          <textarea
            value={text}
            onChange={(e) => setText(e.target.value)}
            lang="de"
            rows={3}
            aria-label="What was heard (you can fix it)"
            spellCheck={false}
            className="font-german resize-none rounded-md border border-line-strong bg-surface px-3.5 py-2.5 text-[1.12rem] text-ink focus:border-ink focus:outline-none focus:ring-2 focus:ring-ink/10"
          />
          <p className="text-xs text-ink-muted">Review what was heard. Fix any misheard word before sending.</p>
          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={() => {
                setText('')
                setPhase('idle')
              }}
              className={buttonClass('secondary')}
            >
              Clear
            </button>
            <button type="button" onClick={() => start(text)} className={buttonClass('secondary')}>
              Add more
            </button>
            <div className="flex-1" />
            <button type="button" onClick={send} disabled={!!props.busy || !text.trim()} className={buttonClass('primary')}>
              {sendLabel}
            </button>
          </div>
        </div>
      )}

      {phase !== 'ready' && (
        <div className="flex flex-col items-start gap-2">
          <div className="flex items-center gap-3.5">
            <button
              type="button"
              onClick={() => (listening ? stop() : start())}
              disabled={finishing || props.busy}
              className={`min-w-28 ${buttonClass(listening ? 'secondary' : 'primary')}`}
            >
              {finishing ? 'One moment…' : listening ? 'Stop' : 'Start speaking'}
            </button>
            {phase === 'idle' && (
              <button
                type="button"
                onClick={() => setTyping(true)}
                className="text-xs font-medium text-ink-secondary underline decoration-line-strong underline-offset-4 hover:text-ink hover:decoration-ink"
              >
                Type instead
              </button>
            )}
          </div>
          <p className="flex items-center gap-1.5 text-xs text-ink-muted">
            {finishing ? (
              <span>Finishing capture…</span>
            ) : listening ? (
              <span>Listening without a timer. Click Stop when you are done.</span>
            ) : (
              <>
                <span>Click Start, or press</span>
                <Kbd>Space</Kbd>
                <span>to start and stop.</span>
              </>
            )}
          </p>
        </div>
      )}
    </div>
  )
}
