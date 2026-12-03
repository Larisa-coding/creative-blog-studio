import type { ButtonHTMLAttributes, ReactNode } from 'react'
import { cx } from '@/utils/helpers'

type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  tone?: 'signal' | 'paper' | 'ghost' | 'ink'
}

export const Button = ({ tone = 'signal', className, type = 'button', ...props }: ButtonProps) => (
  <button
    type={type}
    className={cx(
      'inline-flex items-center justify-center gap-2 px-4 py-3 text-left text-sm font-semibold tracking-tight transition disabled:cursor-not-allowed disabled:opacity-40',
      tone === 'signal' && 'bg-signal text-ink hover:bg-acid',
      tone === 'paper' && 'bg-paper text-ink hover:bg-paper-dim',
      tone === 'ink' && 'bg-ink text-paper hover:bg-panel',
      tone === 'ghost' && 'bg-transparent text-paper ring-1 ring-line hover:bg-panel',
      className,
    )}
    {...props}
  />
)

export const FieldLabel = ({ children }: { children: ReactNode }) => (
  <span className="font-mono text-[11px] tracking-[0.16em] text-muted uppercase">{children}</span>
)

export const TextInput = ({
  className,
  ...props
}: React.InputHTMLAttributes<HTMLInputElement>) => (
  <input
    className={cx(
      'w-full border border-line bg-ink px-3 py-2 text-sm text-paper outline-none placeholder:text-muted',
      className,
    )}
    {...props}
  />
)

export const TextArea = ({
  className,
  ...props
}: React.TextareaHTMLAttributes<HTMLTextAreaElement>) => (
  <textarea
    className={cx(
      'w-full border border-line bg-ink px-3 py-2 text-sm text-paper outline-none placeholder:text-muted',
      className,
    )}
    {...props}
  />
)
