import { useQuery } from '@tanstack/react-query'
import { Download } from 'lucide-react'
import { useState } from 'react'
import { apiClient } from '@/lib/api/client'
import { Button, Feedback, Field, Notice } from '../components/sisretda'
import { amount, Choices, Heading, Readout, Totals } from '../components/sisretda/Workspace'
import {
  getRekapByJenisPelayanan,
  getRekapByKategori,
  getRekapByOPD,
  getReportSummary,
} from '../lib/api/reports'

type RekapType = 'opd' | 'kategori' | 'jenis-pelayanan'

export default function ReportsPage() {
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

  const [selectedMonth, setSelectedMonth] = useState(currentDate.getMonth() + 1)
  const [selectedYear, setSelectedYear] = useState(currentDate.getFullYear())
  const [rekapType, setRekapType] = useState<RekapType>('opd')
  // Fetch summary statistics
  const summary = useQuery({
    retry: false,
    queryKey: ['report-summary', selectedMonth, selectedYear],
    queryFn: () => getReportSummary({ month: selectedMonth, year: selectedYear }),
  })

  // Fetch rekap by OPD
  const rekapByOPD = useQuery({
    retry: false,
    queryKey: ['rekap-by-opd', selectedMonth, selectedYear],
    queryFn: () => getRekapByOPD({ month: selectedMonth, year: selectedYear }),
    enabled: rekapType === 'opd',
  })

  // Fetch rekap by Kategori
  const rekapByKategori = useQuery({
    retry: false,
    queryKey: ['rekap-by-kategori', selectedMonth, selectedYear],
    queryFn: () => getRekapByKategori({ month: selectedMonth, year: selectedYear }),
    enabled: rekapType === 'kategori',
  })

  // Fetch rekap by Jenis Pelayanan
  const rekapByJenisPelayanan = useQuery({
    retry: false,
    queryKey: ['rekap-by-jenis-pelayanan', selectedMonth, selectedYear],
    queryFn: () => getRekapByJenisPelayanan({ month: selectedMonth, year: selectedYear }),
    enabled: rekapType === 'jenis-pelayanan',
  })

  const months = [
    { value: 1, label: 'Januari' },
    { value: 2, label: 'Februari' },
    { value: 3, label: 'Maret' },
    { value: 4, label: 'April' },
    { value: 5, label: 'Mei' },
    { value: 6, label: 'Juni' },
    { value: 7, label: 'Juli' },
    { value: 8, label: 'Agustus' },
    { value: 9, label: 'September' },
    { value: 10, label: 'Oktober' },
    { value: 11, label: 'November' },
    { value: 12, label: 'Desember' },
  ]

  const years = Array.from({ length: 5 }, (_, i) => currentDate.getFullYear() - i)

  const [failed, setFailed] = useState(false)
  const [busy, setBusy] = useState(false)
  const handleExport = async (format: 'excel' | 'pdf') => {
    setFailed(false)
    setBusy(true)
    try {
      const token = localStorage.getItem('auth_token')
      const url = `/api/reports/export/${format}?type=${rekapType}&month=${selectedMonth}&year=${selectedYear}`

      const response = await fetch(url, {
        headers: {
          Authorization: `Bearer ${token}`,
        },
      })

      if (!response.ok) {
        throw new Error('Export failed')
      }

      // Create blob and download
      const blob = await response.blob()
      if (token !== localStorage.getItem('auth_token')) return
      const downloadUrl = window.URL.createObjectURL(blob)
      const link = document.createElement('a')
      link.href = downloadUrl

      // Get filename from Content-Disposition header or generate one
      const contentDisposition = response.headers.get('Content-Disposition')
      let filename = `Rekap_${rekapType}_${selectedMonth}_${selectedYear}.${format === 'excel' ? 'xlsx' : 'pdf'}`
      if (contentDisposition) {
        const filenameMatch = contentDisposition.match(/filename="(.+)"/)
        if (filenameMatch) {
          filename = filenameMatch[1]
        }
      }

      link.download = filename
      document.body.appendChild(link)
      link.click()
      document.body.removeChild(link)
      window.URL.revokeObjectURL(downloadUrl)
    } catch {
      setFailed(true)
    } finally {
      setBusy(false)
    }
  }
  const query =
    rekapType === 'opd'
      ? rekapByOPD
      : rekapType === 'kategori'
        ? rekapByKategori
        : rekapByJenisPelayanan
  const rows = query.data?.data
  const totals = summary.data?.data
  const groupCount = rows?.reduce((n, r) => n + r.jumlahLaporan, 0)
  const period = `${months[selectedMonth - 1].label} ${selectedYear}`
  return (
    <div className="work-stack">
      <Heading
        title="Rekap laporan"
        note={`${period} · Final aktif menurut tanggal setor sampai hari ini`}
      >
        <div className="sd-group">
          <Field label="Bulan">
            <select
              disabled={busy}
              value={selectedMonth}
              onChange={(e) => {
                setFailed(false)
                setSelectedMonth(Number(e.target.value))
              }}
            >
              {months.map((m) => (
                <option key={m.value} value={m.value}>
                  {m.label}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Tahun">
            <select
              disabled={busy}
              value={selectedYear}
              onChange={(e) => {
                setFailed(false)
                setSelectedYear(Number(e.target.value))
              }}
            >
              {years.map((y) => (
                <option key={y}>{y}</option>
              ))}
            </select>
          </Field>
        </div>
      </Heading>
      <Readout
        query={summary}
        empty={totals?.totalLaporan === 0 && `Belum ada laporan pada ${period}.`}
      >
        {totals && (
          <Totals
            items={[
              ['Penerimaan', amount(totals.totalNominal)],
              ['Jumlah laporan', totals.totalLaporan],
              ['Jumlah OPD', totals.jumlahOPD],
            ]}
          />
        )}
      </Readout>
      <Choices<RekapType>
        label="Kelompok rekap"
        options={[
          { id: 'opd', label: 'OPD' },
          { id: 'kategori', label: 'Kategori' },
          { id: 'jenis-pelayanan', label: 'Pelayanan' },
        ]}
        value={rekapType}
        select={(k) => {
          if (!busy) {
            setFailed(false)
            setRekapType(k)
          }
        }}
      />
      <section className="work-sheet">
        <div className="sd-row">
          <div>
            <h2>Rincian {period}</h2>
            {rekapType !== 'opd' && (
              <small>Isian kosong tetap dihitung dalam kelompok tersendiri.</small>
            )}
            {groupCount !== undefined &&
              totals &&
              groupCount !== totals.totalLaporan &&
              !query.isError &&
              !summary.isError && (
                <small role="status">
                  Rincian mencakup {groupCount} dari {totals.totalLaporan} laporan pada ringkasan.
                </small>
              )}
          </div>
          <div className="sd-group">
            {(['excel', 'pdf'] as const).map((f) => (
              <Button
                key={f}
                disabled={!rows?.length || busy || query.isError}
                onClick={() => handleExport(f)}
              >
                <Download />
                {f === 'pdf' ? 'PDF' : 'Excel'}
              </Button>
            ))}
          </div>
        </div>
        {failed && <Notice error>Unduhan gagal. Coba ulangi ekspor.</Notice>}
        <Readout query={query} empty={!rows?.length && `Tidak ada rincian untuk ${period}.`}>
          <div
            className="work-scroll report-breakdown"
            // biome-ignore lint/a11y/noNoninteractiveTabindex: keyboard access when the table overflows at high zoom
            tabIndex={0}
            role="region"
            aria-label="Rincian rekap"
          >
            <table>
              <thead>
                <tr>
                  <th className="text-left">
                    {rekapType === 'opd'
                      ? 'OPD'
                      : rekapType === 'kategori'
                        ? 'Kategori'
                        : 'Pelayanan'}
                  </th>
                  <th className="number">Laporan</th>
                  <th className="number">Nominal</th>
                </tr>
              </thead>
              <tbody>
                {rows?.map((r, i) => (
                  <tr key={i}>
                    <td className="min-w-40">
                      {'opdNama' in r ? (
                        <>
                          {r.opdNama}
                          <small>{r.opdKode}</small>
                        </>
                      ) : 'jenisPelayanan' in r ? (
                        <>
                          {r.jenisPelayanan || 'Tanpa jenis pelayanan'}
                          <small>{r.kategori}</small>
                        </>
                      ) : (
                        r.kategori || 'Tanpa kategori'
                      )}
                    </td>
                    <td className="number">
                      {r.jumlahLaporan}
                      <span className="report-count" aria-hidden="true">
                        {' '}
                        laporan
                      </span>
                    </td>
                    <td className="number">{amount(r.totalNominal)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Readout>
      </section>
    </div>
  )
}
