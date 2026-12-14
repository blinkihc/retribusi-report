import { useQuery } from '@tanstack/react-query'
import {
  ArrowRight,
  Calendar,
  CalendarDays,
  CalendarRange,
  FileCheck2,
  Plus,
  Wallet,
} from 'lucide-react'
import type { CSSProperties } from 'react'
import { Link } from 'react-router-dom'
import { tabs } from '../components/LaporanRetribusi/register'
import { amount, Heading, Readout } from '../components/sisretda/Workspace'
import { api } from '../lib/api/client'
import { getStoredUser } from '../lib/auth/storage'

type Stats = {
  period: { year: number; month: number; today: string; weekStart: string; yearStart: string }
  dailyRevenue: number
  dailyGrowth: number // API only, not shown in the dashboard
  weeklyRevenue: number
  weeklyGrowth: number // API only, not shown in the dashboard
  monthlyRevenue: number
  monthlyGrowth: number // API only, not shown in the dashboard
  totalRevenue: number
  totalReports: number
}
type Recent = {
  id: number | string
  nomorLaporan: string
  nominal: number | string
  jenisRetribusi: { nama: string | null } | null
  opd: { nama: string | null } | null
}
type Entry = {
  total: number
  date?: string
  month?: number
  year?: number
  nama?: string
  kategori?: string
  opdNama?: string
  count?: number
}
const register = '/dashboard/laporan-retribusi'
const finalTab = tabs.find((t) => t.status === 'verified')?.id
const month = (n: number) => new Date(2000, n - 1).toLocaleString('id-ID', { month: 'long' })
function Metrics({ s }: { s: Stats }) {
  const items = [
    ['today', 'Hari ini', amount(s.dailyRevenue), CalendarDays],
    ['week', 'Minggu ini', amount(s.weeklyRevenue), CalendarRange],
    ['month', 'Bulan ini', amount(s.monthlyRevenue), Calendar],
    ['total', 'Total pendapatan', amount(s.totalRevenue), Wallet],
    ['reports', 'Total laporan', s.totalReports.toLocaleString('id-ID'), FileCheck2],
  ] as const
  // One shared size for the row, derived from the longest amount, so long figures stay whole.
  const length = Math.max(...items.map(([, , value]) => String(value).length))
  return (
    <dl className="work-metrics" style={{ '--len': length } as CSSProperties}>
      {items.map(([key, title, value, Icon]) => (
        <div key={key} data-metric={key}>
          <dt>
            <Icon aria-hidden size={16} />
            {title}
          </dt>
          <dd>{value}</dd>
        </div>
      ))}
    </dl>
  )
}
function useSection<T>(name: string, read: () => Promise<{ data: T; success: boolean }>) {
  const user = getStoredUser()
  return useQuery({
    queryKey: ['dashboard-home', user?.id, user?.role, name],
    queryFn: async () => {
      const result = await read()
      if (!result.success || result.data == null) throw Error('Data tidak tersedia')
      return result.data
    },
    refetchInterval: 300000,
    retry: false,
    staleTime: 0,
  })
}
function Breakdown({
  name,
  title,
  read,
  scope,
}: {
  name: string
  title: string
  read: () => Promise<{ data: Entry[]; success: boolean }>
  scope: string
}) {
  const query = useSection<Entry[]>(name, read)
  const rows = query.data ?? []
  const max = Math.max(...rows.map((r) => r.total), 1)
  const daily = name === 'daily'
  const label = (r: Entry) =>
    r.date
      ? new Date(`${r.date}T12:00:00`).toLocaleDateString('id-ID', {
          day: 'numeric',
          month: 'short',
          year: 'numeric',
        })
      : r.month
        ? `${month(r.month)} ${r.year}`
        : r.opdNama || r.nama || r.kategori || 'Tanpa kategori'
  return (
    <section className="work-sheet">
      <h2>{title}</h2>
      <small>
        {scope}
        {daily && rows.length > 0 && ` · ${label(rows[0])} sampai ${label(rows[rows.length - 1])}`}
      </small>
      <Readout
        query={query}
        empty={
          (!rows.length || (daily && !rows.some((r) => r.count))) &&
          'Belum ada laporan Final untuk cakupan ini.'
        }
      >
        {daily && (
          <div className="work-plot" aria-hidden>
            {rows.map((r) => (
              <span
                key={r.date}
                title={`${label(r)} · ${amount(r.total)}`}
                style={{ height: `${(100 * r.total) / max}%` }}
              />
            ))}
          </div>
        )}
        {daily && rows.length > 0 && (
          <div className="sd-row">
            <small>{label(rows[0])}</small>
            <small>{label(rows[rows.length - 1])}</small>
          </div>
        )}
        <div className={daily ? 'work-days' : ''} tabIndex={daily ? 0 : undefined}>
          {rows.map((r) => (
            <div className="work-bar" key={label(r)}>
              <span>{label(r)}</span>
              <b>{daily && !r.count ? 'Tanpa laporan' : amount(r.total)}</b>
              {!daily && (
                <i aria-hidden>
                  <span style={{ width: `${(100 * r.total) / max}%` }} />
                </i>
              )}
            </div>
          ))}
        </div>
      </Readout>
    </section>
  )
}
export default function DashboardHomePage() {
  const admin = getStoredUser()?.role === 'admin'
  const stats = useSection<Stats>('stats', api.getDashboardStats)
  const s = stats.data
  // Same server scope and day boundary as the cards (no browser date). Both sections load
  // on their own, so one failing does not hide the other. Active Final reports only, so
  // every row opens in the Final tab of the register.
  const recent = useSection<Recent[]>('recent', () => api.getRecentReports(5))
  const task = admin ? 'final' : 'ditolak'
  const scope = 'Semua tahun'
  return (
    <div className="work-stack work-home">
      <Heading
        title="Dasbor"
        note={<>{admin ? 'Laporan Final' : 'Laporan Final saya'} · Total sejak 1 Januari</>}
      >
        <div className="sd-group">
          {!admin && (
            <Link className="sd-btn" to={`${register}?tab=draft`}>
              Draf saya
            </Link>
          )}
          <Link className={`sd-btn ${admin ? 'primary' : ''}`} to={`${register}?tab=${task}`}>
            {admin ? 'Buka antrean verifikasi' : 'Lihat yang ditolak'}
            <ArrowRight />
          </Link>
          {!admin && (
            <Link className="sd-btn primary" to={`${register}/create`}>
              <Plus />
              Buat laporan
            </Link>
          )}
        </div>
      </Heading>
      <Readout query={stats}>{s && <Metrics s={s} />}</Readout>
      <section className="work-sheet">
        <div className="sd-row">
          <h2>Laporan terbaru</h2>
          <Link className="sd-btn quiet" to={`${register}?tab=disetujui`}>
            Buka daftar <ArrowRight />
          </Link>
        </div>
        <Readout query={recent} empty={!recent.data?.length && 'Belum ada laporan Final.'}>
          {recent.data?.map((r) => (
            <Link
              className="work-report"
              key={r.id}
              to={`${register}?tab=${finalTab}`}
              state={{ report: { id: r.id, number: r.nomorLaporan } }}
            >
              <b>
                <span className="work-sr">Laporan Final </span>
                {r.nomorLaporan}
              </b>
              <span>
                {r.jenisRetribusi?.nama}
                <small>{r.opd?.nama}</small>
              </span>
              <strong>{amount(r.nominal)}</strong>
              <ArrowRight size={16} />
            </Link>
          ))}
        </Readout>
      </section>
      <div className="work-columns">
        <Breakdown
          name="daily"
          title="Penerimaan harian"
          scope="30 hari terakhir"
          read={() => api.getRevenueTrendDaily(30)}
        />
        <Breakdown
          name="monthly"
          title="Penerimaan bulanan"
          scope="Bulan dengan laporan sejak enam bulan lalu"
          read={() => api.getRevenueTrend(6)}
        />
        <Breakdown name="opd" title="10 OPD teratas" scope={scope} read={api.getOPDRevenue} />
        <Breakdown name="type" title="5 jenis teratas" scope={scope} read={api.getTopRetribusi} />
        <Breakdown
          name="category"
          title="Per kategori"
          scope={scope}
          read={api.getCategoryRevenue}
        />
      </div>
    </div>
  )
}
