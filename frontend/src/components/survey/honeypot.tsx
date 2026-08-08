import type { RefObject } from 'react'

/**
 * Not a schema question: everything in the schema is rendered, counted towards
 * progress and stored as an answer. It travels beside `answers` as `hp`.
 *
 * Positioned off the page rather than `display: none`, which the fillers this
 * catches skip. `aria-hidden` and `tabIndex` are what put it out of reach of a
 * screen reader and the keyboard.
 */
export function Honeypot({ inputRef }: { inputRef: RefObject<HTMLInputElement | null> }) {
  return (
    <div aria-hidden="true" className="absolute top-0 -left-[9999px] w-px overflow-hidden">
      <label htmlFor="hp-website">Website</label>
      <input
        id="hp-website"
        name="website"
        type="text"
        ref={inputRef}
        tabIndex={-1}
        autoComplete="off"
        defaultValue=""
      />
    </div>
  )
}
