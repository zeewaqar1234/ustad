import { useEffect, useRef } from 'react'
import { insertAt } from '../lib/insertAt'
import { UmlautKeys } from './UmlautKeys'

/** German text field (single-line or manuscript multiline) with umlaut keycaps. */
export function GermanField(props: {
  value: string
  onChange: (v: string) => void
  label: string
  placeholder?: string
  multiline?: boolean
  rows?: number
  disabled?: boolean
  autoFocus?: boolean
}) {
  const inputRef = useRef<HTMLInputElement>(null)
  const areaRef = useRef<HTMLTextAreaElement>(null)

  useEffect(() => {
    if (!props.autoFocus) return
    if (props.multiline) areaRef.current?.focus()
    else inputRef.current?.focus()
  }, [props.autoFocus, props.multiline])

  function onUmlaut(ch: string) {
    const el = props.multiline ? areaRef.current : inputRef.current
    props.onChange(insertAt(el, props.value, ch))
  }

  const fieldCls =
    'font-german w-full rounded-md border border-line-strong bg-surface px-4 py-3 text-[1.15rem] leading-relaxed text-ink placeholder:font-sans placeholder:text-base placeholder:text-ink-muted transition-colors duration-150 focus:border-ink focus:outline-none focus:ring-2 focus:ring-ink/10 disabled:bg-canvas disabled:opacity-60'

  return (
    <div className="flex flex-col gap-2">
      {props.multiline ? (
        <textarea
          ref={areaRef}
          rows={props.rows ?? 6}
          lang="de"
          autoComplete="off"
          autoCorrect="off"
          autoCapitalize="sentences"
          spellCheck={false}
          aria-label={props.label}
          placeholder={props.placeholder}
          value={props.value}
          disabled={props.disabled}
          onChange={(e) => props.onChange(e.target.value)}
          className={`${fieldCls} resize-y`}
        />
      ) : (
        <input
          ref={inputRef}
          type="text"
          lang="de"
          autoComplete="off"
          autoCorrect="off"
          autoCapitalize="off"
          spellCheck={false}
          aria-label={props.label}
          placeholder={props.placeholder}
          value={props.value}
          disabled={props.disabled}
          onChange={(e) => props.onChange(e.target.value)}
          className={fieldCls}
        />
      )}
      <UmlautKeys onKey={onUmlaut} disabled={props.disabled} />
    </div>
  )
}
