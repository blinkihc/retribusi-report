import { useQuery } from '@tanstack/react-query'
import {
  ArrowLeft,
  Check,
  Download,
  ExternalLink,
  Maximize2,
  Pencil,
  Send,
  Trash2,
} from 'lucide-react'
import { useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { useProof } from '../../hooks/use-proof'
import {
  getLaporanRetribusiDetail,
  type LaporanRetribusi as Report,
} from '../../lib/api/laporan-retribusi'
import { businessStamp as formatDateTime } from '../../lib/business-time'
import { formatDate } from '../../lib/utils'
import { Button, Feedback, Layer, Notice } from '../sisretda'
import { type Action, rupiah, tabs } from './register'

export type ReportActions = {
  origin: { key: string; search: string }
  admin: boolean
  decide: (action: Action, rows: Report[]) => void
  download: (id: number) => void
  downloading: boolean
}
export function Actions({
  r,
  actions,
  detail = false,
}: {
  r: Report
  actions: ReportActions
  detail?: boolean
}) {
  const { decide, admin, download, downloading } = actions
  if (r.status === 'verified')
    return (
      <Button onClick={() => download(r.id)} disabled={downloading}>
        <Download />
        Unduh PDF
      </Button>
    )
  if (r.status === 'submitted')
    return admin && detail ? (
      <>
        <Button tone="danger" onClick={() => decide('reject', [r])}>
          Tolak
        </Button>
        <Button tone="primary" onClick={() => decide('verify', [r])}>
          <Check />
          Setujui laporan
        </Button>
      </>
    ) : null
  return (
    <>
      <Link
        className={`sd-btn ${r.status === 'rejected' ? 'primary' : 'base'}`}
        state={{ origin: actions.origin }}
        to={`/dashboard/laporan-retribusi/edit/${r.id}`}
      >
        <Pencil />
        {r.status === 'rejected' ? 'Perbaiki laporan' : 'Edit'}
      </Link>
      {r.status === 'draft' && (
        <>
          <Button tone="danger" onClick={() => decide('delete', [r])}>
            <Trash2 />
            Hapus draf
          </Button>
          <Button tone="primary" onClick={() => decide('submit', [r])}>
            <Send />
            Kirim
          </Button>
        </>
      )}
    </>
  )
}

function Proof({ r }: { r: Report }) {
  const { url, pdf, failed, reload } = useProof(r)
  const [hasZoomed, setHasZoomed] = useState(false)
  const [error, setError] = useState(false),
    [zoom, setZoom] = useState(false),
    [attempt, retry] = useState(0)
  const preview = useRef<HTMLDivElement>(null)
  if (!url)
    return failed ? (
      <Notice>
        Bukti gagal dimuat. <Button onClick={reload}>Coba lagi</Button>
      </Notice>
    ) : (
      <Notice>{r.fileBukti ? 'Memuat bukti…' : 'Tidak ada lampiran.'}</Notice>
    )
  const original = (
    <a className="sd-btn quiet" href={url} target="_blank" rel="noreferrer">
      Buka bukti asli
      <ExternalLink />
    </a>
  )
  function media() {
    return pdf ? (
      <object key={attempt} type="application/pdf" data={url} aria-label="Pratinjau bukti PDF">
        <p>Pratinjau PDF tidak tersedia. Gunakan tautan bukti asli.</p>
      </object>
    ) : (
      <img
        width="720"
        height="900"
        key={attempt}
        src={url}
        alt={`Bukti setor ${r.nomorLaporan}`}
        onError={() => setError(true)}
      />
    )
  }
  return (
    <div className="lr-proof">
      <div className="sd-row">
        <h3>Bukti setor</h3>
        {!error && (
          <Button
            tone="quiet"
            onClick={() => {
              setHasZoomed(true)
              setZoom(true)
            }}
          >
            <Maximize2 />
            Perbesar
          </Button>
        )}
      </div>
      <div ref={preview}>
        {error ? (
          <Feedback
            kind="error"
            retry={() => {
              retry((i) => i + 1)
              setError(false)
            }}
          >
            Pratinjau gagal dimuat.
          </Feedback>
        ) : (
          media()
        )}
      </div>
      {original}
      <Layer
        kind="zoom"
        title="Bukti setor"
        anchor={preview.current}
        open={zoom}
        onDismiss={() => setZoom(false)}
      >
        {error ? <Notice error>Pratinjau gagal dimuat.</Notice> : hasZoomed && media()}
        {original}
      </Layer>
    </div>
  )
}

export function ReportDetail({
  open,
  source,
  anchor,
  close,
  actions,
  owner,
  reload,
  downloadError,
}: {
  open: boolean
  source: Report
  anchor: HTMLElement
  close: () => void
  actions: ReportActions
  owner: string
  reload: () => void
  downloadError: boolean
}) {
  const { data, isError, isFetching, refetch } = useQuery({
    queryKey: ['laporan-retribusi-detail', owner, source.id],
    queryFn: ({ signal }) => getLaporanRetribusiDetail(source.id, signal),
    enabled: open,
    staleTime: 0,
    retry: false,
  })
  const r = data?.data
  const stale =
    r?.updatedAt !== source.updatedAt || r?.status !== source.status || r?.id !== source.id
  const check = actions.admin && source.status === 'submitted'
  return (
    <Layer
      kind="detail"
      open={open}
      anchor={anchor}
      onDismiss={close}
      title={check ? 'Periksa laporan' : 'Detail laporan'}
    >
      {isFetching ? (
        <Feedback kind="loading">Memuat laporan…</Feedback>
      ) : isError || !r ? (
        <Feedback kind="error" retry={() => refetch()}>
          Detail gagal dimuat.
        </Feedback>
      ) : stale ? (
        <Feedback
          kind="error"
          retry={() => {
            close()
            reload()
          }}
        >
          Status berubah. Perbarui daftar untuk melanjutkan.
        </Feedback>
      ) : (
        <>
          <div className="sd-row lr-summary">
            <span>{r.nomorLaporan}</span>
            <strong className={r.status}>
              {r.status === 'submitted'
                ? 'Menunggu verifikasi'
                : tabs.find((t) => t.status === r.status)?.label}
            </strong>
          </div>
          <div className="lr-split">
            <div>
              <div className="lr-identity">
                <h3>{r.jenisRetribusiNama}</h3>
                <p>{r.opdNama}</p>
              </div>
              <div className="sd-row lr-values">
                <div>
                  Tanggal setor
                  <strong>{formatDate(r.tanggalSetor.slice(0, 10), 'd MMM yyyy')}</strong>
                </div>
                <div>
                  Nominal laporan<strong>{rupiah([r])}</strong>
                </div>
              </div>
              {r.status === 'rejected' && (
                <Notice error>
                  <b>Alasan penolakan</b>
                  <p>{r.rejectionReason || 'Alasan tidak tersedia.'}</p>
                </Notice>
              )}
              <dl>
                <dt>Keterangan</dt>
                <dd>{r.keterangan?.trim() || 'Tidak ada keterangan'}</dd>
                <dt>Dibuat oleh</dt>
                <dd>
                  {r.submittedByName || 'Tidak tersedia'} · {formatDateTime(r.createdAt)}
                </dd>
                {r.submittedAt && (
                  <>
                    <dt>Dikirim</dt>
                    <dd>{formatDateTime(r.submittedAt)}</dd>
                  </>
                )}
                {r.verifiedAt && (
                  <>
                    <dt>Keputusan</dt>
                    <dd>{formatDateTime(r.verifiedAt)}</dd>
                  </>
                )}
                <dt>Terakhir diubah</dt>
                <dd>{formatDateTime(r.updatedAt)}</dd>
              </dl>
            </div>
            <Proof key={r.id} r={r} />
          </div>
          {check && (
            <p className="lr-reminder">
              Cocokkan tanggal dan nominal dengan bukti setor sebelum menyetujui.
            </p>
          )}
          {downloadError && <Notice error>Unduhan gagal. Silakan coba lagi.</Notice>}
          <div className="sd-row lr-actions">
            <Button tone="quiet" onClick={close}>
              <ArrowLeft />
              Kembali ke daftar
            </Button>
            <div className="sd-group">
              <Actions r={r} actions={actions} detail />
            </div>
          </div>
        </>
      )}
    </Layer>
  )
}
