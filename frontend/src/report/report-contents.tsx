import { REPORTS } from '@/content/site'
import type { EditionReport } from '@/lib/results-schema'

export interface ContentsItem {
  id: string
  title: string
  lead?: string
}

interface ReportContentsProps {
  items: ContentsItem[]
  report: EditionReport
}

export function ReportContents({ items, report }: ReportContentsProps) {
  const editorsNote = report.editorsNote
  const noteTitle = editorsNote?.title ?? "Editor's note"
  const paragraphs =
    editorsNote && editorsNote.paragraphs.length > 0
      ? editorsNote.paragraphs
      : [report.optInCaveat || REPORTS.optInCaveat]
  const hasSignature = Boolean(
    editorsNote?.signatureName || editorsNote?.signatureRole || editorsNote?.contactEmail,
  )

  return (
    <section
      aria-label="Issue contents and editor's note"
      className="border-b border-border bg-background"
    >
      <div className="mx-auto w-full max-w-6xl px-4 py-12 sm:px-6 sm:py-16">
        <div className="grid gap-12 lg:grid-cols-[minmax(0,0.9fr)_minmax(0,1.25fr)] lg:gap-0">
          <nav aria-label="In this issue" className="grid content-start gap-5 lg:pr-12">
            <h2 className="font-heading text-2xl font-semibold tracking-[-0.02em] text-foreground sm:text-[2rem]">
              In this issue
            </h2>
            <ul className="grid divide-y divide-border border-y border-border">
              {items.map((item) => (
                <li key={item.id}>
                  <a
                    href={`#${item.id}`}
                    className="group grid gap-1 py-4 transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
                  >
                    <span className="font-editorial text-lg font-medium text-foreground transition-colors group-hover:text-primary">
                      {item.title}
                    </span>
                    {item.lead && (
                      <span className="text-sm leading-relaxed text-muted-foreground">
                        {item.lead}
                      </span>
                    )}
                  </a>
                </li>
              ))}
            </ul>
          </nav>

          <article
            id="editors-note"
            aria-labelledby="editors-note-heading"
            className="scroll-mt-20 grid content-start gap-5 lg:border-l lg:border-border lg:pl-12"
          >
            <h2
              id="editors-note-heading"
              className="font-heading text-2xl font-semibold tracking-[-0.02em] text-foreground sm:text-[2rem]"
            >
              {noteTitle}
            </h2>

            <div className="grid max-w-[58ch] gap-5">
              <div className="grid gap-4">
                {paragraphs.map((paragraph, index) => (
                  <p
                    key={index}
                    className={
                      index === 0
                        ? 'font-editorial text-[1.125rem] leading-[1.55] text-foreground'
                        : 'text-base leading-[1.68] text-foreground/88'
                    }
                  >
                    {paragraph}
                  </p>
                ))}
              </div>

              {hasSignature ? (
                <footer className="mt-1 grid gap-0.5 border-t border-border pt-4 text-sm">
                  {editorsNote?.signatureName && (
                    <p className="font-editorial text-base font-medium text-foreground">
                      {editorsNote.signatureName}
                    </p>
                  )}
                  {editorsNote?.signatureRole && (
                    <p className="text-muted-foreground">{editorsNote.signatureRole}</p>
                  )}
                  {editorsNote?.contactEmail && (
                    <a
                      href={`mailto:${editorsNote.contactEmail}`}
                      className="mt-0.5 w-fit text-primary underline underline-offset-4 hover:text-primary/80"
                    >
                      {editorsNote.contactEmail}
                    </a>
                  )}
                </footer>
              ) : (
                <footer className="mt-1 border-t border-border pt-4 text-sm text-muted-foreground">
                  webDavao editorial team
                </footer>
              )}
            </div>
          </article>
        </div>
      </div>
    </section>
  )
}
