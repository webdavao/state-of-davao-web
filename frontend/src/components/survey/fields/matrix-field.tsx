import { Check } from 'lucide-react'

import { Label } from '@/components/ui/label'
import { cn } from '@/lib/utils'

import { nativeGlobeClass } from './marks'
import { OPTION_CARD_NATIVE } from './option-card'
import { presentedRows } from './option-order'
import type { FieldProps } from './types'

/**
 * One choice per row, out of a shared set of columns. The most straightlined
 * widget in the survey, so the layout is aimed at keeping a row easy to hold
 * on to across five columns.
 */
export function MatrixField({ question, value, onChange, describedBy, invalid }: FieldProps) {
  const picked = (value ?? {}) as Record<string, string | string[]>
  const rows = presentedRows(question)
  const columns = question.columns ?? []
  const answered = rows.filter((row) => picked[row.key]).length

  const set = (rowKey: string, columnKey: string) => {
    const next = { ...picked }
    if (next[rowKey] === columnKey) delete next[rowKey]
    else next[rowKey] = columnKey
    onChange(Object.keys(next).length ? next : undefined)
  }

  return (
    <div
      className="grid gap-3"
      role="group"
      aria-describedby={describedBy}
      aria-invalid={invalid || undefined}
    >
      {/* Only once a row is answered: shown at zero it reads as a quota on a
          question that is optional. */}
      {rows.length > 1 && answered > 0 && (
        <p className="text-xs text-muted-foreground tabular-nums" aria-live="polite">
          {answered} of {rows.length} rows answered
        </p>
      )}

      {/* Wide screens: a real grid, so columns can be compared down the page. */}
      <div className="hidden overflow-x-auto md:block">
        <table className="w-full border-collapse text-sm">
          <thead>
            <tr>
              <th className="w-44 p-2 text-left font-medium" />
              {columns.map((column) => (
                <th
                  key={column.key}
                  className="p-2 align-bottom text-xs font-medium text-muted-foreground"
                >
                  {column.label}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr
                key={row.key}
                className="border-t transition-colors odd:bg-muted/40 hover:bg-accent/50"
              >
                <th scope="row" className="p-2 text-left font-medium">
                  <span className="flex items-center gap-1.5">
                    {row.label}
                    {picked[row.key] && (
                      <Check aria-hidden="true" className="size-3.5 shrink-0 text-muted-foreground" />
                    )}
                  </span>
                </th>
                {columns.map((column) => (
                  <td key={column.key} className="p-0 text-center">
                    {/* The label fills the cell, so the target is the cell and
                        not a 16px radio — below the 24px WCAG 2.5.8 minimum. */}
                    <Label
                      className={cn(
                        'flex h-11 cursor-pointer items-center justify-center rounded-sm font-normal transition-colors',
                        'hover:bg-accent has-[:focus-visible]:ring-3 has-[:focus-visible]:ring-ring/50',
                      )}
                    >
                      <input
                        type="radio"
                        name={`${question.key}-${row.key}`}
                        checked={picked[row.key] === column.key}
                        onChange={() => set(row.key, column.key)}
                        aria-label={`${row.label}: ${column.label}`}
                        className={nativeGlobeClass()}
                      />
                    </Label>
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Narrow screens: one labelled group per row — a 6x5 grid is unusable. */}
      <div className="grid gap-5 md:hidden">
        {rows.map((row) => (
          <fieldset key={row.key} className="grid gap-2">
            <legend className="mb-1 flex items-center gap-1.5 text-sm font-medium">
              {row.label}
              {picked[row.key] && (
                <Check aria-hidden="true" className="size-3.5 shrink-0 text-muted-foreground" />
              )}
            </legend>
            {columns.map((column) => (
              <Label key={column.key} className={OPTION_CARD_NATIVE}>
                <input
                  type="radio"
                  name={`${question.key}-${row.key}-mobile`}
                  checked={picked[row.key] === column.key}
                  onChange={() => set(row.key, column.key)}
                  className={cn(nativeGlobeClass(), "mt-px")}
                />
                <span className="text-sm leading-snug">{column.label}</span>
              </Label>
            ))}
          </fieldset>
        ))}
      </div>
    </div>
  )
}
