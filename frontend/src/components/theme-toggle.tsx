import { Monitor, Moon, Sun } from 'lucide-react'

import { Button } from '@/components/ui/button'
import { useTheme } from '@/hooks/use-theme'
import { THEMES, type Theme } from '@/lib/theme'
import { cn } from '@/lib/utils'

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

/** Cycles light -> dark -> system. A menu would be more chrome than one
 *  control in the corner of a survey deserves. */
export function ThemeToggle({ onDark = false }: { onDark?: boolean }) {
  const { theme, setTheme } = useTheme()
  const Icon = ICONS[theme]
  const next = THEMES[(THEMES.indexOf(theme) + 1) % THEMES.length]

  return (
    <Button
      type="button"
      variant="ghost"
      size="icon"
      className={cn(
        'size-9',
        onDark &&
          'text-banner-foreground/80 hover:bg-banner-foreground/10 hover:text-banner-foreground dark:hover:bg-banner-foreground/10',
      )}
      onClick={() => setTheme(next)}
      title={`Theme: ${LABELS[theme]}`}
      aria-label={`Theme: ${LABELS[theme]}. Switch to ${LABELS[next].toLowerCase()}.`}
    >
      <Icon aria-hidden="true" />
    </Button>
  )
}
