import { useState } from 'react'

import { cn } from '@/lib/utils'

/**
 * The webDavao lockup, from `public/brand/` when the files are there.
 *
 * The real wordmark is custom-lettered — the barred `b`, the globe `o` — so
 * there is nothing to draw here. Until the SVGs land this renders the name in
 * Alan Sans with the brand colour split, which is honest about being a stand-in
 * rather than a bad trace of the logo.
 *
 * Drop the files in and they take over with no code change; see the brand
 * section of frontend/README.md for the filenames.
 */
export function Wordmark({
  className,
  onDark = false,
}: {
  className?: string
  /** Picks the light-on-dark file, for the deep green surfaces. */
  onDark?: boolean
}) {
  const [failed, setFailed] = useState(false)
  const src = onDark ? '/brand/wordmark-dark.svg' : '/brand/wordmark.svg'

  if (failed) return <WordmarkFallback className={className} onDark={onDark} />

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
 * Two-tone on dark and monotone on light, following the real lockup's variants.
 *
 * The dark half is `banner-foreground`, not `primary`: `primary` is the deep
 * green the band itself is painted in, so half the name would vanish.
 */
function WordmarkFallback({ className, onDark }: { className?: string; onDark?: boolean }) {
  return (
    <span
      className={cn(
        'font-heading text-base font-extrabold tracking-tight whitespace-nowrap',
        className,
      )}
    >
      <span className={onDark ? 'text-brand' : undefined}>web</span>
      <span className={onDark ? 'text-banner-foreground' : undefined}>Davao</span>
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
