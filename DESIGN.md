---
name: State of Davao Web
description: "Davao's web scene, in its own numbers."
colors:
  deep-canopy: "oklch(0.2883 0.0514 150.23)"
  sunlit-leaf: "oklch(0.54 0.1187 150.67)"
  canopy-ring: "oklch(0.6038 0.1187 150.67)"
  durian-gold: "oklch(0.854 0.1359 83.95)"
  paper-green: "oklch(0.9951 0.0101 131.36)"
  surface-white: "oklch(1 0 0)"
  pale-foliage: "oklch(0.9846 0.0262 143.61)"
  forest-ink: "oklch(0.2389 0.0087 137.83)"
  muted-moss: "oklch(0.45 0.03 150)"
  hairline-sage: "oklch(0.91 0.018 148)"
  input-sage: "oklch(0.84 0.03 148)"
  signal-crimson: "oklch(0.55 0.2 27.5)"
  night-canopy: "oklch(0.19 0.03 150)"
  night-tint: "oklch(0.34 0.048 150)"
  night-ink: "oklch(0.96 0.018 143)"
  night-moss: "oklch(0.76 0.03 148)"
  night-leaf: "oklch(0.72 0.14 150)"
typography:
  display:
    fontFamily: "'Alan Sans Variable', ui-sans-serif, system-ui, sans-serif"
    fontSize: "3rem"
    fontWeight: 600
    lineHeight: 1.08
    letterSpacing: "-0.025em"
  headline:
    fontFamily: "'Alan Sans Variable', ui-sans-serif, system-ui, sans-serif"
    fontSize: "1.875rem"
    fontWeight: 600
    lineHeight: 1.2
    letterSpacing: "-0.02em"
  title:
    fontFamily: "'Alan Sans Variable', ui-sans-serif, system-ui, sans-serif"
    fontSize: "1.25rem"
    fontWeight: 600
    lineHeight: 1.3
    letterSpacing: "-0.015em"
  body:
    fontFamily: "'Vend Sans Variable', ui-sans-serif, system-ui, sans-serif"
    fontSize: "1rem"
    fontWeight: 400
    lineHeight: 1.625
    letterSpacing: "0em"
  label:
    fontFamily: "'Vend Sans Variable', ui-sans-serif, system-ui, sans-serif"
    fontSize: "0.875rem"
    fontWeight: 500
    lineHeight: 1.4
    letterSpacing: "0em"
rounded:
  sm: "4.8px"
  md: "6.4px"
  lg: "8px"
  xl: "11.2px"
  pill: "9999px"
spacing:
  xs: "4px"
  sm: "8px"
  md: "16px"
  lg: "24px"
  xl: "32px"
  2xl: "48px"
components:
  button-primary:
    backgroundColor: "{colors.deep-canopy}"
    textColor: "{colors.paper-green}"
    typography: "{typography.label}"
    rounded: "{rounded.lg}"
    padding: "0 16px"
    height: "44px"
  button-brand:
    backgroundColor: "{colors.durian-gold}"
    textColor: "{colors.forest-ink}"
    typography: "{typography.label}"
    rounded: "{rounded.lg}"
    padding: "0 24px"
    height: "44px"
  button-outline:
    backgroundColor: "{colors.paper-green}"
    textColor: "{colors.forest-ink}"
    typography: "{typography.label}"
    rounded: "{rounded.lg}"
    padding: "0 16px"
    height: "40px"
  input-field:
    backgroundColor: "{colors.surface-white}"
    textColor: "{colors.forest-ink}"
    typography: "{typography.body}"
    rounded: "{rounded.lg}"
    padding: "4px 10px"
    height: "40px"
  nav-banner:
    backgroundColor: "{colors.deep-canopy}"
    textColor: "{colors.pale-foliage}"
    typography: "{typography.label}"
    padding: "16px 24px"
  card-surface:
    backgroundColor: "{colors.surface-white}"
    textColor: "{colors.forest-ink}"
    rounded: "{rounded.xl}"
    padding: "20px"
  data-question-panel:
    backgroundColor: "{colors.surface-white}"
    textColor: "{colors.forest-ink}"
    rounded: "{rounded.xl}"
    padding: "20px"
---

# Design System: State of Davao Web

## Overview

**Creative North Star: "The Civic Field Journal"**

State of Davao Web reads like an annual regional field journal published by and for the people building the web in Davao. Its palette is rooted in Davao's foliage and warm paper rather than generic software grays: deep canopy green anchors banners and primary actions, warm paper-green softens long-form reading, and durian gold appears sparingly for high-intent calls to action on green surfaces. Every surface balances editorial calm with practical legibility so developers, organizers, and researchers can scan findings, inspect exact denominators, and download open aggregate tables without distraction.

The system adapts cleanly across three visitor modes without splitting its visual identity. Survey intake is direct and forgiving; published edition reports prioritize sustained reading with generous vertical rhythm, tabular numerals, and dual chart-and-table presentation; open-data pages emphasize scannable checksums, version controls, and verifiable downloads. Decorative bloat—floating card shadows, synthetic hero metrics, eyebrow kickers, and ungrounded gradients—is deliberately refused so real participant counts carry the page.

**Key Characteristics:**
- Rooted in Davao botanical hues: Deep Canopy Green, Sunlit Leaf Green, Durian Gold, and Warm Paper-Green in light mode; deep forest surfaces with luminous leaf accents in dark mode.
- Flat-by-default structural clarity using hairline borders and subtle tonal shifts rather than drop shadows.
- Self-hosted variable typography pairing geometric heading clarity with an understated, high-legibility body sans.
- Honest data presentation: tabular numerals, inline denominators, accessible semantic tables beside every chart, and calm disclosure states for withheld cells.

## Colors

A botanical green-neutral palette built in perceptual OKLCH so light and dark surfaces stay cohesive without muddy grays, accented by a single warm durian gold reserved for key actions on green grounds.

### Primary
- **Deep Canopy Green** (`deep-canopy`): Anchors editorial report banners, archive headers, primary light-mode buttons, and active navigation states. Paired with Paper-Green text for crisp contrast.
- **Sunlit Leaf Green** (`sunlit-leaf`): Owns the open-survey landing hero surface where the rays lockup sits, carrying warm daytime energy while preserving legibility for light hero text.
- **Canopy Ring Green** (`canopy-ring`): Drives keyboard focus outlines and primary single-series horizontal data bars in light mode.
- **Night Leaf Green** (`night-leaf`): Takes over primary interactive actions and single-series data bars in dark mode against deep forest surfaces.

### Secondary
- **Durian Gold** (`durian-gold`): Reserved exclusively for primary CTAs on green hero/banner regions, text selection highlights, and clearly marked dev-only synthetic preview notices. Always paired with Forest Ink text.

### Neutral
- **Warm Paper-Green** (`paper-green`): Primary reading canvas in light mode; subtle green-yellow warmth reduces glare across long-form reports.
- **Pure Surface White** (`surface-white`): Crisp ground for elevated light-mode panels, semantic data tables, and form containers.
- **Pale Foliage Tint** (`pale-foliage`): Soft tonal band for caveat strips, table headers, horizontal bar tracks, and secondary controls.
- **Forest Ink** (`forest-ink`): Primary text ink in light mode, tinted subtly toward forest green for visual harmony.
- **Muted Moss** (`muted-moss`): Secondary prose, question denominators, captions, and inactive metadata labels in light mode.
- **Hairline Sage** (`hairline-sage`) & **Input Sage** (`input-sage`): Structural 1px dividers and form input borders in light mode.
- **Night Canopy** (`night-canopy`), **Night Tint** (`night-tint`), **Night Ink** (`night-ink`), and **Night Moss** (`night-moss`): Full dark-mode surface hierarchy maintaining readable contrast without pure black harshness.
- **Signal Crimson** (`signal-crimson`): Reserved strictly for validation errors and submission failure feedback.

### Named Rules
**The Earned Gold Rule.** Durian Gold appears only on high-priority actions over green grounds, text selection, or explicit non-production preview notices—never as decorative fill on routine cards or body icons.

**The Tinted Neutral Rule.** Grays and borders stay subtly anchored to the forest-green hue (~131–150° in OKLCH); never introduce cold blue-gray Tailwind defaults onto the page.

## Typography

**Display Font:** Alan Sans Variable (fallback: `ui-sans-serif, system-ui, sans-serif`)
**Body Font:** Vend Sans Variable (fallback: `ui-sans-serif, system-ui, sans-serif`)
**Mono Font:** System monospace (reserved strictly for file paths, SHA-256 checksums, schema hashes, export commits, and citation snippets)

**Character:** Alan Sans Variable brings clean, balanced editorial authority to report titles and chapter headings, while Vend Sans Variable stays calm and legible across 65ch prose blocks, dense survey options, and multi-column data tables. Both families are self-hosted via Fontsource variable packages with Latin woff2 preloading and zero third-party font requests.

### Hierarchy
- **Display** (600, 3rem desktop / 1.875rem mobile, 1.08 line-height, -0.025em tracking): Report hero `h1` and primary page titles; balanced line wrapping prevents orphan words.
- **Headline** (600, 1.875rem desktop / 1.5rem mobile, 1.2 line-height, -0.02em tracking): Major report chapter `h2` headings with generous top separation and scroll margin for anchored wayfinding.
- **Title** (600, 1.25rem, 1.3 line-height, -0.015em tracking): Individual data question `h3` headings and card titles.
- **Body** (400, 1rem, 1.625 line-height): Narrative paragraphs, survey descriptions, and methodology prose constrained to a comfortable 65ch reading measure.
- **Label** (500, 0.875rem, 1.4 line-height): Controls, buttons, navigation links, table column headers, and inline metadata rows.

### Named Rules
**The No-Eyebrow Rule.** Never place a small uppercase kicker or eyebrow label above a heading. Let the heading speak first; place dates, edition numbers, and denominators cleanly beneath it.

**The Tabular Data Rule.** Every count, percentage, denominator, byte size, date, version tag, and table cell uses tabular numerals so figures align vertically for scanning.

**The Literal Monospace Rule.** Use monospace strictly for machine identifiers—hashes, filenames, URLs, and commit SHAs—never as decorative styling for labels or subtitles.

## Layout

Page width matches reading and operational intent rather than forcing every screen into one container:
- **Survey landing and intake (`/`, `/survey`)**: Centered single column (`768px` max width, `16px` horizontal padding) so form choices and explanations stay focused.
- **Edition archive (`/editions`)**: Centered reading list (`896px` max width, `16px`–`24px` horizontal padding).
- **Open data and checksums (`/{year}/data`)**: Wide utility canvas (`1024px` max width) to accommodate SHA-256 verification tables without cramped wrapping.
- **Editorial report (`/{year}`)**: Two-column desktop layout (`1152px` max width) pairing a `224px` sticky left table of contents (`56px` column gap) with a `768px` reading column; collapses to a single column with a compact `<details>` jump disclosure below `1024px`.

Vertical rhythm separates unrelated chapters generously (`48px`–`64px`) while keeping headings tightly coupled to their immediate summaries (`8px`–`12px`). Anchored headings carry `80px` scroll padding/margin so in-page TOC jumps land cleanly below sticky chrome. Wide tables scroll locally inside their container rather than causing page-level horizontal overflow.

## Elevation & Depth

Surfaces are flat by default. Depth is communicated through **tonal layering** (Paper-Green ground → Pale Foliage tinted bands → Pure Surface White panels in light mode; Night Canopy → Deep Canopy → Night Tint in dark mode) and **1px hairline borders** (`Hairline Sage` in light mode, 15% alpha `Night Ink` in dark mode). Drop shadows are omitted on resting cards and panels to keep the page grounded like printed editorial paper.

Focus elevation uses a crisp `2px` outline (`Canopy Ring Green`, `2px` offset) globally and a soft `3px` focus ring on interactive form controls so keyboard navigation is unmistakable in both light and dark modes.

### Named Rules
**The Single-Boundary Rule.** Declare container separation once—either a 1px hairline border or a subtle tonal background shift. Never stack wide drop shadows underneath 1px bordered cards.

**The Flat-Paper Rule.** Cards, data tables, and callout strips sit flat at rest; never lift containers with dramatic hover shadows or nested card-inside-card frames.

## Shapes

Corners stay restrained and geometric, derived from a single `8px` base radius:
- **Small controls and compact badges**: Gently eased corners (`4.8px`–`6.4px` radius).
- **Buttons and text inputs**: Standard crisp radius (`8px`).
- **Editorial panels, data tables, and survey section cards**: Softened container corners (`11.2px` radius).
- **Status markers and scrollbar thumbs**: Full pill geometry (`9999px` radius) reserved strictly for tiny indicators and progress bars—never full-pill primary buttons.

Borders remain `1px solid` across all panels and inputs, with `1px dashed` tracks reserved specifically for withheld small-cell data bars so privacy masking is legible without relying on color alone.

## Components

Every component favors calm clarity, obvious interactive affordances, and complete state coverage (default, hover, focus-visible, active, disabled, loading, error).

### Buttons
Quietly tactile controls with `150ms` color transitions and a subtle `1px` downward press on active clicks.
- **Shape:** Standard rounded rectangle (`8px` radius); `44px` height on primary page CTAs, `32px`–`40px` on compact inline controls.
- **Primary (`button-primary`):** Deep Canopy Green fill with Warm Paper-Green text; softens to 80% opacity on hover.
- **Hero / Banner CTA (`button-brand`):** Durian Gold fill with Forest Ink text; used exclusively on green hero and banner surfaces where a green primary button would blend in.
- **Outline & Ghost (`button-outline`):** Hairline Sage border over page ground; fills with Pale Foliage on hover.
- **Focus:** `3px` Canopy Ring halo at 50% opacity plus matching border shift.

### Cards / Containers
Restrained containers that group data tables, forms, or notices without competing with the typography inside them.
- **Corner Style:** Softened container corners (`11.2px` radius).
- **Background:** Pure Surface White in light mode, Deep Canopy Green in dark mode.
- **Shadow Strategy:** Flat at rest; relies on a `1px` hairline border or `1px` subtle ring.
- **Internal Padding:** `16px`–`20px` depending on density.

### Inputs / Fields
Clean, high-contrast form fields built for both multi-step survey collection and inline 2027 notification signups.
- **Style:** `1px` Input Sage border, transparent or Pure Surface White background, `8px` radius, `40px` height (`32px` in compact toolbars), `16px` base text on mobile to prevent iOS zoom.
- **Focus:** Canopy Ring border shift with `3px` ring halo.
- **Error / Disabled:** Signal Crimson border and tinted error halo on invalid input; `50%` opacity with muted background when disabled.

### Navigation
Clear orientation without heavy chrome.
- **Editorial Banner (`nav-banner`):** Full-bleed Deep Canopy Green band holding the State of Davao Web wordmark, concise links to the archive or open data, and the light/dark theme toggle.
- **Report Table of Contents:** Sticky `224px` left rail on desktop with a subtle `2px` primary left indicator on the active chapter (`aria-current="location"`); collapses to a bordered `<details>` disclosure on mobile.

### Data Question & Accessible Table
The signature component of the report surface, pairing restrained visual scanning with screen-reader-first precision.
- **Header:** Question `h3` title, inline `#anchor` copy-link and plain-text **Copy citation** actions (with `aria-live` confirmation), plain-language participant summary, and explicit denominator line (`N respondents asked`, plus mid-field cohort or coarsening notes when applicable).
- **Dual View:** Clean single-series horizontal bars (`aria-hidden="true"`, filled with Canopy Ring / Night Leaf over Pale Foliage / Night Tint tracks, inline counts and shares printed directly beside every bar) paired with a toggleable canonical semantic `<table>` (`<caption>`, `<th scope="col">`, `<th scope="row">`).
- **Disclosure States:** Suppressed rows render a dashed empty track and the single label `Withheld` (never leaking zero vs. below-threshold vs. complementary-suppressed counts). Fully withheld questions render a calm locked notice explaining small-cell protection (`k = 5`).

## Do's and Don'ts

### Do:
- **Do** preserve OKLCH tokens from `frontend/src/index.css` as the single source of truth for active survey surfaces, and keep frozen edition report overrides isolated inside `frontend/src/report/report.css` under `[data-report-edition="2026"]`.
- **Do** pair every reported chart with its denominator (`count` of `asked`) and an accessible semantic `<table>`.
- **Do** use Durian Gold (`durian-gold`) for primary CTAs placed on Deep Canopy or Sunlit Leaf green surfaces.
- **Do** constrain long-form report prose to 65ch (`max-w-prose`) and apply tabular numerals to all counts, shares, dates, and tables.
- **Do** label suppressed aggregate cells uniformly as `Withheld` so complementary suppression never leaks whether a cell is zero or below `k`.
- **Do** respect `prefers-reduced-motion: reduce` on smooth scrolling and micro-transitions.

### Don't:
- **Don't** place eyebrow kickers or decorative section numbers (`01 / 02 / 03`) above headings.
- **Don't** build hero-metric KPI card grids, sparklines, or progress rings in place of grounded participant counts and editorial context.
- **Don't** nest cards inside cards, combine 1px borders with wide drop shadows, or use thick colored left borders on callouts.
- **Don't** use gradient text, decorative glass blur, or monospace fonts outside literal code, paths, hashes, and URLs.
- **Don't** add decorative arrows to buttons or links whose action is already clear.
- **Don't** rely on hover-only tooltips for data values or color alone to distinguish withheld rows from zero counts.
