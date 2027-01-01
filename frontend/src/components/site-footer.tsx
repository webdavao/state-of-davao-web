import type { ComponentType } from 'react'
import { Link } from '@tanstack/react-router'
import { Lock, Mail } from 'lucide-react'

import { WebDavaoLogo } from '@/components/brand/wordmark'
import { Prose } from '@/components/prose'
import { FacebookMark } from '@/components/share/social-marks'
import { CREDIT } from '@/content/site'

type ContactId = (typeof CREDIT.contacts)[number]['id']

const CONTACT_MARKS: Record<ContactId, ComponentType<{ className?: string }>> = {
  facebook: FacebookMark,
  email: Mail,
}

/** Carries the anonymity assurance on every screen, form steps included. */
export function SiteFooter() {
  return (
    <footer className="mt-12 border-t border-border/60">
      <div className="mx-auto grid w-full max-w-5xl gap-5 px-4 py-7">
        <div className="flex flex-col justify-between gap-x-10 gap-y-5 sm:flex-row sm:items-start">
          <div className="grid gap-2">
            <div className="flex items-center gap-3">
              <span className="text-xs text-muted-foreground">{CREDIT.lead}</span>
              <a
                href={CREDIT.url}
                target="_blank"
                rel="noreferrer noopener"
                className="rounded-sm focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
              >
                <WebDavaoLogo className="h-6" />
              </a>
            </div>
            <Prose className="max-w-prose text-xs">{CREDIT.about}</Prose>
          </div>

          <div className="grid justify-items-start gap-1.5 text-xs text-muted-foreground sm:shrink-0 sm:justify-items-end">
            <span>{CREDIT.contactLead}</span>
            {CREDIT.contacts.map((contact) => {
              const Mark = CONTACT_MARKS[contact.id]
              return (
                <a
                  key={contact.id}
                  href={contact.href}
                  // A mailto in a new tab leaves an empty one behind.
                  target={contact.id === 'email' ? undefined : '_blank'}
                  rel="noreferrer noopener"
                  className="inline-flex items-center gap-1.5 rounded-sm py-1 underline-offset-4 hover:text-foreground hover:underline focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
                >
                  <Mark className="size-3.5 shrink-0" />
                  {contact.label}
                </a>
              )
            })}
          </div>
        </div>

        <div className="flex flex-col gap-2 border-t border-border/60 pt-5 text-xs text-muted-foreground sm:flex-row sm:items-center sm:justify-between">
          <p className="flex items-start gap-2">
            <Lock aria-hidden="true" className="mt-px size-3.5 shrink-0" />
            <span>
              Anonymous. No account, no IP address, and no user agent is stored with your answers.
            </span>
          </p>
          <div className="grid gap-1 sm:text-right">
            <p className="flex flex-wrap items-center gap-x-3 gap-y-1 sm:justify-end">
              <Link
                to="/editions"
                className="font-medium text-foreground/85 underline-offset-4 hover:text-foreground hover:underline focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
              >
                Editions
              </Link>
              <span>Aggregate open data (CC BY 4.0).</span>
            </p>
            <p>Your progress is saved in this browser only.</p>
          </div>
        </div>
      </div>
    </footer>
  )
}
