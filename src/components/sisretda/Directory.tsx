import { Link } from 'react-router-dom'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useEffect, useState, type ReactNode } from 'react'
import { Plus } from 'lucide-react'
import { Button, Field, Layer, Notice } from './index'
import { Readout } from './Workspace'
import { useAuth } from '../../lib/auth/useAuth'

export type Filters = {
  page: number
  search: string
  isActive: 'true' | 'false' | 'all'
  sortBy: string
  sortOrder: 'asc' | 'desc'
}
const initial: Filters = { page: 1, search: '', isActive: 'all', sortBy: 'kode', sortOrder: 'asc' }
export function Directory<T extends { id: number }>({
  path,
  title,
  label,
  load,
  remove,
  columns,
  describe,
  code,
}: {
  path: string
  title: string
  label: string
  load: (
    filters: Filters
  ) => Promise<{ data: T[]; pagination: { total: number; totalPages: number } }>
  remove: (r: T) => Promise<unknown>
  columns: { label: string; sort?: string; cell: (r: T) => ReactNode }[]
  describe: (r: T) => string
  code?: (r: T) => string
}) {
  const client = useQueryClient()
  const admin = useAuth().user?.role === 'admin'
  const [filters, set] = useState(initial)
  const [chosen, choose] = useState<T>()
  const [message, notify] = useState('')
  const key = `${path}-list`
  const query = useQuery({ queryKey: [key, filters], queryFn: () => load(filters), retry: false })
  const total = query.data?.pagination.total
  const last = Math.max(1, query.data?.pagination.totalPages ?? 1)
  useEffect(() => {
    if (total !== undefined && filters.page > last) set((prev) => ({ ...prev, page: last }))
  }, [total, last, filters.page])
  const deletion = useMutation({
    mutationFn: remove,
    onSuccess: (_, row) => {
      notify(`${describe(row)} dihapus.`)
      choose(undefined)
      client.invalidateQueries({ queryKey: [key] })
      client.invalidateQueries({ queryKey: [`${key}-all`] })
    },
  })
  function change(p: Partial<Filters>) {
    notify('')
    set((prev) => ({ ...prev, page: 1, ...p }))
  }
  const base = `/dashboard/settings/${path}`
  const filtered = !!filters.search || filters.isActive !== 'all'
  return (
    <section className="work-sheet work-stack">
      <div className="sd-row">
        <h2>{title}</h2>
        {admin && (
          <Link className="sd-btn primary" to={`${base}/create`}>
            <Plus />
            Tambah {label}
          </Link>
        )}
      </div>
      <div className="sd-row">
        <div className="sd-group">
          <Field label={`Cari ${label}`}>
            <input
              type="search"
              placeholder="Kode atau nama"
              value={filters.search}
              onChange={(e) => change({ search: e.target.value })}
            />
          </Field>
          {code && (
            <Field label="Status">
              <select
                value={filters.isActive}
                onChange={(e) => change({ isActive: e.target.value as Filters['isActive'] })}
              >
                <option value="all">Semua</option>
                <option value="true">Aktif</option>
                <option value="false">Tidak aktif</option>
              </select>
            </Field>
          )}
          {filtered && (
            <Button tone="quiet" onClick={() => change(initial)}>
              Hapus filter
            </Button>
          )}
        </div>
        <span role="status">{total !== undefined && !query.isError && `${total} data`}</span>
      </div>
      {message && <Notice>{message}</Notice>}
      <Readout
        query={query}
        empty={!total && (filtered ? 'Tidak ada hasil yang cocok.' : `Belum ada data ${label}.`)}
      >
        <div className="work-scroll directory">
          <table>
            <thead>
              <tr>
                {columns.map((c) => (
                  <th
                    key={c.label}
                    aria-sort={
                      c.sort === filters.sortBy
                        ? filters.sortOrder === 'asc'
                          ? 'ascending'
                          : 'descending'
                        : undefined
                    }
                  >
                    {c.sort ? (
                      <button
                        type="button"
                        onClick={() =>
                          change({
                            sortBy: c.sort,
                            sortOrder:
                              filters.sortBy === c.sort && filters.sortOrder === 'asc'
                                ? 'desc'
                                : 'asc',
                          })
                        }
                      >
                        {c.label}{' '}
                        {c.sort === filters.sortBy
                          ? filters.sortOrder === 'asc'
                            ? '↑'
                            : '↓'
                          : '↕'}
                      </button>
                    ) : (
                      c.label
                    )}
                  </th>
                ))}
                {admin && <th className="text-right">Aksi</th>}
              </tr>
            </thead>
            <tbody>
              {query.data?.data.map((row) => (
                <tr key={row.id}>
                  {columns.map((c) => (
                    <td key={c.label} data-label={c.label}>
                      {c.cell(row)}
                    </td>
                  ))}
                  {admin && (
                    <td>
                      <div className="sd-group">
                        {code && (
                          <Link
                            className="sd-btn quiet"
                            aria-label={`Edit ${describe(row)}`}
                            to={`${base}/edit/${encodeURIComponent(code(row))}`}
                          >
                            Edit
                          </Link>
                        )}
                        <Button
                          tone="danger"
                          aria-label={`Hapus ${describe(row)}`}
                          onClick={() => {
                            deletion.reset()
                            choose(row)
                          }}
                        >
                          Hapus
                        </Button>
                      </div>
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {last > 1 && (
          <div className="sd-row">
            <Button
              disabled={filters.page === 1}
              onClick={() => change({ page: filters.page - 1 })}
            >
              Sebelumnya
            </Button>
            <Field label="Halaman">
              <select value={filters.page} onChange={(e) => change({ page: +e.target.value })}>
                {Array.from({ length: last }, (_, i) => (
                  <option key={i} value={i + 1}>
                    {i + 1} dari {last}
                  </option>
                ))}
              </select>
            </Field>
            <Button
              disabled={filters.page >= last}
              onClick={() => change({ page: filters.page + 1 })}
            >
              Berikutnya
            </Button>
          </div>
        )}
      </Readout>
      <Layer
        title={`Hapus ${label}?`}
        open={!!chosen}
        locked={deletion.isPending}
        onDismiss={() => choose(undefined)}
      >
        <p>{chosen && describe(chosen)}</p>
        {deletion.isError && (
          <Notice error>Gagal menghapus. Periksa apakah data masih digunakan.</Notice>
        )}
        <div className="sd-group">
          <Button disabled={deletion.isPending} onClick={() => choose(undefined)}>
            Batal
          </Button>
          <Button
            tone="destructive"
            disabled={deletion.isPending}
            onClick={() => chosen && deletion.mutate(chosen)}
          >
            Hapus
          </Button>
        </div>
      </Layer>
    </section>
  )
}
