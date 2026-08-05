import { Check } from 'lucide-react'

import { Label } from '@/components/ui/label'
import { cn } from '@/lib/utils'

import type { FieldProps } from './types'

/**
 * A grid: one choice per row, out of a shared set of columns.
 *
 * The most expensive widget in the survey and the one most likely to be
 * answered by picking a column and running straight down it, so everything here
 * is aimed at making a row cheap to read and hard to lose your place in. It
 * stays optional; the schema keeps these few.
 */
export function MatrixField({ question, value, onChange, describedBy, invalid }: FieldProps) {
  const picked = (value ?? {}) as Record<string, string | string[]>
  const rows = question.rows ?? []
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
      {rows.length > 1 && (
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
              // Banding plus a hover highlight: across five columns the row is
              // the thing you have to keep hold of, and a hairline border on
              // its own does not do that.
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
                    {/* The label fills the cell, so the tap target is the cell
                        rather than a 16px radio — which is below the 24px
                        WCAG 2.5.8 minimum and unusable with a trackpad. */}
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
                        className="size-4 accent-primary"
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
              <Label
                key={column.key}
                className="flex cursor-pointer items-start gap-3 rounded-md border border-input p-2.5 font-normal transition-colors hover:bg-accent/50 has-[:checked]:border-primary has-[:checked]:bg-accent"
              >
                <input
                  type="radio"
                  name={`${question.key}-${row.key}-mobile`}
                  checked={picked[row.key] === column.key}
                  onChange={() => set(row.key, column.key)}
                  className="mt-0.5 size-4 accent-primary"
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
