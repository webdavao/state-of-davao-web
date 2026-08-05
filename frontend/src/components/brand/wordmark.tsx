import { useState } from 'react'

import { cn } from '@/lib/utils'

/**
 * Which surface the lockup is sitting on. The brand kit draws it three ways:
 * black on light, gold-and-mint on the deep green, solid white on the mid.
 */
export type WordmarkTone = 'light' | 'deep' | 'mid'

/**
 * The State of Davao Web lockup, from `public/brand/`.
 *
 * It is a two-line wordmark beside a badge, so its height buys half what a
 * single-line one would: below about 32px the type falls under 11px. Size it
 * from that, not from the height a one-line mark would take.
 *
 * The text fallback only renders if the file is missing.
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

/**
 * Only the deep-green tone is two-tone. On light and on the mid green the
 * lockup is one colour, so the fallback inherits and needs no classes — and
 * `--primary` must never be used here, since it is the deep green the bar
 * itself is painted in.
 */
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
 * The webDavao lockup — the community running the survey, not the survey.
 *
 * Green and gold, which carries on the paper background and on the dark
 * theme's near-black green alike, so there is one file rather than a tone
 * prop. It has no business on either green surface.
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

/**
 * The durian mark on its own. Renders nothing until the file exists, so a
 * missing asset costs an empty slot rather than a broken-image box.
 */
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
