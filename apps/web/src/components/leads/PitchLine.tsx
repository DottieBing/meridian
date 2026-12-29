import { Check, Copy } from 'lucide-react'
import { useState } from 'react'

/** One sentence the operator can drop straight into an email to the business. */
export function PitchLine({ text }: { text: string }) {
  const [copied, setCopied] = useState(false)

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(text)
      setCopied(true)
      setTimeout(() => setCopied(false), 1500)
    } catch {
      setCopied(false) // clipboard blocked: the text can still be selected by hand
    }
  }

  return (
    <div className="mt-2.5 flex items-start justify-between gap-3 border-l-2 border-line pl-3">
      <div>
        <div className="text-xs text-muted">Say it in your email</div>
        <p className="text-sm">“{text}”</p>
      </div>
      <button
        type="button"
        onClick={() => void copy()}
        aria-label="Copy this sentence"
        className="no-print shrink-0 rounded-md border border-border p-1.5 text-muted hover:text-text"
      >
        {copied ? <Check size={14} /> : <Copy size={14} />}
      </button>
    </div>
  )
}
