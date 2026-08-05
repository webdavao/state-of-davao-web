import { useState } from 'react'

import { cn } from '@/lib/utils'

/**
 * Which surface the lockup is sitting on. The brand kit draws it three ways:
 * black on light, gold-and-mint on the deep green, solid white on the mid.
 */
export type WordmarkTone = 'light' | 'deep' | 'mid'

/**
 * The webDavao lockup, from `public/brand/` when the files are there.
 *
 * The real wordmark is custom-lettered — the barred `b`, the globe `o` — so
 * there is nothing to draw here. Until the SVGs land this renders the name in
 * Alan Sans, which is honest about being a stand-in rather than a bad trace.
 */
export function Wordmark({ className, tone = 'light' }: { className?: string; tone?: WordmarkTone }) {
  const [failed, setFailed] = useState(false)
  const src = tone === 'light' ? '/brand/wordmark.svg' : '/brand/wordmark-dark.svg'

  if (failed) return <WordmarkFallback className={className} tone={tone} />

  return (
    <img
      src={src}
      alt="webDavao"
      className={cn('h-6 w-auto', className)}
      onError={() => setFailed(true)}
    />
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
      <span className={tone === 'deep' ? 'text-brand' : undefined}>web</span>
      <span className={tone === 'deep' ? 'text-banner-foreground' : undefined}>Davao</span>
    </span>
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
