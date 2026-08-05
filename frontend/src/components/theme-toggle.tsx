import { Monitor, Moon, Sun } from 'lucide-react'

import { Button } from '@/components/ui/button'
import { useTheme } from '@/hooks/use-theme'
import { THEMES, type Theme } from '@/lib/theme'

const ICONS: Record<Theme, typeof Sun> = {
  light: Sun,
  dark: Moon,
  system: Monitor,
}

const LABELS: Record<Theme, string> = {
  light: 'Light',
  dark: 'Dark',
  system: 'System',
}

/**
 * Cycles light -> dark -> system.
 *
 * A three-item cycle rather than a menu: it is one control in the corner of a
 * survey, and a dropdown would be more chrome than the choice deserves. The
 * label is announced in full so the cycle is not a guessing game for anyone
 * who cannot see the icon change.
 */
export function ThemeToggle() {
  const { theme, setTheme } = useTheme()
  const Icon = ICONS[theme]
  const next = THEMES[(THEMES.indexOf(theme) + 1) % THEMES.length]

  return (
    <Button
      type="button"
      variant="ghost"
      size="icon"
      className="size-9"
      onClick={() => setTheme(next)}
      title={`Theme: ${LABELS[theme]}`}
      aria-label={`Theme: ${LABELS[theme]}. Switch to ${LABELS[next].toLowerCase()}.`}
    >
      <Icon aria-hidden="true" />
    </Button>
  )
}
