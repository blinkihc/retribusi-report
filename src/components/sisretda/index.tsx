import { X, RotateCw } from 'lucide-react'
import {
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
  type ComponentProps,
  type ReactNode,
} from 'react'
import './sisretda.css'

export function Button({
  tone = 'base',
  className = '',
  ...props
}: ComponentProps<'button'> & { tone?: 'base' | 'primary' | 'quiet' | 'danger' | 'destructive' }) {
  return <button type="button" className={`sd-btn ${tone} ${className}`} {...props} />
}

export function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <label className="sd-field">
      {label}
      {children}
    </label>
  )
}

export function Notice({ children, error = false }: { children: ReactNode; error?: boolean }) {
  return (
    <div className={`sd-note ${error ? 'bad' : ''}`} role={error ? 'alert' : 'status'}>
      {children}
    </div>
  )
}

export function Feedback({
  kind,
  children,
  retry,
}: {
  kind: 'loading' | 'empty' | 'error'
  children: ReactNode
  retry?: () => void
}) {
  return (
    <div className="sd-feedback" role={kind === 'error' ? 'alert' : 'status'}>
      {kind === 'loading' && <div className="sd-lines" aria-hidden="true" />}
      {children}
      {retry && (
        <Button onClick={retry}>
          <RotateCw />
          Coba lagi
        </Button>
      )}
    </div>
  )
}

export function Check({
  label,
  value,
  onChange,
}: {
  label: string
  value: boolean | 'mixed'
  onChange: () => void
}) {
  return (
    <button
      className="sd-check"
      role="checkbox"
      type="button"
      aria-label={label}
      aria-checked={value}
      onClick={onChange}
    >
      <span className="t-check" aria-hidden="true" data-checked={value}>
        <svg
          viewBox="0 0 11 11"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.6"
          strokeLinecap="round"
        >
          <path pathLength="15" d="M1 5.52L3.92 9.17L9.17 1" />
        </svg>
      </span>
    </button>
  )
}

// Keep content mounted while the native dialog exits. Native close restores focus immediately.
export function useLayer<T>() {
  const [state, set] = useState<{ open: boolean; data?: T }>({ open: false })
  return {
    ...state,
    show: (data: T) => set({ open: true, data }),
    hide: () => set((prev) => ({ ...prev, open: false })),
  }
}

export function useInputMode() {
  const [keys, setKeys] = useState(false)
  useEffect(() => {
    const pointer = () => setKeys(false),
      keyboard = () => setKeys(true)
    document.addEventListener('keydown', keyboard, true)
    document.addEventListener('pointerdown', pointer, true)
    return () => {
      document.removeEventListener('keydown', keyboard, true)
      document.removeEventListener('pointerdown', pointer, true)
    }
  }, [])
  return keys ? 'sd-keys' : ''
}

type LayerProps = {
  open: boolean
  title: string
  kind?: 'filter' | 'detail' | 'zoom' | 'confirm'
  anchor?: HTMLElement | null
  locked?: boolean
  onDismiss: () => void
  children: ReactNode
}
export function Layer({
  open,
  title,
  kind = 'confirm',
  onDismiss,
  anchor,
  locked,
  children,
}: LayerProps) {
  const id = useId(),
    ref = useRef<HTMLDialogElement>(null)
  useLayoutEffect(() => {
    const d = ref.current!
    if (!open) {
      if (d.open) d.close()
      return
    }
    const place = () => {
      if (!anchor) return
      const box = anchor.getBoundingClientRect()
      if (kind === 'filter') {
        const width = Math.min(410, innerWidth - 32)
        const left = Math.min(Math.max(16, box.left), innerWidth - width - 16)
        d.style.setProperty('--left', `${left}px`)
        d.style.setProperty('--pivot', `${box.left + box.width / 2 - left}px`)
        d.style.setProperty(
          '--top',
          `${Math.max(12, Math.min(innerHeight - (d.offsetHeight || 484) - 14, box.bottom + 8))}px`
        )
      } else {
        const dx = box.left + box.width / 2 - innerWidth / 2
        const dy = box.top + box.height / 2 - innerHeight / 2
        d.style.setProperty(
          '--from',
          kind === 'zoom'
            ? `translate(${dx}px,${dy}px) scale(.68)`
            : `translate(5vw,${dy * 0.16}px)`
        )
      }
    }
    place()
    if (!d.open) {
      d.showModal()
      d.querySelector('h2')?.focus({ preventScroll: true })
      d.scrollTop = 0
    }
    place()
    window.addEventListener('resize', place)
    return () => window.removeEventListener('resize', place)
  }, [open, kind, anchor])
  useLayoutEffect(() => {
    const d = ref.current
    return () => {
      if (d?.open) d.close()
    }
  }, [])
  return (
    <dialog
      ref={ref}
      className={`sd-layer ${kind}`}
      aria-labelledby={id}
      onCancel={(e) => {
        e.stopPropagation()
        e.preventDefault()
        if (!locked) onDismiss()
      }}
      onClick={(e) => {
        if (e.target !== e.currentTarget || locked) return
        const box = e.currentTarget.getBoundingClientRect()
        if (
          e.clientX < box.left ||
          e.clientX > box.right ||
          e.clientY < box.top ||
          e.clientY > box.bottom
        )
          onDismiss()
      }}
    >
      <div className="sd-title">
        <h2 tabIndex={-1} id={id}>
          {title}
        </h2>
        <Button
          tone="quiet"
          aria-label={kind === 'detail' ? 'Kembali ke daftar' : 'Tutup'}
          disabled={locked}
          onClick={onDismiss}
        >
          <X />
        </Button>
      </div>
      {children}
    </dialog>
  )
}
