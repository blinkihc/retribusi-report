import { Directory } from '../components/sisretda/Directory'
import {
  getJenisRetribusiList,
  deleteJenisRetribusi,
  type JenisRetribusi,
  type JenisRetribusiListParams,
} from '../lib/api/jenis-retribusi'
export default function JenisRetribusiListPage() {
  return (
    <Directory<JenisRetribusi>
      path="jenis-retribusi"
      title="Jenis retribusi"
      label="jenis"
      load={(f) =>
        getJenisRetribusiList({
          ...f,
          limit: 10,
          sortBy: f.sortBy as JenisRetribusiListParams['sortBy'],
        })
      }
      remove={(r) => deleteJenisRetribusi(r.kode)}
      code={(r) => r.kode}
      describe={(r) => `${r.kode} · ${r.nama}`}
      columns={[
        { label: 'Kode', sort: 'kode', cell: (r) => <b>{r.kode}</b> },
        { label: 'Jenis retribusi', sort: 'nama', cell: (r) => r.nama },
        { label: 'Kategori', sort: 'kategori', cell: (r) => r.kategori || 'Belum diisi' },
        {
          label: 'Pelayanan',
          cell: (r) =>
            r.deskripsi?.trim() || (
              <span className="work-status submitted">Pelayanan belum diisi</span>
            ),
        },
        { label: 'Status', cell: (r) => (r.isActive ? 'Aktif' : 'Tidak aktif') },
      ]}
    />
  )
}
