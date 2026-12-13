import { useState } from 'react'

import { copyText } from '../utils'

interface CopyButtonProps {
  value: string
  label?: string
  className?: string
}

export function CopyButton({ value, label = 'Copy link', className }: CopyButtonProps) {
  const [copied, setCopied] = useState(false)

  const handleCopy = async () => {
    const ok = await copyText(value)
    if (!ok) return
    setCopied(true)
    window.setTimeout(() => setCopied(false), 1600)
  }

  return (
    <button
      type="button"
      className={className ?? 'button small ghost'}
      onClick={handleCopy}
      title={value}
    >
      {copied ? 'Copied!' : label}
    </button>
  )
}
