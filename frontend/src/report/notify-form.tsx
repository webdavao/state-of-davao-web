import { useId, useRef, useState, type FormEvent } from 'react'
import { CheckCircle2 } from 'lucide-react'

import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { REPORTS } from '@/content/site'
import { useNotifySignup } from '@/hooks/use-results'
import { cn } from '@/lib/utils'

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

interface NotifyFormProps {
  edition?: string
  className?: string
  heading?: string
  body?: string
  /** Optional override for Storybook or isolated unit states. */
  onSubmitOverride?: (payload: { email: string; edition: string; hp: string }) => Promise<void>
  initialState?: 'idle' | 'success' | 'error'
  initialErrorMessage?: string
}

export function NotifyForm({
  edition = '2027',
  className,
  heading = REPORTS.notify.heading,
  body = REPORTS.notify.body,
  onSubmitOverride,
  initialState = 'idle',
  initialErrorMessage = '',
}: NotifyFormProps) {
  const emailId = useId()
  const hpId = useId()
  const consentId = useId()
  const errorId = useId()
  const honeypotRef = useRef<HTMLInputElement>(null)
  const notifyMutation = useNotifySignup()

  const [email, setEmail] = useState('')
  const [status, setStatus] = useState<'idle' | 'pending' | 'success' | 'error'>(initialState)
  const [errorMessage, setErrorMessage] = useState(initialErrorMessage)

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const trimmed = email.trim()
    if (!EMAIL_RE.test(trimmed)) {
      setStatus('error')
      setErrorMessage(REPORTS.notify.invalidEmail)
      return
    }

    const hp = honeypotRef.current?.value ?? ''
    setStatus('pending')
    setErrorMessage('')

    try {
      if (onSubmitOverride) {
        await onSubmitOverride({ email: trimmed, edition, hp })
      } else {
        await notifyMutation.mutateAsync({ email: trimmed, edition, hp })
      }
      setStatus('success')
      setEmail('')
    } catch (error) {
      setStatus('error')
      setErrorMessage(
        error instanceof Error && error.message
          ? error.message
          : 'Could not save your email right now. Please try again.',
      )
    }
  }

  return (
    <section
      aria-labelledby={`${emailId}-heading`}
      className={cn('rounded-xl border border-border bg-card p-6', className)}
    >
      <div className="grid max-w-xl gap-2">
        <h2
          id={`${emailId}-heading`}
          className="font-heading text-xl font-semibold tracking-[-0.015em] text-foreground"
        >
          {heading}
        </h2>
        <p className="text-sm leading-relaxed text-muted-foreground">{body}</p>
      </div>

      {status === 'success' ? (
        <div
          role="status"
          aria-live="polite"
          className="mt-5 flex items-start gap-2.5 rounded-lg bg-secondary px-4 py-3 text-sm text-secondary-foreground"
        >
          <CheckCircle2 aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-primary" />
          <p>{REPORTS.notify.success}</p>
        </div>
      ) : (
        <form onSubmit={handleSubmit} noValidate className="relative mt-5 grid max-w-xl gap-3">
          {/* Off-screen honeypot mirroring Honeypot */}
          <div aria-hidden="true" className="absolute top-0 -left-[9999px] w-px overflow-hidden">
            <label htmlFor={hpId}>Website</label>
            <input
              id={hpId}
              name="website"
              type="text"
              ref={honeypotRef}
              tabIndex={-1}
              autoComplete="off"
              defaultValue=""
            />
          </div>

          <div className="grid gap-1.5">
            <Label htmlFor={emailId}>{REPORTS.notify.label}</Label>
            <div className="flex flex-col gap-2.5 sm:flex-row">
              <Input
                id={emailId}
                type="email"
                autoComplete="email"
                inputMode="email"
                placeholder={REPORTS.notify.placeholder}
                value={email}
                onChange={(event) => {
                  setEmail(event.target.value)
                  if (status === 'error') {
                    setStatus('idle')
                    setErrorMessage('')
                  }
                }}
                disabled={status === 'pending'}
                aria-invalid={status === 'error' ? true : undefined}
                aria-describedby={status === 'error' ? `${consentId} ${errorId}` : consentId}
                className="h-10 flex-1"
              />
              <Button
                type="submit"
                disabled={status === 'pending'}
                className="h-10 shrink-0 px-5"
              >
                {status === 'pending' ? REPORTS.notify.submitting : REPORTS.notify.submit}
              </Button>
            </div>
          </div>

          {status === 'error' && errorMessage && (
            <p id={errorId} role="alert" className="text-sm text-destructive">
              {errorMessage}
            </p>
          )}

          <p id={consentId} className="text-xs leading-relaxed text-muted-foreground">
            {REPORTS.notify.consent}
          </p>
        </form>
      )}
    </section>
  )
}
