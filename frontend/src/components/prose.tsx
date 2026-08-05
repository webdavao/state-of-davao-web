import ReactMarkdown from 'react-markdown'

import { cn } from '@/lib/utils'

/**
 * Renders the schema's markdown prose fields (section descriptions, question
 * help, the closing body). Styling lives here rather than in a typography
 * plugin so the element set stays deliberately small.
 */
export function Prose({
  children,
  className,
  id,
}: {
  children?: string
  className?: string
  id?: string
}) {
  if (!children) return null

  return (
    <div id={id} className={cn('text-sm leading-relaxed text-muted-foreground', className)}>
      <ReactMarkdown
        components={{
          p: ({ children }) => <p className="mb-3 last:mb-0">{children}</p>,
          strong: ({ children }) => (
            <strong className="font-semibold text-foreground">{children}</strong>
          ),
          ul: ({ children }) => (
            <ul className="mb-3 list-disc space-y-1 pl-5 last:mb-0">{children}</ul>
          ),
          ol: ({ children }) => (
            <ol className="mb-3 list-decimal space-y-1 pl-5 last:mb-0">{children}</ol>
          ),
          h3: ({ children }) => (
            <h3 className="mt-5 mb-2 font-heading text-base font-semibold text-foreground">
              {children}
            </h3>
          ),
          a: ({ href, children }) => (
            <a
              href={href}
              target="_blank"
              rel="noreferrer noopener"
              className="font-medium text-foreground underline underline-offset-4"
            >
              {children}
            </a>
          ),
        }}
      >
        {children}
      </ReactMarkdown>
    </div>
  )
}
