import { Checkbox as CheckboxPrimitive, RadioGroup as RadioGroupPrimitive } from 'radix-ui'

import { cn } from '@/lib/utils'

/**
 * Selection markers, drawn from the brand's own atom: a circle crossed by a
 * bar. It is the globe inside the durian, the barred `b`, and the `o` in
 * Davao, so a ticked answer is the same shape as the logo rather than a
 * generic check.
 *
 * Round for one-of, square for many-of. The atom does not get to override
 * that — the shape is how a respondent knows whether picking a second option
 * will replace the first.
 */

const BASE =
  'relative flex shrink-0 items-center justify-center border-2 border-input bg-card transition-colors outline-none ' +
  // The hit area is the whole option card, but the control still has to take
  // focus visibly on its own.
  'focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 ' +
  'disabled:cursor-not-allowed disabled:opacity-50 ' +
  'aria-checked:border-primary aria-checked:bg-primary data-[state=checked]:border-primary data-[state=checked]:bg-primary'

/** Equator and meridian, knocked out of the filled disc. */
function Globe() {
  return (
    <svg viewBox="0 0 16 16" aria-hidden="true" className="size-full text-primary-foreground">
      <path
        d="M1.5 8h13M8 1.5c2.4 2 2.4 11 0 13M8 1.5c-2.4 2-2.4 11 0 13"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.6"
        strokeLinecap="round"
      />
    </svg>
  )
}

/** The bar alone, for the square control. */
function Bar() {
  return (
    <svg viewBox="0 0 16 16" aria-hidden="true" className="size-full text-primary-foreground">
      <path d="M3 8h10" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" />
    </svg>
  )
}

export function GlobeRadio({ className, ...props }: React.ComponentProps<typeof RadioGroupPrimitive.Item>) {
  return (
    <RadioGroupPrimitive.Item className={cn(BASE, 'size-[18px] rounded-full', className)} {...props}>
      <RadioGroupPrimitive.Indicator className="size-full p-[1px]">
        <Globe />
      </RadioGroupPrimitive.Indicator>
    </RadioGroupPrimitive.Item>
  )
}

export function BarCheckbox({ className, ...props }: React.ComponentProps<typeof CheckboxPrimitive.Root>) {
  return (
    <CheckboxPrimitive.Root className={cn(BASE, 'size-[18px] rounded-[5px]', className)} {...props}>
      <CheckboxPrimitive.Indicator className="size-full">
        <Bar />
      </CheckboxPrimitive.Indicator>
    </CheckboxPrimitive.Root>
  )
}

/**
 * The same disc for the matrix and its native radios, which have to stay real
 * inputs so the whole table cell can be the target.
 */
export function nativeGlobeClass(): string {
  return cn(
    'size-[18px] shrink-0 appearance-none rounded-full border-2 border-input bg-card transition-colors',
    'checked:border-primary checked:bg-primary',
    "checked:bg-[url('data:image/svg+xml;utf8,%3Csvg%20xmlns%3D%22http%3A//www.w3.org/2000/svg%22%20viewBox%3D%220%200%2016%2016%22%3E%3Cpath%20d%3D%22M1.5%208h13M8%201.5c2.4%202%202.4%2011%200%2013M8%201.5c-2.4%202-2.4%2011%200%2013%22%20fill%3D%22none%22%20stroke%3D%22%23F0FFEF%22%20stroke-width%3D%221.6%22%20stroke-linecap%3D%22round%22/%3E%3C/svg%3E')] checked:bg-contain checked:bg-center checked:bg-no-repeat",
    'focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none',
  )
}
