import { ArrowDown, ArrowRight, ArrowUp, ChevronLeft, ChevronRight } from 'lucide-react'
import { useLayoutEffect, useRef } from 'react'
import type {
  LaporanRetribusiListParams as Params,
  LaporanRetribusi as Report,
} from '../../lib/api/laporan-retribusi'
import { formatDate } from '../../lib/utils'
import { Button, Check, Notice } from '../sisretda'
import { Actions, type ReportActions } from './ReportDetail'
import { rupiah, sortLabels, tabs } from './register'

type Props = {
  rows: Report[]
  total: number
  params: Params
  change: (update: Params) => void
  selected: Report[]
  select: (ids: number[]) => void
  actions: ReportActions
  detail: (row: Report, button: HTMLElement) => void
  returnId?: number
}
export function ReportTable({
  rows,
  total,
  params,
  change,
  selected,
  select,
  actions,
  detail,
  returnId,
}: Props) {
  const { sortBy = 'tanggalSetor', sortOrder = 'desc', page = 1, limit = 10 } = params
  const bulk = actions.admin && params.status === 'submitted'
  const eligible = rows.filter((r) => r.status === 'submitted')
  const all = eligible.length > 0 && eligible.length === selected.length
  const ids = selected.map((r) => r.id)
  const reverse = () => change({ sortOrder: sortOrder === 'asc' ? 'desc' : 'asc' })
  const date = (r: Report) => formatDate(r.tanggalSetor.slice(0, 10), 'd MMM yyyy')
  const bar = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => {
    bar.current?.toggleAttribute('inert', !selected.length)
  }, [selected.length])
  return (
    <>
      <div className="sd-row lr-order">
        <span>
          {(page - 1) * limit + 1}–{(page - 1) * limit + rows.length} dari {total} laporan
        </span>
        <div className="sd-group">
          <select
            name="urutan"
            aria-label="Urutkan menurut"
            value={sortBy}
            onChange={(e) => change({ sortBy: e.target.value as Params['sortBy'] })}
          >
            {Object.entries(sortLabels).map(([v, t]) => (
              <option value={v} key={v}>
                {t}
              </option>
            ))}
          </select>
          <Button
            tone="quiet"
            onClick={reverse}
            aria-label={
              sortOrder === 'asc' ? 'Urutan naik, ubah ke turun' : 'Urutan turun, ubah ke naik'
            }
          >
            {sortOrder === 'asc' ? <ArrowUp /> : <ArrowDown />}
          </Button>
        </div>
      </div>
      <table className="sd-table" aria-label="Daftar laporan retribusi">
        <thead>
          <tr>
            {bulk && (
              <th className="lr-select" scope="col">
                <Check
                  label="Pilih semua laporan di halaman ini"
                  value={all || (!selected.length ? false : 'mixed')}
                  onChange={() => select(all ? [] : eligible.map((r) => r.id))}
                />
                <span className="lr-mobile">Pilih semua</span>
              </th>
            )}
            <th scope="col">Jenis dan nomor laporan</th>
            <th scope="col" className="lr-opd">
              OPD
            </th>
            <th scope="col" className="lr-date">
              Tanggal setor
            </th>
            <th scope="col" className="lr-money">
              Nominal
            </th>
            <th scope="col" className="lr-go">
              Tindakan
            </th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => {
            const checked = ids.includes(r.id)
            return (
              <tr key={r.id} data-selected={checked} data-return={returnId === r.id}>
                {bulk && (
                  <td className="lr-select">
                    {r.status === 'submitted' && (
                      <Check
                        label={`Pilih ${r.nomorLaporan}`}
                        value={checked}
                        onChange={() =>
                          select(checked ? ids.filter((id) => id !== r.id) : [...ids, r.id])
                        }
                      />
                    )}
                  </td>
                )}
                <td className="lr-name">
                  <b>{r.jenisRetribusiNama}</b>
                  <small>{r.nomorLaporan}</small>
                  <small className="lr-compact">
                    {r.opdNama}
                    <span className="lr-mobile"> · {date(r)}</span>
                  </small>
                  {r.status === 'rejected' && (
                    <Notice error>
                      <b>Alasan penolakan</b>
                      <p>{r.rejectionReason || 'Alasan tidak tersedia.'}</p>
                    </Notice>
                  )}
                  {r.status === 'submitted' && !actions.admin && (
                    <small className="submitted">Menunggu pemeriksaan admin</small>
                  )}
                </td>
                <td className="lr-opd">{r.opdNama}</td>
                <td className="lr-date">{date(r)}</td>
                <td className="lr-money">{rupiah([r])}</td>
                <td className="lr-go">
                  <div className="sd-group">
                    <Button
                      tone="quiet"
                      id={`report-open-${r.id}`}
                      onClick={(e) => detail(r, e.currentTarget)}
                      aria-label={`${bulk ? 'Periksa' : 'Detail'} ${r.nomorLaporan}`}
                    >
                      {bulk ? 'Periksa' : 'Detail'}
                      <ArrowRight />
                    </Button>
                    <Actions r={r} actions={actions} />
                  </div>
                </td>
              </tr>
            )
          })}
        </tbody>
      </table>
      <div className="sd-row lr-pagination">
        <label>
          Per halaman
          <select
            value={limit}
            name="limit"
            onChange={(e) => change({ limit: Number(e.target.value) })}
          >
            {[10, 25, 50].map((n) => (
              <option key={n}>{n}</option>
            ))}
          </select>
        </label>
        <div className="sd-group">
          <Button
            aria-label="Halaman sebelumnya"
            disabled={page <= 1}
            onClick={() => change({ page: page - 1 })}
          >
            <ChevronLeft />
          </Button>
          {page} / {Math.ceil(total / limit)}
          <Button
            aria-label="Halaman berikutnya"
            disabled={page * limit >= total}
            onClick={() => change({ page: page + 1 })}
          >
            <ChevronRight />
          </Button>
        </div>
      </div>
      {bulk && (
        <div
          className="lr-bulk"
          ref={bar}
          data-on={!!selected.length}
          role="region"
          aria-label="Pilihan halaman ini"
        >
          <div aria-live="polite">
            <b>{selected.length} dipilih</b> {rupiah(selected)}
          </div>
          <div className="sd-group">
            <Button
              tone="quiet"
              onClick={() => {
                select([])
                document.querySelector<HTMLButtonElement>('.lr-select button')?.focus()
              }}
            >
              Batal
            </Button>
            <Button tone="danger" onClick={() => actions.decide('reject', selected)}>
              Tolak
            </Button>
            <Button tone="primary" onClick={() => actions.decide('verify', selected)}>
              Setujui {selected.length}
            </Button>
          </div>
        </div>
      )}
    </>
  )
}

export function StatusTabs({
  active,
  count,
  choose,
}: {
  active: string
  count?: number
  choose: (id: string) => void
}) {
  const list = useRef<HTMLDivElement>(null)
  const line = useRef<HTMLSpanElement>(null)
  const last = useRef(active)
  useLayoutEffect(() => {
    const current = list.current!.querySelector<HTMLElement>('[aria-selected=true]')!
    const marker = line.current!
    const move = (snap: boolean) => {
      if (snap) marker.style.transition = 'none'
      marker.style.transform = `translateX(${current.offsetLeft}px) scaleX(${current.offsetWidth / 100})`
      if (snap) {
        void marker.offsetWidth
        marker.style.removeProperty('transition')
      }
    }
    move(last.current === active && !marker.getAnimations().length)
    last.current = active
    const observer = new ResizeObserver(() => {
      move(marker.getAnimations().length === 0)
    })
    observer.observe(list.current!)
    observer.observe(current)
    return () => observer.disconnect()
  }, [active, count])
  return (
    <div
      ref={list}
      className="lr-tabs"
      role="tablist"
      aria-label="Status laporan"
      onKeyDown={(e) => {
        const i = tabs.findIndex((t) => t.id === active)
        const index = (
          { Home: 0, End: 3, ArrowLeft: (i + 3) % 4, ArrowRight: (i + 1) % 4 } as Record<
            string,
            number
          >
        )[e.key]
        if (index === undefined) return
        e.preventDefault()
        list.current?.querySelectorAll('button')[index].focus()
        choose(tabs[index].id)
      }}
    >
      {tabs.map((t) => (
        <button
          key={t.id}
          type="button"
          role="tab"
          aria-selected={active === t.id}
          tabIndex={active === t.id ? 0 : -1}
          aria-controls="lr-panel"
          id={`lr-${t.id}`}
          onClick={() => choose(t.id)}
        >
          {t.label}
          {active === t.id && count != null && <span>{count}</span>}
        </button>
      ))}
      <span aria-hidden="true" className="lr-track">
        <span ref={line} className="lr-marker" />
      </span>
    </div>
  )
}
