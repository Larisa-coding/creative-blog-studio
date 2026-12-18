import { haptic } from '@/utils/haptics'
import { cx } from '@/utils/helpers'

type FilePickProps = {
  label: string
  accept: string
  multiple?: boolean
  tone?: 'acid' | 'ghost'
  className?: string
  onFiles: (files: File[]) => void
}

export const FilePick = ({ label, accept, multiple = false, tone = 'acid', className, onFiles }: FilePickProps) => (
  <label
    className={cx(
      'relative inline-flex min-h-12 cursor-pointer items-center justify-center px-4 py-3 text-sm font-semibold',
      tone === 'acid' && 'bg-acid text-ink',
      tone === 'ghost' && 'text-paper ring-1 ring-line',
      className,
    )}
    onPointerDown={() => haptic('light')}
  >
    {label}
    <input
      className="absolute inset-0 z-10 cursor-pointer opacity-0"
      type="file"
      accept={accept}
      multiple={multiple}
      aria-label={label}
      onChange={(event) => {
        const files = event.target.files ? [...event.target.files] : []
        event.target.value = ''
        if (!files.length) return
        haptic('success')
        onFiles(files)
      }}
    />
  </label>
)
