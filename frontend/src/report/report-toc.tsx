import { useEffect, useState } from 'react'
import { Link } from '@tanstack/react-router'
import { ChevronDown, Database } from 'lucide-react'

import { ACTIVE_EDITION } from '@/content/edition'
import type { ReportChapter } from '@/lib/results-schema'
import { cn } from '@/lib/utils'

interface ReportTocProps {
  chapters: ReportChapter[]
  edition: string
}

function OpenDataLink({ edition, className }: { edition: string; className: string }) {
  if (edition === ACTIVE_EDITION) {
    return (
      <Link to="/2026/data" className={className}>
        <Database aria-hidden="true" className="size-4" />
        Open data & checksums
      </Link>
    )
  }
  return (
    <a href={`/${encodeURIComponent(edition)}/data`} className={className}>
      <Database aria-hidden="true" className="size-4" />
      Open data & checksums
    </a>
  )
}

export function ReportToc({ chapters, edition }: ReportTocProps) {
  const [activeId, setActiveId] = useState<string>(chapters[0]?.id ?? '')

  useEffect(() => {
    if (typeof window === 'undefined' || !('IntersectionObserver' in window)) return
    const ids = [...chapters.map((chapter) => chapter.id), 'next-edition']
    const elements = ids
      .map((id) => document.getElementById(id))
      .filter((el): el is HTMLElement => el !== null)
    if (elements.length === 0) return

    const observer = new IntersectionObserver(
      (entries) => {
        const visible = entries
          .filter((entry) => entry.isIntersecting)
          .sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top)
        if (visible[0]?.target.id) {
          setActiveId(visible[0].target.id)
        }
      },
      { rootMargin: '-12% 0px -68% 0px', threshold: 0 },
    )

    for (const el of elements) observer.observe(el)
    return () => observer.disconnect()
  }, [chapters])

  const nextEdition = String(Number(edition) + 1 || 2027)
  const navItems = [
    ...chapters.map((chapter) => ({ id: chapter.id, title: chapter.title })),
    { id: 'next-edition', title: `${nextEdition} edition updates` },
  ]

  return (
    <>
      {/* Mobile collapsible disclosure */}
      <details className="group rounded-xl border border-border bg-card lg:hidden">
        <summary className="flex cursor-pointer list-none items-center justify-between gap-2 px-4 py-3 text-sm font-medium text-foreground marker:hidden">
          <span>Jump to section</span>
          <ChevronDown
            aria-hidden="true"
            className="size-4 text-muted-foreground transition-transform duration-150 group-open:rotate-180"
          />
        </summary>
        <nav aria-label="Report sections" className="border-t border-border px-4 py-3">
          <ul className="grid gap-1">
            {navItems.map((item) => {
              const active = activeId === item.id
              return (
                <li key={item.id}>
                  <a
                    href={`#${item.id}`}
                    aria-current={active ? 'location' : undefined}
                    className={cn(
                      'block rounded-md px-2.5 py-2 text-sm transition-colors',
                      active
                        ? 'bg-secondary font-medium text-foreground'
                        : 'text-muted-foreground hover:bg-muted hover:text-foreground',
                    )}
                  >
                    {item.title}
                  </a>
                </li>
              )
            })}
          </ul>
          <div className="mt-3 border-t border-border pt-3">
            <OpenDataLink
              edition={edition}
              className="inline-flex items-center gap-2 px-2.5 py-1.5 text-sm font-medium text-primary hover:underline"
            />
          </div>
        </nav>
      </details>

      {/* Desktop sticky sidebar */}
      <aside className="hidden lg:block">
        <div className="sticky top-8 grid gap-5">
          <nav aria-label="Report sections" className="grid gap-2">
            <p className="text-sm font-semibold text-foreground">On this page</p>
            <ul className="grid gap-0.5 border-l border-border">
              {navItems.map((item) => {
                const active = activeId === item.id
                return (
                  <li key={item.id}>
                    <a
                      href={`#${item.id}`}
                      aria-current={active ? 'location' : undefined}
                      className={cn(
                        '-ml-px block border-l py-1.5 pl-3.5 text-sm leading-snug transition-colors focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none',
                        active
                          ? 'border-primary font-medium text-foreground'
                          : 'border-transparent text-muted-foreground hover:border-border hover:text-foreground',
                      )}
                    >
                      {item.title}
                    </a>
                  </li>
                )
              })}
            </ul>
          </nav>

          <div className="border-t border-border pt-4">
            <OpenDataLink
              edition={edition}
              className="inline-flex items-center gap-2 text-sm font-medium text-primary underline-offset-4 hover:underline"
            />
          </div>
        </div>
      </aside>
    </>
  )
}
