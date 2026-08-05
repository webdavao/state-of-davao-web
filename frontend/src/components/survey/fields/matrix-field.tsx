import { Label } from '@/components/ui/label'

import type { FieldProps } from './types'

export function MatrixField({ question, value, onChange, describedBy }: FieldProps) {
  const picked = (value ?? {}) as Record<string, string | string[]>
  const rows = question.rows ?? []
  const columns = question.columns ?? []

  const set = (rowKey: string, columnKey: string) => {
    const next = { ...picked }
    if (next[rowKey] === columnKey) delete next[rowKey]
    else next[rowKey] = columnKey
    onChange(Object.keys(next).length ? next : undefined)
  }

  return (
    <div className="grid gap-4" aria-describedby={describedBy}>
      {/* Wide screens: a real grid, so columns can be compared down the page. */}
      <div className="hidden overflow-x-auto md:block">
        <table className="w-full border-collapse text-sm">
          <thead>
            <tr>
              <th className="w-40 p-2 text-left font-medium" />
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
              <tr key={row.key} className="border-t">
                <th scope="row" className="p-2 text-left font-medium">
                  {row.label}
                </th>
                {columns.map((column) => (
                  <td key={column.key} className="p-2 text-center">
                    <input
                      type="radio"
                      name={`${question.key}-${row.key}`}
                      checked={picked[row.key] === column.key}
                      onChange={() => set(row.key, column.key)}
                      aria-label={`${row.label}: ${column.label}`}
                      className="size-4 accent-primary"
                    />
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Narrow screens: one labelled group per row — a 6x5 grid is unusable. */}
      <div className="grid gap-4 md:hidden">
        {rows.map((row) => (
          <fieldset key={row.key} className="grid gap-2">
            <legend className="mb-1 text-sm font-medium">{row.label}</legend>
            {columns.map((column) => (
              <Label
                key={column.key}
                className="flex cursor-pointer items-start gap-3 rounded-md border border-input p-2.5 font-normal has-[:checked]:border-primary has-[:checked]:bg-accent"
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
