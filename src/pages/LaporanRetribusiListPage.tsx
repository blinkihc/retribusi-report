import { useQuery, useQueryClient } from '@tanstack/react-query'
import { Download, Plus, RotateCw, Search, SlidersHorizontal, X } from 'lucide-react'
import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { Link, useLocation, useSearchParams } from 'react-router-dom'
import DeviceDrafts from '../components/LaporanRetribusi/DeviceDrafts'
import { ReportDetail } from '../components/LaporanRetribusi/ReportDetail'
import { ReportTable, StatusTabs } from '../components/LaporanRetribusi/ReportTable'
import {
  type Action,
  allowed,
  criteria,
  decisionMessage,
  resultScope,
  rupiah,
  selectedRows,
  tabFor,
} from '../components/LaporanRetribusi/register'
import {
  Button,
  Feedback,
  Field,
  Layer,
  Notice,
  useInputMode,
  useLayer,
} from '../components/sisretda'
import { PullToRefresh } from '../components/ui/pull-to-refresh'
import { getJenisRetribusiList } from '../lib/api/jenis-retribusi'
import {
  decideReports,
  deleteLaporanRetribusi,
  downloadReport,
  getLaporanRetribusiList,
  type LaporanRetribusiListParams as Params,
  type LaporanRetribusi as Report,
  rejectLaporanRetribusi,
  submitLaporanRetribusi,
  verifyReport,
} from '../lib/api/laporan-retribusi'
import { getOPDList } from '../lib/api/opd'
import { getStoredUser } from '../lib/auth/storage'

const verbs = { verify: 'Setujui', reject: 'Tolak', submit: 'Kirim', delete: 'Hapus draf' }
const emptyFilters = {
  opdId: undefined,
  jenisRetribusiId: undefined,
  startDate: undefined,
  endDate: undefined,
}
const identity = (r: Report) => [r.id, r.status, r.updatedAt, r.nominal, r.nomorLaporan].join('|')
const filters = (p: Params) => ({
  opdId: p.opdId,
  jenisRetribusiId: p.jenisRetribusiId,
  startDate: p.startDate,
  endDate: p.endDate,
})

// Only keep the last list position in memory. Never restore selected IDs.
let previousList:
  | {
      owner: string
      key: string
      settings: Params
      y: number
      href: string
    }
  | undefined

export default function LaporanRetribusiListPage() {
  const user = getStoredUser()
  const admin = user?.role === 'admin'
  const owner = `${user?.id}:${user?.role}`
  const keys = useInputMode()
  const location = useLocation()
  const origin = { key: location.key, search: location.search }
  const restore = useRef(
    previousList?.owner === owner &&
      [location.key, location.state?.restore?.key].includes(previousList.key)
      ? previousList
      : undefined
  )
  const [url, setUrl] = useSearchParams()
  const tab = tabFor(url.get('tab'))
  // A second click can arrive before React Router commits the previous URL.
  const requestedTab = useRef<string>(tab.id)
  useLayoutEffect(() => {
    requestedTab.current = tab.id
  }, [tab.id])
  const incoming = useRef(restore.current ? undefined : location.state?.report)
  const [settings, setSettings] = useState<Params>(
    restore.current?.settings ?? {
      page: 1,
      limit: 10,
      search: incoming.current?.number,
      sortBy: 'tanggalSetor',
      sortOrder: 'desc',
    }
  )
  const params = { ...settings, status: tab.status }
  const scope = criteria(params)
  const queryClient = useQueryClient()
  const query = useQuery({
    queryKey: ['laporan-retribusi', owner, params],
    queryFn: ({ signal }) => getLaporanRetribusiList({ ...params, ...scope }, signal),
    staleTime: 0,
    retry: false,
  })
  const rows = query.data?.data ?? []
  const total = query.data?.pagination?.total
  const loading = query.isFetching || query.isPending
  const failed = query.isError || query.data?.success === false
  useLayoutEffect(() => {
    if (!restore.current) window.scrollTo({ top: 0, behavior: 'instant' })
  }, [])
  useLayoutEffect(() => {
    const saved = restore.current
    if (!saved || loading) return
    restore.current = undefined
    previousList = undefined
    const trigger = Array.from(document.querySelectorAll<HTMLAnchorElement>('.lr-page a')).find(
      (link) => link.pathname === saved.href
    )
    window.scrollTo({ top: saved.y, behavior: 'instant' })
    trigger?.focus({ preventScroll: true })
  }, [loading])
  const [ids, setIds] = useState<number[]>([])
  const selected = selectedRows(rows, new Set(ids), admin)
  const [draft, setDraft] = useState<Params>({})
  const filterButton = useRef<HTMLButtonElement>(null)
  const search = useRef<HTMLInputElement>(null)
  const [filterOpen, setFilterOpen] = useState(false)
  const [exportOpen, setExportOpen] = useState(false)
  const [downloadError, setDownloadError] = useState(false)
  const [downloading, setDownloading] = useState(false)
  const downloadingRef = useRef(false)
  const [message, notify] = useState<{ text: string; error?: boolean }>()
  const detail = useLayer<{ row: Report; anchor: HTMLElement }>()
  const confirm = useLayer<{ action: Action; rows: Report[]; fromDetail: boolean }>()
  const [reason, setReason] = useState('')
  const [issue, setIssue] = useState('')
  const field = useRef<HTMLTextAreaElement>(null)
  const [busy, setBusy] = useState(false)
  const lock = useRef(false)
  const [returnId, setReturn] = useState<number>()
  const context = resultScope(owner, params)
  const generation = useRef(0)
  const masterParams = { limit: 1000, isActive: 'true' as const }
  const opds = useQuery({
    queryKey: ['opd-list', owner, masterParams],
    queryFn: () => getOPDList(masterParams),
  })
  const types = useQuery({
    queryKey: ['jenis-retribusi-list', owner, masterParams],
    queryFn: () => getJenisRetribusiList(masterParams),
  })
  const active = [
    params.opdId &&
      (opds.data?.data.find((o) => o.id === params.opdId)?.nama || `OPD #${params.opdId}`),
    params.jenisRetribusiId &&
      (types.data?.data.find((t) => t.id === params.jenisRetribusiId)?.nama ||
        `Jenis #${params.jenisRetribusiId}`),
    params.startDate && `Dari ${params.startDate}`,
    params.endDate && `Sampai ${params.endDate}`,
  ].filter(Boolean)
  const label = active.join(' · ')
  useLayoutEffect(() => {
    generation.current++
    notify(undefined)
    return () => {
      generation.current++
    }
  }, [context])
  useLayoutEffect(() => {
    setIds([])
    setReturn(undefined)
    detail.hide()
    confirm.hide()
    setFilterOpen(false)
    setExportOpen(false)
    setDownloadError(false)
  }, [context, params.page])
  useLayoutEffect(() => {
    setIds([])
  }, [query.dataUpdatedAt, query.errorUpdatedAt])
  useEffect(() => {
    if (
      !loading &&
      !failed &&
      total !== undefined &&
      (params.page || 1) > Math.max(1, Math.ceil(total / params.limit!))
    ) {
      setSettings((p) => ({ ...p, page: Math.max(1, Math.ceil(total / params.limit!)) }))
    }
  }, [loading, failed, total, params.limit, params.page])
  useEffect(() => {
    if (returnId === undefined) return
    const timer = window.setTimeout(() => setReturn(undefined), 1050)
    return () => window.clearTimeout(timer)
  }, [returnId])

  useEffect(() => {
    const target = incoming.current
    if (!target || loading || failed) return
    incoming.current = undefined
    const row = rows.find((r) => r.id === target.id && r.nomorLaporan === target.number)
    const anchor = document.getElementById(`report-open-${target.id}`)
    if (row && anchor) {
      anchor.focus({ preventScroll: true })
      detail.show({ row, anchor })
    }
  }, [rows, loading, failed, detail])

  function change(update: Params) {
    setSettings((prev) => ({ ...prev, page: 1, ...update }))
    if (update.page) {
      generation.current++
      notify(undefined)
      const panel = document.getElementById('lr-panel')
      panel?.focus({ preventScroll: true })
      panel?.scrollIntoView({ block: 'start' })
    }
  }
  async function refresh() {
    if (lock.current || detail.open || confirm.open || filterOpen || exportOpen) return
    setIds([])
    await query.refetch()
  }
  function decide(action: Action, items: Report[]) {
    if (
      !items.length ||
      lock.current ||
      loading ||
      failed ||
      items.some((r) => !allowed(action, r, admin))
    )
      return
    setReason('')
    setIssue('')
    confirm.show({ action, rows: items, fromDetail: detail.open })
  }
  async function submit() {
    if (!confirm.open || !confirm.data || lock.current) return
    const { action, rows: items, fromDetail } = confirm.data
    if (action === 'reject' && !reason.trim()) {
      setIssue('Isi alasan penolakan untuk operator.')
      field.current?.focus()
      return
    }
    const candidates = fromDetail || action === 'delete' || action === 'submit' ? rows : selected
    if (
      loading ||
      failed ||
      items.some(
        (r) => !allowed(action, r, admin) || !candidates.some((x) => identity(x) === identity(r))
      )
    ) {
      setIssue('Pilihan atau data laporan berubah. Tutup dan muat ulang daftar.')
      return
    }
    const session = generation.current
    const id = items[0].id
    lock.current = true
    setBusy(true)
    setIssue('')
    try {
      let result: string
      if (items.length > 1 && (action === 'verify' || action === 'reject')) {
        const response = await decideReports(
          items.map((r) => r.id),
          action,
          action === 'reject' ? reason.trim() : undefined
        )
        if (!response.success) throw new Error()
        result = decisionMessage(response.processed, response.skipped)
      } else {
        const response = await (action === 'delete'
          ? deleteLaporanRetribusi(id)
          : action === 'submit'
            ? submitLaporanRetribusi(id)
            : action === 'reject'
              ? rejectLaporanRetribusi(id, reason.trim())
              : verifyReport(id))
        if (!response.success) throw new Error()
        result = {
          submit: 'Laporan berhasil dikirim.',
          delete: 'Draf berhasil dihapus.',
          reject: 'Laporan berhasil ditolak.',
          verify: 'Laporan berhasil disetujui.',
        }[action]
      }
      const same = () => generation.current === session
      if (same()) {
        confirm.hide()
        detail.hide()
        setIds([])
        requestAnimationFrame(() => {
          if (same()) document.getElementById(`lr-${tab.id}`)?.focus()
        })
      }
      void queryClient.invalidateQueries({
        queryKey: ['laporan-retribusi-detail'],
        refetchType: 'none',
      })

      try {
        await queryClient.invalidateQueries(
          { queryKey: ['laporan-retribusi'] },
          { throwOnError: true }
        )
        if (same()) notify({ text: `${result} Daftar sudah diperbarui.` })
      } catch {
        if (same())
          notify({
            text: `${result} Daftar gagal diperbarui. Muat ulang sebelum melanjutkan.`,
            error: true,
          })
      }
    } catch (error) {
      const response = (error as { response?: { data?: { message?: string } } }).response
      if (session === generation.current)
        setIssue(
          response?.data?.message?.includes('submitted')
            ? 'Status laporan berubah. Tutup dialog dan muat ulang daftar.'
            : response?.data?.message || 'Tindakan gagal. Periksa koneksi dan coba lagi.'
        )
    } finally {
      lock.current = false
      setBusy(false)
    }
  }
  async function download(format: 'excel' | 'pdf', id?: number) {
    if (downloadingRef.current) return
    const session = generation.current
    downloadingRef.current = true
    setDownloading(true)
    setDownloadError(false)
    try {
      await downloadReport(format, scope, id)
      if (session === generation.current) {
        setExportOpen(false)
        notify({ text: 'Unduhan siap.' })
      }
    } catch {
      if (session === generation.current) {
        setDownloadError(true)
        notify({ text: 'Unduhan gagal. Silakan coba lagi.', error: true })
      }
    } finally {
      downloadingRef.current = false
      setDownloading(false)
    }
  }
  const actions = {
    origin,
    admin,
    decide,
    download: (id: number) => download('pdf', id),
    downloading,
  }
  const prompt = confirm.data
  const isReject = prompt?.action === 'reject'
  return (
    <div
      className={`srui ${keys}`}
      data-picked={!!selected.length}
      onClickCapture={(event) => {
        const link = (event.target as Element).closest('a')
        if (
          link instanceof HTMLAnchorElement &&
          link.pathname.startsWith('/dashboard/laporan-retribusi/')
        ) {
          previousList = {
            owner,
            key: location.key,
            settings,
            y: window.scrollY,
            href: link.pathname,
          }
        }
      }}
      onKeyDown={(e) => {
        if (e.key === 'Escape' && !document.querySelector('dialog[open]')) setIds([])
      }}
    >
      <PullToRefresh onRefresh={refresh}>
        <div className="lr-page">
          <div className="sd-row lr-heading">
            <h1>Laporan retribusi</h1>
            <div className="sd-group">
              <Button
                disabled={loading || failed || !total}
                onClick={() => {
                  setDownloadError(false)
                  setExportOpen(true)
                }}
              >
                <Download />
                Ekspor
              </Button>
              <Link
                className="sd-btn primary"
                state={{ origin }}
                to="/dashboard/laporan-retribusi/create"
              >
                <Plus />
                Buat laporan
              </Link>
            </div>
          </div>
          <StatusTabs
            active={tab.id}
            count={failed ? undefined : total}
            choose={(id) => {
              if (id !== requestedTab.current) {
                requestedTab.current = id
                setIds([])
                const next = new URLSearchParams(url)
                next.set('tab', id)
                setUrl(next)
                change({})
              }
            }}
          />
          <div id="lr-panel" role="tabpanel" aria-labelledby={`lr-${tab.id}`} tabIndex={-1}>
            {tab.id === 'draft' && <DeviceDrafts />}
            <div className="lr-bar">
              <div className="lr-search">
                <Search />
                <input
                  ref={search}
                  type="search"
                  name="search"
                  autoComplete="off"
                  aria-label="Cari nomor laporan, OPD, jenis atau keterangan"
                  placeholder="Cari laporan…"
                  value={params.search ?? ''}
                  onChange={(e) => change({ search: e.target.value })}
                />
                {params.search && (
                  <Button
                    tone="quiet"
                    aria-label="Hapus pencarian"
                    onClick={() => {
                      change({ search: '' })
                      search.current?.focus()
                    }}
                  >
                    <X />
                  </Button>
                )}
              </div>
              <button
                ref={filterButton}
                type="button"
                className="sd-btn base"
                aria-haspopup="dialog"
                onClick={() => {
                  setDraft(filters(params))
                  setFilterOpen(true)
                }}
              >
                <SlidersHorizontal />
                Filter
              </button>
              <Button
                tone="quiet"
                aria-label="Muat ulang daftar"
                onClick={refresh}
                disabled={loading}
              >
                <RotateCw />
              </Button>
              <span role="status" className="lr-status">
                {!loading &&
                  !failed &&
                  total !== undefined &&
                  (tab.status === 'submitted'
                    ? `${total} menunggu verifikasi`
                    : `${total} laporan`)}
              </span>
            </div>
            {label && (
              <div className="sd-row lr-applied">
                {label}
                <Button tone="quiet" onClick={() => change(emptyFilters)}>
                  Hapus filter
                  <X />
                </Button>
              </div>
            )}
            {message && (
              <Notice error={message.error}>
                <div className="sd-row">
                  {message.text}
                  <Button tone="quiet" aria-label="Tutup pesan" onClick={() => notify(undefined)}>
                    <X />
                  </Button>
                </div>
              </Notice>
            )}
            {loading ? (
              <Feedback kind="loading">Memuat laporan…</Feedback>
            ) : failed ? (
              <Feedback kind="error" retry={refresh}>
                Daftar gagal dimuat.
              </Feedback>
            ) : !rows.length ? (
              <Feedback kind="empty">
                <h2>
                  {label || params.search
                    ? 'Laporan tidak ditemukan'
                    : 'Belum ada laporan di tab ini'}
                </h2>
                {(label || params.search) && (
                  <Button
                    onClick={() => {
                      change({ ...emptyFilters, search: '' })
                      search.current?.focus()
                    }}
                  >
                    Hapus pencarian dan filter
                  </Button>
                )}
              </Feedback>
            ) : (
              <ReportTable
                rows={rows}
                total={total!}
                selected={selected}
                select={(items) => setIds(items)}
                actions={actions}
                params={params}
                change={change}
                returnId={returnId}
                detail={(row, anchor) => {
                  setDownloadError(false)
                  detail.show({ row, anchor })
                }}
              />
            )}
          </div>
        </div>
      </PullToRefresh>

      <Layer
        kind="filter"
        title="Filter laporan"
        anchor={filterButton.current}
        open={filterOpen}
        onDismiss={() => setFilterOpen(false)}
      >
        <form
          autoComplete="off"
          onSubmit={(e) => {
            e.preventDefault()
            setFilterOpen(false)
            change(filters(draft))
          }}
        >
          {(opds.isError || types.isError) && (
            <Feedback
              kind="error"
              retry={() => {
                opds.refetch()
                types.refetch()
              }}
            >
              Pilihan filter gagal dimuat.
            </Feedback>
          )}
          <Field label="OPD">
            <select
              name="opd"
              value={draft.opdId ?? ''}
              onChange={(e) => setDraft({ ...draft, opdId: Number(e.target.value) || undefined })}
            >
              <option value="">Semua OPD</option>
              {opds.data?.data.map((o) => (
                <option key={o.id} value={o.id}>
                  {o.nama}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Jenis retribusi">
            <select
              name="jenis"
              value={draft.jenisRetribusiId ?? ''}
              onChange={(e) =>
                setDraft({ ...draft, jenisRetribusiId: Number(e.target.value) || undefined })
              }
            >
              <option value="">Semua jenis</option>
              {types.data?.data.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.nama}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Dari tanggal">
            <input
              name="start"
              type="date"
              value={draft.startDate ?? ''}
              max={draft.endDate}
              onChange={(e) => setDraft({ ...draft, startDate: e.target.value || undefined })}
            />
          </Field>
          <Field label="Sampai tanggal">
            <input
              name="end"
              type="date"
              value={draft.endDate ?? ''}
              min={draft.startDate}
              onChange={(e) => setDraft({ ...draft, endDate: e.target.value || undefined })}
            />
          </Field>
          <div className="sd-group">
            <Button tone="quiet" onClick={() => setDraft({})}>
              Kosongkan
            </Button>
            <Button onClick={() => setFilterOpen(false)}>Batal</Button>
            <Button type="submit" tone="primary">
              Terapkan
            </Button>
          </div>
        </form>
      </Layer>

      <Layer
        title="Ekspor laporan"
        open={exportOpen}
        locked={downloading}
        onDismiss={() => setExportOpen(false)}
      >
        <p>
          {total} laporan di tab {tab.label}, mencakup seluruh halaman. Pilihan centang tidak
          membatasi ekspor.
        </p>
        {scope.search && <p>Pencarian “{scope.search}”</p>}
        {label && <p>{label}</p>}
        {downloadError && <Notice error>Ekspor gagal. Coba lagi.</Notice>}
        <div className="sd-group">
          <Button disabled={downloading} onClick={() => download('excel')}>
            Excel
          </Button>
          <Button tone="primary" disabled={downloading} onClick={() => download('pdf')}>
            {downloading ? 'Menyiapkan…' : 'PDF'}
          </Button>
        </div>
      </Layer>

      {detail.data && (
        <ReportDetail
          key={detail.data.row.id}
          open={detail.open}
          source={detail.data.row}
          anchor={detail.data.anchor}
          owner={owner}
          actions={actions}
          close={() => {
            detail.hide()
            setReturn(detail.data?.row.id)
          }}
          reload={() => query.refetch()}
          downloadError={downloadError}
        />
      )}
      {prompt && (
        <Layer
          open={confirm.open}
          locked={busy}
          title={`${verbs[prompt.action]} ${prompt.rows.length} laporan?`}
          onDismiss={confirm.hide}
        >
          <form
            autoComplete="off"
            onSubmit={(e) => {
              e.preventDefault()
              void submit()
            }}
            noValidate
          >
            <div>
              {prompt.rows.map((r) => (
                <div className="sd-row lr-item" key={r.id}>
                  {r.nomorLaporan}
                  <b>{rupiah([r])}</b>
                </div>
              ))}
              <div className="sd-row lr-total">
                Total pilihan <strong>{rupiah(prompt.rows)}</strong>
              </div>
            </div>
            {isReject ? (
              <>
                <Field label="Alasan penolakan (wajib)">
                  <textarea
                    ref={field}
                    name="alasan"
                    required
                    rows={3}
                    aria-describedby="lr-error"
                    readOnly={busy}
                    aria-invalid={!!issue && !reason.trim()}
                    placeholder="Jelaskan bagian yang perlu diperbaiki…"
                    value={reason}
                    onChange={(e) => {
                      setReason(e.target.value)
                      setIssue('')
                    }}
                  />
                </Field>
                <p>
                  {prompt.rows.length > 1
                    ? 'Alasan ini berlaku untuk semua pilihan. Proses terpisah jika masalahnya berbeda.'
                    : 'Operator dapat membaca alasan ini di tab Ditolak.'}
                </p>
              </>
            ) : (
              <p>
                {prompt.action === 'verify'
                  ? 'Pastikan tanggal dan nominal cocok dengan bukti setor.'
                  : prompt.action === 'delete'
                    ? 'Draf akan dihapus dari daftar.'
                    : 'Laporan akan masuk ke antrean verifikasi.'}
              </p>
            )}
            <p id="lr-error" role="alert">
              {issue}
            </p>
            <div className="sd-group">
              <Button disabled={busy} onClick={confirm.hide}>
                Batal
              </Button>
              <Button
                type="submit"
                tone={isReject || prompt.action === 'delete' ? 'destructive' : 'primary'}
                disabled={busy}
              >
                {busy ? 'Memproses…' : isReject ? 'Kirim alasan' : verbs[prompt.action]}
              </Button>
            </div>
          </form>
        </Layer>
      )}
    </div>
  )
}
