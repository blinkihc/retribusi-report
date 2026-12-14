import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { RefreshCw } from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import { toast } from 'sonner'
import { apiClient } from '@/lib/api/client'
import {
  bulkSaveTargetRetribusi,
  getExportUrl,
  getTargetRealisasiMatrix,
  getTargetRealisasiRekap,
  getTargetRetribusi,
  type TargetItem,
} from '@/lib/api/target-retribusi'
import type { TargetRealisasiMatrix, TargetRealisasiRekap } from '@/lib/db/schema'
import { achievement, moneyText, sumMoney } from '@/lib/revenue'
import { Button, Feedback, Field, Layer, Notice } from '../components/sisretda'
import { amount, Heading, Readout, Totals } from '../components/sisretda/Workspace'

// ─── HELPERS ────────────────────────────────────────────────────────────────

const BULAN = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des']
const BULAN_FULL = [
  'Januari',
  'Februari',
  'Maret',
  'April',
  'Mei',
  'Juni',
  'Juli',
  'Agustus',
  'September',
  'Oktober',
  'November',
  'Desember',
]

const formatRp = (v: number | null) => (v === null ? 'Belum dialokasikan' : amount(v))
const formatNum = formatRp
const pctBadge = (pct: number) => {
  if (pct >= 100) return 'bg-green-100 text-green-800 border-green-300'
  if (pct >= 70) return 'bg-yellow-100 text-yellow-800 border-yellow-300'
  return 'bg-red-100 text-red-800 border-red-300'
}

// ─── SUBCOMPONENTS ───────────────────────────────────────────────────────────

function BadgePct({ pct }: { pct: number | null }) {
  if (pct === null) return <>Belum tersedia</>
  return (
    <span
      className={`inline-block px-2 py-0.5 rounded border text-sm font-semibold ${pctBadge(pct)}`}
    >
      {pct.toLocaleString('id-ID', { maximumFractionDigits: 2, minimumFractionDigits: 2 })}%
    </span>
  )
}

// ─── TABEL 1: MATRIX BULANAN ─────────────────────────────────────────────────

interface MatrixTableProps {
  data: TargetRealisasiMatrix[]
  tahun: number
  onExportExcel: () => void
  onExportPdf: () => void
  loading: boolean
}

function TabelMatrix({ data, tahun, onExportExcel, onExportPdf, loading }: MatrixTableProps) {
  // Totals per kolom
  const pending = data.some((r) => r.target === null)
  const totals = useMemo(() => {
    const target = sumMoney(data.map((r) => r.target ?? 0))
    const bulanan: Record<number, number> = {}
    for (let b = 1; b <= 12; b++) {
      bulanan[b] = sumMoney(data.map((r) => r.bulanan[b] ?? 0))
    }
    const total = sumMoney(data.map((r) => r.total))
    const pct = achievement(total, target)
    return { target, bulanan, total, pct }
  }, [data])

  if (loading) return <Feedback kind="loading">Memuat data…</Feedback>
  if (!data.length) return <Feedback kind="empty">Belum ada target pada {tahun}.</Feedback>
  return (
    <div>
      <div className="sd-group">
        <Button onClick={onExportExcel}>Excel</Button>
        <Button onClick={onExportPdf}>PDF</Button>
      </div>
      <div
        className="work-scroll"
        // biome-ignore lint/a11y/noNoninteractiveTabindex: keyboard scrolling for the wide table
        tabIndex={0}
        role="region"
        aria-label={`Matriks bulanan ${tahun}`}
      >
        <table>
          <thead>
            <tr className="">
              <th className="sticky left-0 z-10 bg-blue-700 text-left px-3 py-3 font-semibold min-w-[180px] whitespace-nowrap border-r border-blue-600">
                Nama Retribusi
              </th>
              <th className="text-right px-3 py-3 font-semibold min-w-[110px] whitespace-nowrap border-r border-blue-600">
                Target
              </th>
              {BULAN.map((b) => (
                <th
                  key={b}
                  className="text-right px-2 py-3 font-semibold min-w-[85px] whitespace-nowrap border-r border-blue-600"
                >
                  {b}
                </th>
              ))}
              <th className="text-right px-3 py-3 font-semibold min-w-[110px] whitespace-nowrap border-r border-blue-600">
                Total Penerimaan
              </th>
              <th className="text-center px-3 py-3 font-semibold min-w-[80px] whitespace-nowrap">
                % dari Target
              </th>
            </tr>
          </thead>
          <tbody>
            {data.map((row, idx) => (
              <tr
                key={row.jenisRetribusiId}
                className={`${idx % 2 === 0 ? 'bg-white' : 'bg-slate-50'} hover:bg-blue-50 transition-colors`}
              >
                <td className="sticky left-0 z-10 bg-inherit font-medium text-slate-800 px-3 py-2.5 border-r border-slate-200 whitespace-nowrap">
                  {row.namaRetribusi}
                </td>
                <td className="text-right px-3 py-2.5 text-slate-700 border-r border-slate-100 whitespace-nowrap">
                  {formatNum(row.target)}
                </td>
                {Array.from({ length: 12 }, (_, bi) => {
                  const val = row.bulanan[bi + 1] ?? 0
                  return (
                    <td
                      key={bi}
                      className="text-right px-2 py-2.5 border-r border-slate-100 whitespace-nowrap"
                    >
                      {val > 0 ? (
                        <span className="text-slate-700">{formatNum(val)}</span>
                      ) : (
                        <span className="text-slate-600">Rp0</span>
                      )}
                    </td>
                  )
                })}
                <td className="text-right px-3 py-2.5 font-semibold text-slate-800 border-r border-slate-100 whitespace-nowrap">
                  {formatNum(row.total)}
                </td>
                <td className="text-center px-3 py-2.5 whitespace-nowrap">
                  <BadgePct pct={row.persentase} />
                </td>
              </tr>
            ))}
          </tbody>
          {/* Total ROW */}
          <tfoot>
            <tr className="bg-blue-50 border-t-2 border-slate-200 font-bold">
              <td className="sticky left-0 z-10 bg-blue-50 px-3 py-3 text-slate-900 border-r border-slate-300">
                Total
              </td>
              <td className="text-right px-3 py-3 text-slate-900 border-r border-slate-200 whitespace-nowrap">
                {formatNum(pending ? null : totals.target)}
              </td>
              {Array.from({ length: 12 }, (_, bi) => (
                <td
                  key={bi}
                  className="text-right px-2 py-3 text-slate-900 border-r border-slate-200 whitespace-nowrap"
                >
                  {totals.bulanan[bi + 1] > 0 ? (
                    formatNum(totals.bulanan[bi + 1])
                  ) : (
                    <span className="text-slate-600">Rp0</span>
                  )}
                </td>
              ))}
              <td className="text-right px-3 py-3 text-slate-900 border-r border-slate-200 whitespace-nowrap">
                {formatNum(totals.total)}
              </td>
              <td className="text-center px-3 py-3 whitespace-nowrap">
                <BadgePct pct={pending ? null : totals.pct} />
              </td>
            </tr>
          </tfoot>
        </table>
      </div>
    </div>
  )
}

// ─── TABEL 2: REKAP ──────────────────────────────────────────────────────────

interface RekapTableProps {
  data: TargetRealisasiRekap[]
  tahun: number
  namaBulan: string
  onExportExcel: () => void
  onExportPdf: () => void
  loading: boolean
}

function TabelRekap({
  data,
  tahun,
  namaBulan,
  onExportExcel,
  onExportPdf,
  loading,
}: RekapTableProps) {
  const pending = data.some((r) => r.target === null)
  const totals = useMemo(
    () => ({
      target: sumMoney(data.map((r) => r.target ?? 0)),
      bulanLalu: sumMoney(data.map((r) => r.realisasiBulanLalu)),
      bulanIni: sumMoney(data.map((r) => r.realisasiBulanIni)),
      total: sumMoney(data.map((r) => r.realisasiTotal)),
      sisa: sumMoney(data.map((r) => r.sisaTarget ?? 0)),
    }),
    [data]
  )

  const totalPct = achievement(totals.total, totals.target)

  if (loading) return <Feedback kind="loading">Memuat data…</Feedback>
  if (!data.length) return <Feedback kind="empty">Belum ada target pada {tahun}.</Feedback>
  return (
    <div>
      <div className="sd-group">
        <Button onClick={onExportExcel}>Excel</Button>
        <Button onClick={onExportPdf}>PDF</Button>
      </div>
      <div
        className="work-scroll"
        // biome-ignore lint/a11y/noNoninteractiveTabindex: keyboard scrolling for the wide table
        tabIndex={0}
        role="region"
        aria-label={`Rekap sampai ${namaBulan} ${tahun}`}
      >
        <table>
          <thead>
            <tr className="">
              <th className="sticky left-0 z-10 bg-slate-800 text-left px-3 py-3 font-semibold min-w-[200px] border-r border-slate-600">
                Nama Retribusi
              </th>
              <th className="text-right px-3 py-3 font-semibold min-w-[130px] border-r border-slate-600 whitespace-nowrap">
                Target
              </th>
              <th className="text-right px-3 py-3 font-semibold min-w-[130px] border-r border-slate-600 whitespace-nowrap">
                Sebelum {namaBulan}
              </th>
              <th className="text-right px-3 py-3 font-semibold min-w-[130px] border-r border-slate-600 whitespace-nowrap">
                Realisasi {namaBulan}
              </th>
              <th className="text-right px-3 py-3 font-semibold min-w-[130px] border-r border-slate-600 whitespace-nowrap">
                Realisasi s/d {namaBulan}
              </th>
              <th className="text-center px-3 py-3 font-semibold min-w-[100px] border-r border-slate-600 whitespace-nowrap">
                % Pencapaian
              </th>
              <th className="text-right px-3 py-3 font-semibold min-w-[130px] whitespace-nowrap">
                Sisa Target
              </th>
            </tr>
          </thead>
          <tbody>
            {data.map((row, idx) => (
              <tr
                key={row.jenisRetribusiId}
                className={`${idx % 2 === 0 ? 'bg-white' : 'bg-slate-50'} hover:bg-blue-50 transition-colors`}
              >
                <td className="sticky left-0 z-10 bg-inherit font-medium text-slate-800 px-3 py-2.5 border-r border-slate-200 whitespace-nowrap">
                  {row.namaRetribusi}
                </td>
                <td className="text-right px-3 py-2.5 text-slate-700 border-r border-slate-100 whitespace-nowrap">
                  {formatRp(row.target)}
                </td>
                <td className="text-right px-3 py-2.5 text-slate-600 border-r border-slate-100 whitespace-nowrap">
                  {row.realisasiBulanLalu > 0 ? (
                    formatRp(row.realisasiBulanLalu)
                  ) : (
                    <span className="text-slate-600">Rp0</span>
                  )}
                </td>
                <td className="text-right px-3 py-2.5 text-slate-700 border-r border-slate-100 whitespace-nowrap">
                  {row.realisasiBulanIni > 0 ? (
                    formatRp(row.realisasiBulanIni)
                  ) : (
                    <span className="text-slate-600">Rp0</span>
                  )}
                </td>
                <td className="text-right px-3 py-2.5 font-semibold text-slate-800 border-r border-slate-100 whitespace-nowrap">
                  {row.realisasiTotal > 0 ? (
                    formatRp(row.realisasiTotal)
                  ) : (
                    <span className="text-slate-600">Rp0</span>
                  )}
                </td>
                <td className="text-center px-3 py-2.5 border-r border-slate-100 whitespace-nowrap">
                  <BadgePct pct={row.persentase} />
                </td>
                <td
                  className={`text-right px-3 py-2.5 font-semibold whitespace-nowrap ${(row.sisaTarget ?? 0) < 0 ? 'text-green-700' : 'text-red-600'}`}
                >
                  {(row.sisaTarget ?? 0) < 0
                    ? `-${formatRp(Math.abs(row.sisaTarget ?? 0))}`
                    : row.sisaTarget === null
                      ? 'Belum tersedia'
                      : formatRp(row.sisaTarget)}
                  {(row.sisaTarget ?? 0) < 0 && <span className="ml-1 text-xs">(lebih)</span>}
                </td>
              </tr>
            ))}
          </tbody>
          <tfoot>
            <tr className="bg-slate-100 border-t-2 border-slate-200 font-bold">
              <td className="sticky left-0 z-10 bg-slate-100 px-3 py-3 text-slate-900 border-r border-slate-300">
                Total
              </td>
              <td className="text-right px-3 py-3 text-slate-900 border-r border-slate-200 whitespace-nowrap">
                {formatRp(pending ? null : totals.target)}
              </td>
              <td className="text-right px-3 py-3 text-slate-900 border-r border-slate-200 whitespace-nowrap">
                {formatRp(totals.bulanLalu)}
              </td>
              <td className="text-right px-3 py-3 text-slate-900 border-r border-slate-200 whitespace-nowrap">
                {formatRp(totals.bulanIni)}
              </td>
              <td className="text-right px-3 py-3 text-slate-900 border-r border-slate-200 whitespace-nowrap">
                {formatRp(totals.total)}
              </td>
              <td className="text-center px-3 py-3 border-r border-slate-200 whitespace-nowrap">
                <BadgePct pct={pending ? null : totalPct} />
              </td>
              <td
                className={`text-right px-3 py-3 whitespace-nowrap ${totals.sisa < 0 ? 'text-green-700' : 'text-red-700'}`}
              >
                {pending
                  ? 'Belum tersedia'
                  : totals.sisa < 0
                    ? `-${formatRp(Math.abs(totals.sisa))} (lebih)`
                    : formatRp(totals.sisa)}
              </td>
            </tr>
          </tfoot>
        </table>
      </div>
    </div>
  )
}

// ─── PANEL INPUT TARGET (Admin only) ─────────────────────────────────────────

function Allocation({ item, onSaved }: { item: TargetItem; onSaved: () => void }) {
  const [values, setValues] = useState<Record<number, string>>({})
  const [plan, setPlan] = useState(String(item.targetNominal))
  const [confirm, setConfirm] = useState(false)
  const input = (v: string) => v.trim().replace(',', '.')
  const alokasi = item.alokasi.map((o) => ({
    opdId: o.opdId,
    nominal: input(values[o.opdId] ?? o.nominal ?? ''),
  }))
  const valid = (v: string) => /^\d{1,13}(?:\.\d{1,2})?$/.test(v)
  const complete = valid(input(plan)) && alokasi.every((a) => valid(a.nominal))
  const total = complete ? moneyText(alokasi.map((a) => a.nominal)) : ''
  const match = complete && total === moneyText(input(plan))
  const save = useMutation({
    mutationFn: () =>
      apiClient.put(`/api/target-retribusi/${item.id}/alokasi`, {
        targetNominal: input(plan),
        alokasi,
      }),
    onSuccess: () => {
      toast.success('Alokasi tersimpan')
      onSaved()
    },
  })
  return (
    <details className="target-unit">
      <summary>
        {item.namaRetribusi} ·{' '}
        {item.stale
          ? 'Periksa relasi'
          : item.allocated && item.alokasi.every((o) => o.nominal !== null)
            ? 'Dialokasikan'
            : 'Belum dialokasikan'}
      </summary>
      {item.stale && (
        <Notice error>
          Relasi berubah. Penyimpanan mengganti alokasi lama, termasuk OPD yang sudah tidak
          terhubung.
        </Notice>
      )}
      {!item.alokasi.length ? (
        <p>Hubungkan OPD aktif di Relasi terlebih dahulu.</p>
      ) : (
        <>
          <div className="target-fields">
            <Field label="Target gabungan (Rp)">
              <input
                disabled={confirm}
                inputMode="decimal"
                value={plan}
                onChange={(e) => setPlan(e.target.value)}
              />
            </Field>
            {item.alokasi.map((o) => (
              <Field key={o.opdId} label={o.nama}>
                <input
                  disabled={confirm}
                  inputMode="decimal"
                  value={values[o.opdId] ?? o.nominal ?? ''}
                  onChange={(e) => setValues({ ...values, [o.opdId]: e.target.value })}
                />
              </Field>
            ))}
          </div>
          <p aria-live="polite">
            {complete
              ? `Jumlah Rp${total}${match ? '' : ' · Belum sama dengan target gabungan'}`
              : 'Isi semua OPD dalam rupiah. Gunakan 0 jika tidak mendapat bagian.'}
          </p>
          {save.isError && (
            <Notice error>Gagal menyimpan. Muat ulang dan periksa pemetaan OPD.</Notice>
          )}
          {confirm ? (
            <div className="sd-group">
              <Button disabled={save.isPending} onClick={() => setConfirm(false)}>
                Batal
              </Button>
              <Button
                disabled={!match || save.isPending}
                tone="primary"
                onClick={() => save.mutate()}
              >
                Simpan target dan alokasi
              </Button>
            </div>
          ) : (
            <Button disabled={!match} onClick={() => setConfirm(true)}>
              Periksa alokasi
            </Button>
          )}
        </>
      )}
    </details>
  )
}

type Changes = Record<number, { name: string; value: string }>
function InputTargetPanel({
  tahun,
  targets,
  changes,
  setChanges,
  onSaved,
}: {
  tahun: number
  targets: TargetItem[]
  changes: Changes
  setChanges: (c: Changes) => void
  onSaved: () => void
}) {
  const [search, setSearch] = useState('')
  const [term, setTerm] = useState('')
  const [choice, setChoice] = useState<{ id: number; nama: string } | null>(null)
  const [nominal, setNominal] = useState('')
  const [confirm, setConfirm] = useState(false)
  useEffect(() => {
    const t = setTimeout(() => setTerm(search.trim()), 300)
    return () => clearTimeout(t)
  }, [search])
  const query = useQuery({
    queryKey: ['jenis-retribusi-search', term],
    queryFn: () =>
      apiClient.get<{ data: { id: number; kode: string; nama: string }[] }>(
        `/api/jenis-retribusi?isActive=true&limit=15&search=${encodeURIComponent(term)}`
      ),
    enabled: !!term,
  })
  const options =
    query.data?.data.data.filter(
      (o) => !targets.some((t) => t.jenisRetribusiId === o.id) && !changes[o.id]
    ) ?? []
  const items = [
    ...targets.map((t) => ({
      id: t.jenisRetribusiId,
      name: t.namaRetribusi,
      original: t.targetNominal,
    })),
    ...Object.entries(changes)
      .filter(([id]) => !targets.some((t) => t.jenisRetribusiId === +id))
      .map(([id, c]) => ({ id: +id, name: c.name, original: undefined })),
  ]
  const diff = items.filter((i) => changes[i.id])
  const valid = (v: string) => /^\d{1,13}$/.test(v)
  const hasInvalid = diff.some((i) => !valid(changes[i.id].value))
  const delta = hasInvalid
    ? null
    : moneyText(diff.flatMap((i) => [changes[i.id].value, -(i.original ?? 0)])).replace(/,00$/, '')
  const clear = (id: number) => {
    const next = { ...changes }
    delete next[id]
    setChanges(next)
  }
  const save = useMutation({
    mutationFn: () =>
      bulkSaveTargetRetribusi({
        tahun,
        targets: diff.map((i) => ({
          jenisRetribusiId: i.id,
          targetNominal: Number(changes[i.id].value),
        })),
      }),
    onSuccess: (res) => {
      toast.success(`${res.data.saved} target ${tahun} disimpan`)
      setConfirm(false)
      onSaved()
    },
  })
  return (
    <section className="work-sheet">
      <h2>Ubah target {tahun}</h2>
      <small>
        Perubahan disimpan sementara per tahun selama halaman ini terbuka. Nominal dalam rupiah
        penuh, maksimal 13 digit.
      </small>
      <div className="target-add">
        <div className="work-search">
          <Field label="Cari jenis retribusi">
            <input
              type="search"
              value={choice?.nama ?? search}
              placeholder="Nama atau kode"
              onChange={(e) => {
                setChoice(null)
                setSearch(e.target.value)
              }}
              onKeyDown={(e) => {
                if (e.key === 'Escape') setSearch('')
              }}
            />
          </Field>
          {search.trim() && term === search.trim() && !choice && (
            <div className="results">
              <Readout query={query} empty={!options.length && 'Tidak ada jenis lain yang cocok.'}>
                {options.map((o) => (
                  <button
                    type="button"
                    key={o.id}
                    onClick={() => {
                      setChoice(o)
                      setSearch('')
                      document.getElementById('target-value')?.focus()
                    }}
                  >
                    {o.kode} · {o.nama}
                  </button>
                ))}
              </Readout>
            </div>
          )}
        </div>
        <Field label="Nominal (Rp)">
          <input
            id="target-value"
            inputMode="numeric"
            value={nominal}
            onChange={(e) => setNominal(e.target.value.replace(/\D/g, ''))}
          />
        </Field>
        <Button
          disabled={!choice || !valid(nominal)}
          onClick={() => {
            if (choice)
              setChanges({ ...changes, [choice.id]: { name: choice.nama, value: nominal } })
            setChoice(null)
            setNominal('')
          }}
        >
          Tambah ke draf
        </Button>
      </div>
      {items.map((i) => (
        <div key={i.id} className="target-draft">
          <div>
            {i.name}
            <small>
              {i.original === undefined ? 'Draf baru' : `Tersimpan · ${amount(i.original)}`}
            </small>
          </div>
          <div>
            <input
              disabled={targets.some((t) => t.jenisRetribusiId === i.id && t.allocated)}
              aria-label={`Target ${i.name}`}
              inputMode="numeric"
              value={changes[i.id]?.value ?? String(i.original)}
              onChange={(e) => {
                const value = e.target.value.replace(/\D/g, '')
                if (value === String(i.original)) clear(i.id)
                else setChanges({ ...changes, [i.id]: { name: i.name, value } })
              }}
            />
            {changes[i.id] && (
              <small>
                {valid(changes[i.id].value) ? amount(changes[i.id].value) : 'Isi 1 sampai 13 digit'}
              </small>
            )}
          </div>
          {changes[i.id] && (
            <Button onClick={() => clear(i.id)}>
              {i.original === undefined ? 'Keluarkan' : 'Urungkan'}
            </Button>
          )}
        </div>
      ))}
      <div className="sd-row">
        <p>
          {diff.length} perubahan · {delta === null ? 'Periksa nominal' : `Selisih Rp${delta}`}
        </p>
        <Button
          tone="primary"
          disabled={!diff.length || hasInvalid}
          onClick={() => {
            save.reset()
            setConfirm(true)
          }}
        >
          Simpan perubahan
        </Button>
      </div>
      <Layer
        open={confirm}
        title={`Simpan target ${tahun}?`}
        locked={save.isPending}
        onDismiss={() => setConfirm(false)}
      >
        {diff.map((i) => (
          <div key={i.id}>
            {i.name}
            <small>
              {i.original === undefined ? 'Baru' : amount(i.original)} →{' '}
              {valid(changes[i.id].value) ? amount(changes[i.id].value) : 'Periksa nominal'}
            </small>
          </div>
        ))}
        <b>
          {diff.length} perubahan · Selisih Rp{delta}
        </b>
        {save.isError && (
          <Notice error>
            Penyimpanan gagal. Periksa kembali target tersimpan sebelum mencoba lagi.
          </Notice>
        )}
        <div className="sd-group">
          <Button disabled={save.isPending} onClick={() => setConfirm(false)}>
            Kembali
          </Button>
          <Button tone="primary" disabled={save.isPending} onClick={() => save.mutate()}>
            Simpan target
          </Button>
        </div>
      </Layer>
    </section>
  )
}
export default function TargetRealisasiPage() {
  const calendar = useQuery({
    queryKey: ['business-day'],
    queryFn: async () =>
      (await apiClient.get<{ today: string }>('/api/dashboard/calendar')).data.today,
    refetchInterval: 60000,
    retry: false,
  })
  if (calendar.isError)
    return (
      <Feedback kind="error" retry={() => calendar.refetch()}>
        Tanggal server gagal dimuat.
      </Feedback>
    )
  if (!calendar.data) return <Feedback kind="loading">Memuat periode…</Feedback>
  return <Period today={calendar.data} />
}
function Period({ today }: { today: string }) {
  const currentDate = new Date(`${today}T12:00:00`)

  const currentYear = currentDate.getFullYear()
  const yearOptions = Array.from({ length: 5 }, (_, i) => currentYear - 2 + i)

  const [drafts, setDrafts] = useState<Record<number, Changes>>({})
  const [tahun, setTahun] = useState(currentYear)
  const [showInputPanel, setShowInputPanel] = useState(false)

  // Get user role
  const identity = localStorage.getItem('auth_user')
  const isAdmin = (() => {
    try {
      const u = JSON.parse(localStorage.getItem('auth_user') ?? '{}')
      return u?.role === 'admin'
    } catch {
      return false
    }
  })()

  const queryClient = useQueryClient()

  // ── Queries ──
  const {
    data: targetsRes,
    isLoading: targetsLoading,
    isError: targetsError,
    refetch: retryTargets,
  } = useQuery({
    queryKey: ['targets', tahun, identity],
    queryFn: () => getTargetRetribusi(tahun),
    enabled: isAdmin,
  })

  const {
    data: matrixRes,
    isError: matrixError,
    isLoading: matrixLoading,
    refetch: refetchMatrix,
  } = useQuery({
    retry: false,
    queryKey: ['target-realisasi-matrix', tahun, identity],
    queryFn: () => getTargetRealisasiMatrix(tahun),
  })

  const {
    data: rekapRes,
    isError: rekapError,
    isLoading: rekapLoading,
    refetch: refetchRekap,
  } = useQuery({
    retry: false,
    queryKey: ['target-realisasi-rekap', tahun, identity],
    queryFn: () => getTargetRealisasiRekap(tahun),
  })

  const matrixData: TargetRealisasiMatrix[] = matrixRes?.data?.data ?? []
  const rekapData: TargetRealisasiRekap[] = rekapRes?.data?.data ?? []
  const existingTargets: TargetItem[] = targetsRes?.data?.data ?? []
  const serverYear = Number(rekapRes?.data?.hariServer?.slice(0, 4) ?? currentYear)
  const namaBulan = rekapRes?.data?.namaBulan ?? BULAN_FULL[currentDate.getMonth()]

  // ── Export handlers ──
  const handleExport = (tabel: 'matrix' | 'rekap', format: 'excel' | 'pdf') => {
    const url = getExportUrl(tahun, tabel, format)
    // Get token from localStorage
    const token = localStorage.getItem('auth_token')
    // Use fetch with auth header and create blob URL
    fetch(url, { headers: { Authorization: `Bearer ${token}` } })
      .then((res) => {
        if (!res.ok) throw Error()
        return res.blob()
      })
      .then((blob) => {
        if (token !== localStorage.getItem('auth_token')) return
        const a = document.createElement('a')
        a.href = URL.createObjectURL(blob)
        a.download = `target-realisasi-${tabel}-${tahun}.${format === 'excel' ? 'xlsx' : 'pdf'}`
        a.click()
        URL.revokeObjectURL(a.href)
      })
      .catch(() => toast.error('Gagal mengunduh file'))
  }

  const handleRefresh = () => {
    refetchMatrix()
    refetchRekap()
    if (isAdmin) queryClient.invalidateQueries({ queryKey: ['targets', tahun, identity] })
    toast.info('Memuat ulang data…')
  }

  // ── Stat cards ──
  const incomplete = rekapData.some((r) => r.target === null)
  const totalTarget = sumMoney(rekapData.map((r) => r.target ?? 0))
  const totalRealisasi = sumMoney(rekapData.map((r) => r.realisasiTotal))
  const totalPct = achievement(totalRealisasi, totalTarget)
  const sisaTotal = sumMoney([totalTarget, -totalRealisasi])

  return (
    <div className="work-stack work-target">
      <Heading
        title="Target & realisasi"
        note={`${rekapError ? '' : (rekapRes?.data.cakupan ?? (isAdmin ? 'Semua OPD' : 'OPD saya'))} · Final aktif untuk jenis yang punya target.`}
      >
        <div className="sd-group">
          <Field label="Tahun">
            <select value={tahun} onChange={(e) => setTahun(+e.target.value)}>
              {yearOptions.map((y) => (
                <option key={y} value={y}>
                  {y}
                  {Object.keys(drafts[y] ?? {}).length ? ' · draf' : ''}
                </option>
              ))}
            </select>
          </Field>
          <Button aria-label="Muat ulang" onClick={handleRefresh}>
            <RefreshCw />
          </Button>
          {isAdmin && (
            <Button
              aria-expanded={showInputPanel}
              tone="primary"
              onClick={() => setShowInputPanel(!showInputPanel)}
            >
              {showInputPanel ? 'Tutup editor' : 'Atur target'}
            </Button>
          )}
        </div>
      </Heading>
      {!rekapError && !!rekapData.length && (
        <Totals
          items={[
            [`Target ${tahun}`, incomplete ? 'Belum lengkap' : amount(totalTarget)],
            [`Realisasi s/d ${namaBulan} ${tahun}`, amount(totalRealisasi)],
            [
              'Pencapaian',
              incomplete
                ? 'Belum tersedia'
                : `${totalPct.toLocaleString('id-ID', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}%`,
            ],
            [
              !incomplete && sisaTotal < 0 ? 'Melebihi target' : 'Sisa target',
              incomplete ? 'Belum tersedia' : amount(Math.abs(sisaTotal)),
            ],
          ]}
        />
      )}
      {incomplete && !rekapError && (
        <Notice>
          Alokasi OPD belum lengkap. Persentase dan sisa gabungan menunggu penetapan admin.
        </Notice>
      )}
      {isAdmin &&
        !targetsError &&
        existingTargets.some(
          (t) => t.stale || !t.allocated || t.alokasi.some((o) => o.nominal === null)
        ) && (
          <Notice>
            Ada target yang belum dialokasikan atau perlu diperiksa. Buka Atur target.
          </Notice>
        )}
      {isAdmin && showInputPanel && !targetsError && !!existingTargets.length && (
        <section className="work-sheet">
          <h2>Alokasi per OPD · {tahun}</h2>
          <small>
            Masukkan bagian setiap OPD sesuai keputusan. Jumlahnya harus sama dengan target
            gabungan.
          </small>
          {existingTargets.map((t) => (
            <Allocation
              key={JSON.stringify(t)}
              item={t}
              onSaved={() => {
                setShowInputPanel(false)
                handleRefresh()
              }}
            />
          ))}
        </section>
      )}
      {isAdmin &&
        showInputPanel &&
        (targetsError ? (
          <Feedback kind="error" retry={() => retryTargets()}>
            Target gagal dimuat.
          </Feedback>
        ) : targetsLoading ? (
          <Feedback kind="loading">Memuat target…</Feedback>
        ) : (
          <InputTargetPanel
            key={tahun}
            tahun={tahun}
            targets={existingTargets}
            changes={drafts[tahun] ?? {}}
            setChanges={(c) => setDrafts((prev) => ({ ...prev, [tahun]: c }))}
            onSaved={() => {
              setDrafts((prev) => ({ ...prev, [tahun]: {} }))
              setShowInputPanel(false)
              handleRefresh()
            }}
          />
        ))}
      <section className="work-sheet">
        <h2>Penerimaan bulanan</h2>
        <small>Januari hingga Desember {tahun} · Geser tabel untuk membaca semua bulan.</small>
        {matrixError ? (
          <Feedback kind="error" retry={() => refetchMatrix()}>
            Matriks gagal dimuat.
          </Feedback>
        ) : (
          <TabelMatrix
            data={matrixData}
            tahun={tahun}
            loading={matrixLoading}
            onExportExcel={() => handleExport('matrix', 'excel')}
            onExportPdf={() => handleExport('matrix', 'pdf')}
          />
        )}
      </section>
      <section className="work-sheet">
        <h2>
          Rekap sampai {namaBulan} {tahun}
        </h2>
        <small>
          {tahun < serverYear
            ? 'Realisasi Januari hingga Desember.'
            : tahun > serverYear
              ? 'Tahun mendatang hanya memuat rencana. Realisasi masih nol.'
              : 'Berdasarkan tanggal setor sampai hari ini.'}
        </small>
        {rekapError ? (
          <Feedback kind="error" retry={() => refetchRekap()}>
            Rekap gagal dimuat.
          </Feedback>
        ) : (
          <TabelRekap
            data={rekapData}
            tahun={tahun}
            namaBulan={namaBulan}
            loading={rekapLoading}
            onExportExcel={() => handleExport('rekap', 'excel')}
            onExportPdf={() => handleExport('rekap', 'pdf')}
          />
        )}
      </section>
    </div>
  )
}
