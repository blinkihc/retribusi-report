import { HardDrive, Trash2 } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { useDevice } from '../../hooks/use-device'
import { changedEvent, type Item } from '../../lib/auth/device'
import { businessClock, businessZone } from '../../lib/business-time'
import { Button } from '../sisretda'
import { rupiah } from './register'
import './device.css'

const shortDate = new Intl.DateTimeFormat('id-ID', {
  timeZone: businessZone,
  day: 'numeric',
  month: 'short',
  year: 'numeric',
})
export default function DeviceDrafts() {
  const { vault, failed, retry } = useDevice()
  const [items, setItems] = useState<Item[]>([])
  const [problem, setProblem] = useState('')
  const [confirm, setConfirm] = useState<Item>()
  useEffect(() => {
    if (!vault) return
    let live = true
    let latest = 0
    const update = () => {
      const n = ++latest
      vault
        .list()
        .then((rows) => {
          if (live && n === latest) setItems(rows)
        })
        .catch(() => {
          if (live) setProblem('Draf perangkat tidak dapat dibaca. Periksa izin penyimpanan.')
        })
    }
    const other = (e: StorageEvent) => {
      if (e.key?.startsWith(vault.space)) update()
    }
    update()
    window.addEventListener('storage', other)
    window.addEventListener('focus', update)
    window.addEventListener(changedEvent, update)
    return () => {
      live = false
      window.removeEventListener('storage', other)
      window.removeEventListener('focus', update)
      window.removeEventListener(changedEvent, update)
    }
  }, [vault])
  async function remove(item: Item) {
    try {
      await vault?.remove(item)
      setProblem('')
    } catch {
      setProblem('Draf berubah atau tidak dapat dihapus. Muat ulang sebelum mencoba lagi.')
    }
    setConfirm(undefined)
  }
  return (
    <>
      <section className="device-panel" aria-label="Draf di perangkat ini">
        <h2>
          <HardDrive size={18} /> Draf di perangkat ini
        </h2>
        {failed || problem ? (
          <div role="alert">
            {problem || 'Draf tidak dapat dibuka. Periksa koneksi dan OPD akun.'}{' '}
            <Button
              onClick={() => {
                setProblem('')
                retry()
              }}
            >
              Coba lagi
            </Button>
          </div>
        ) : !vault ? (
          <p>Membuka draf…</p>
        ) : !items.length ? (
          <p>Belum ada isian yang tersimpan di peramban ini.</p>
        ) : (
          <>
            <p>Tersimpan di peramban ini. Tidak dikirim otomatis.</p>
            {items.map((item) => {
              const { fields, at, label, step, proof, missing, reportId } = item.info
              const target = reportId ? `edit/${reportId}` : 'create'
              return (
                <article key={item.id}>
                  <div>
                    <strong>
                      {label} {fields.nominal && ` · ${rupiah([fields])}`}
                    </strong>
                    {fields.keterangan && <p className="device-note">{fields.keterangan}</p>}
                    <p>
                      {shortDate.format(at)} · {businessClock(new Date(at))} WIB ·{' '}
                      <span className="whitespace-nowrap">Langkah {step}/3</span>
                    </p>
                    <p>
                      {missing
                        ? 'Pilih ulang bukti'
                        : proof
                          ? 'Bukti tersimpan'
                          : reportId
                            ? 'Periksa bukti di server'
                            : 'Tanpa bukti'}
                    </p>
                  </div>
                  {confirm?.id === item.id ? (
                    <div>
                      <strong>Hapus isian dan bukti di perangkat ini?</strong>
                      <div className="sd-group">
                        <Button onClick={() => setConfirm(undefined)}>Batal</Button>
                        <Button tone="danger" onClick={() => remove(confirm)}>
                          Ya, hapus
                        </Button>
                      </div>
                    </div>
                  ) : (
                    <div className="sd-group">
                      <Link
                        className="sd-btn primary"
                        to={`/dashboard/laporan-retribusi/${target}?device=${item.id}`}
                      >
                        Lanjutkan
                      </Link>
                      <Button
                        aria-label={`Hapus draf perangkat ${label}`}
                        onClick={() => setConfirm(item)}
                      >
                        <Trash2 />
                        Hapus
                      </Button>
                    </div>
                  )}
                </article>
              )
            })}
          </>
        )}
      </section>
      <h2 className="server-heading">Draf di server</h2>
    </>
  )
}
