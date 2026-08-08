import { useState } from 'react'

import { cn } from '@/lib/utils'

/** Black on light, gold-and-mint on the deep green, solid white on the mid. */
export type WordmarkTone = 'light' | 'deep' | 'mid'

/**
 * Two-line wordmark beside a badge, so its height buys half what a single-line
 * one would: below about 32px the type falls under 11px. The text fallback
 * renders only if the file is missing.
 */
export function Wordmark({
  className,
  tone = 'light',
  alt = 'State of Davao Web',
}: {
  className?: string
  tone?: WordmarkTone
  /** Set it to the edition title where the lockup stands in for a heading. */
  alt?: string
}) {
  const [failed, setFailed] = useState(false)
  const src = tone === 'light' ? '/brand/wordmark.svg' : '/brand/wordmark-dark.svg'

  if (failed) return <WordmarkFallback className={className} tone={tone} />

  return (
    <img src={src} alt={alt} className={cn('h-6 w-auto', className)} onError={() => setFailed(true)} />
  )
}

// Only the deep-green tone is two-tone; the others inherit. Never `--primary`
// here: it is the deep green the bar itself is painted in.
function WordmarkFallback({ className, tone }: { className?: string; tone: WordmarkTone }) {
  return (
    <span
      className={cn(
        'font-heading text-base font-extrabold tracking-tight whitespace-nowrap',
        className,
      )}
    >
      <span className={tone === 'deep' ? 'text-banner-foreground' : undefined}>State of Davao </span>
      <span className={tone === 'deep' ? 'text-brand' : undefined}>Web</span>
    </span>
  )
}

/**
 * The webDavao lockup, not the survey's. One file rather than a tone prop: the
 * green and gold carries on both themes. Not for use on a green surface.
 */
export function WebDavaoLogo({ className }: { className?: string }) {
  const [failed, setFailed] = useState(false)
  if (failed) {
    return (
      <span className={cn('font-heading text-sm font-extrabold tracking-tight', className)}>
        webDavao
      </span>
    )
  }

  return (
    <img
      src="/brand/webdavao.svg"
      alt="webDavao"
      className={cn('h-6 w-auto', className)}
      onError={() => setFailed(true)}
    />
  )
}

/** Renders nothing when the file is missing, rather than a broken-image box. */
export function DurianMark({ className }: { className?: string }) {
  const [failed, setFailed] = useState(false)
  if (failed) return null

  return (
    <img
      src="/brand/mark.svg"
      alt=""
      className={cn('h-8 w-auto', className)}
      onError={() => setFailed(true)}
    />
  )
}
