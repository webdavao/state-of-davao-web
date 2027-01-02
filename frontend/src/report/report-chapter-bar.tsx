import { useEffect, useState } from 'react'
import { Link } from '@tanstack/react-router'
import { ChevronDown, Database } from 'lucide-react'

import { ACTIVE_EDITION } from '@/content/edition'
import type { ContentsItem } from '@/report/report-contents'
import { cn } from '@/lib/utils'

interface ReportChapterBarProps {
  items: ContentsItem[]
  edition: string
}

const SHORT_BAR_LABELS: Record<string, string> = {
  'key-takeaways': 'Takeaways',
  'who-answered': 'Respondents',
  'community-and-events': 'Community',
  'community-and-hiring': 'Community',
  'stack-and-tools': 'Stack',
  'stack-and-ai': 'Stack & AI',
  'work-and-pay': 'Work & pay',
  'work-and-demographics': 'Work',
  'what-we-held-back': 'Withheld',
  'methodology-and-disclosure': 'Methodology',
}

function getBarLabel(item: ContentsItem): string {
  if (item.id in SHORT_BAR_LABELS) return SHORT_BAR_LABELS[item.id]
  if (item.id === 'next-edition') {
    const yearMatch = item.title.match(/\b(20\d{2})\b/)
    return yearMatch ? `${yearMatch[1]} updates` : 'Updates'
  }
  return item.title
}

function OpenDataLink({ edition, className }: { edition: string; className: string }) {
  if (edition === ACTIVE_EDITION) {
    return (
      <Link to="/2026/data" className={className}>
        <Database aria-hidden="true" className="size-3.5" />
        Open data
      </Link>
    )
  }
  return (
    <a href={`/${encodeURIComponent(edition)}/data`} className={className}>
      <Database aria-hidden="true" className="size-3.5" />
      Open data
    </a>
  )
}

export function ReportChapterBar({ items, edition }: ReportChapterBarProps) {
  const [activeId, setActiveId] = useState<string>(items[0]?.id ?? '')
  const [menuOpen, setMenuOpen] = useState(false)
  const itemIdsKey = items.map((item) => item.id).join(',')

  useEffect(() => {
    if (typeof window === 'undefined' || !('IntersectionObserver' in window)) return
    const ids = itemIdsKey ? itemIdsKey.split(',') : []
    const elements = ids
      .map((id) => document.getElementById(id))
      .filter((el): el is HTMLElement => el !== null)
    if (elements.length === 0) return

    const visibleIds = new Set<string>()
    const pickActive = () => {
      const atBottom =
        window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 24
      if (atBottom) {
        setActiveId(elements[elements.length - 1].id)
        return
      }
      const next = elements
        .filter((el) => visibleIds.has(el.id))
        .sort((a, b) => a.getBoundingClientRect().top - b.getBoundingClientRect().top)
      if (next[0]?.id) {
        setActiveId(next[0].id)
      }
    }

    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            visibleIds.add(entry.target.id)
          } else {
            visibleIds.delete(entry.target.id)
          }
        }
        pickActive()
      },
      { rootMargin: '-12% 0px -68% 0px', threshold: 0 },
    )

    for (const el of elements) observer.observe(el)
    window.addEventListener('scroll', pickActive, { passive: true })
    return () => {
      observer.disconnect()
      window.removeEventListener('scroll', pickActive)
    }
  }, [itemIdsKey])

  const activeItem = items.find((item) => item.id === activeId) ?? items[0]

  return (
    <div className="sticky top-0 z-20 border-b border-border bg-secondary">
      {/* Mobile jump menu */}
      <details
        open={menuOpen}
        onToggle={(event) => setMenuOpen(event.currentTarget.open)}
        onKeyDown={(event) => {
          if (event.key === 'Escape' && menuOpen) {
            setMenuOpen(false)
            event.currentTarget.querySelector('summary')?.focus()
          }
        }}
        className="group md:hidden"
      >
        <summary className="flex cursor-pointer list-none items-center justify-between gap-3 px-4 py-3 text-sm font-medium text-foreground marker:hidden focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring">
          <span className="truncate">{activeItem?.title ?? 'Jump to section'}</span>
          <ChevronDown
            aria-hidden="true"
            className="size-4 shrink-0 text-muted-foreground transition-transform duration-150 group-open:rotate-180"
          />
        </summary>
        <nav aria-label="Report sections" className="border-t border-border bg-background px-4 py-2.5">
          <ul className="grid divide-y divide-border/70">
            {items.map((item) => {
              const active = activeId === item.id
              return (
                <li key={item.id}>
                  <a
                    href={`#${item.id}`}
                    aria-current={active ? 'location' : undefined}
                    onClick={() => setMenuOpen(false)}
                    className={cn(
                      'block py-2.5 text-sm transition-colors',
                      active
                        ? 'font-semibold text-primary'
                        : 'text-muted-foreground hover:text-foreground',
                    )}
                  >
                    {item.title}
                  </a>
                </li>
              )
            })}
          </ul>
          <div className="mt-2 border-t border-border pt-3 pb-1">
            <OpenDataLink
              edition={edition}
              className="inline-flex items-center gap-1.5 text-sm font-medium text-primary hover:underline underline-offset-4"
            />
          </div>
        </nav>
      </details>

      {/* Desktop single-row sticky bar */}
      <div className="mx-auto hidden w-full max-w-6xl items-center justify-between gap-5 px-4 sm:px-6 md:flex">
        <nav
          aria-label="Report sections"
          className="report-no-scrollbar flex min-w-0 items-center gap-5 overflow-x-auto lg:gap-6"
        >
          {items.map((item) => {
            const active = activeId === item.id
            return (
              <a
                key={item.id}
                href={`#${item.id}`}
                aria-current={active ? 'location' : undefined}
                title={item.title}
                className={cn(
                  '-mb-px shrink-0 whitespace-nowrap border-b-2 py-3.5 text-sm transition-colors focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring',
                  active
                    ? 'border-primary font-semibold text-foreground'
                    : 'border-transparent font-medium text-muted-foreground hover:text-foreground',
                )}
              >
                {getBarLabel(item)}
              </a>
            )
          })}
        </nav>

        <OpenDataLink
          edition={edition}
          className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap py-3 text-sm font-medium text-primary underline-offset-4 hover:underline"
        />
      </div>
    </div>
  )
}
