import { REPORTS } from '@/content/site'
import type { ReportSection } from '@/lib/results-schema'

export interface WithheldLedgerEntry {
  chapterTitle: string
  section: ReportSection
}

interface WithheldLedgerProps {
  entries: WithheldLedgerEntry[]
  kThreshold?: number
}

export function WithheldLedger({ entries, kThreshold = 5 }: WithheldLedgerProps) {
  if (entries.length === 0) return null

  return (
    <section
      id="what-we-held-back"
      aria-labelledby="what-we-held-back-heading"
      className="scroll-mt-20 grid gap-8 border-t border-border pt-12"
    >
      <header className="grid gap-3 lg:grid-cols-[minmax(0,0.88fr)_minmax(0,1.15fr)] lg:items-end lg:gap-10">
        <h2
          id="what-we-held-back-heading"
          className="font-heading text-[1.75rem] leading-[1.15] font-semibold tracking-[-0.02em] text-foreground sm:text-[2.25rem]"
        >
          What we held back
        </h2>
        <p className="max-w-[56ch] text-base leading-relaxed text-muted-foreground">
          We apply a minimum group size of k = {kThreshold} with complementary suppression. When a
          question&apos;s breakdown could expose a small group directly or by subtraction, we list
          it here instead of showing a partial table.
        </p>
      </header>

      <div className="overflow-x-auto rounded-md border border-border bg-card">
        <table className="w-full min-w-[38rem] border-collapse text-left text-sm">
          <caption className="sr-only">
            Questions withheld from inline chapters under k = {kThreshold} small-cell protection
          </caption>
          <thead>
            <tr className="border-b border-border bg-muted text-xs font-medium text-muted-foreground">
              <th scope="col" className="px-4 py-3">
                Question
              </th>
              <th scope="col" className="px-4 py-3">
                Section
              </th>
              <th scope="col" className="px-4 py-3 text-right">
                Asked
              </th>
              <th scope="col" className="px-4 py-3">
                Reason
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border">
            {entries.map(({ chapterTitle, section }) => (
              <tr key={section.id} id={section.id} className="scroll-mt-24 align-top">
                <th scope="row" className="px-4 py-3.5 font-medium text-foreground">
                  {section.title}
                </th>
                <td className="px-4 py-3.5 whitespace-nowrap text-muted-foreground">
                  {chapterTitle}
                </td>
                <td className="px-4 py-3.5 text-right whitespace-nowrap text-foreground tabular-nums">
                  {section.asked}
                </td>
                <td className="px-4 py-3.5 leading-relaxed text-muted-foreground">
                  {section.withheldReason || REPORTS.smallCellExplanation}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  )
}
