import type { ReactNode } from 'react'
import { moneyText } from '../../lib/revenue'
import { Feedback } from './index'
import './workspace.css'

export function Heading({
  title,
  note,
  children,
}: {
  title: string
  note?: ReactNode
  children?: ReactNode
}) {
  return (
    <header className="sd-row work-heading">
      <div>
        <h1>{title}</h1>
        {note && <p>{note}</p>}
      </div>
      {children}
    </header>
  )
}
export function Choices<T extends string>({
  label,
  options,
  value,
  select,
}: {
  label: string
  options: readonly { id: T; label: string }[]
  value: T
  select: (value: T) => void
}) {
  return (
    <div
      role="group"
      aria-label={label}
      className="work-switch"
      style={{ gridTemplateColumns: `repeat(${options.length},minmax(0,1fr))` }}
    >
      {options.map((o) => (
        <button key={o.id} type="button" aria-pressed={o.id === value} onClick={() => select(o.id)}>
          {o.label}
        </button>
      ))}
      <span
        aria-hidden
        style={{
          width: `${100 / options.length}%`,
          transform: `translateX(${100 * options.findIndex((o) => o.id === value)}%)`,
        }}
      />
    </div>
  )
}
export function Readout({
  query,
  empty,
  children,
}: {
  query: { isPending: boolean; isError: boolean; refetch: () => unknown }
  empty?: string | false
  children: ReactNode
}) {
  if (query.isError)
    return (
      <Feedback kind="error" retry={() => query.refetch()}>
        Data gagal dimuat.
      </Feedback>
    )
  if (query.isPending) return <Feedback kind="loading">Memuat data…</Feedback>
  if (empty) return <Feedback kind="empty">{empty}</Feedback>
  return <>{children}</>
}
export function Totals({ items }: { items: [string, ReactNode, ReactNode?][] }) {
  return (
    <dl className="work-totals">
      {items.map(([key, value, caption]) => (
        <div key={key}>
          <dt>{key}</dt>
          <dd>
            {value}
            {caption && <small>{caption}</small>}
          </dd>
        </div>
      ))}
    </dl>
  )
}
export const amount = (n: number | string) => `Rp${moneyText(n).replace(/,00$/, '')}`
