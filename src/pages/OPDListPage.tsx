import { Directory } from '../components/sisretda/Directory'
import { getOPDList, deleteOPD, type OPD, type OPDListParams } from '../lib/api/opd'
export default function OPDListPage() {
  return (
    <Directory<OPD>
      path="opd"
      title="Organisasi perangkat daerah"
      label="OPD"
      load={(f) => getOPDList({ ...f, limit: 10, sortBy: f.sortBy as OPDListParams['sortBy'] })}
      remove={(r) => deleteOPD(r.kode)}
      code={(r) => r.kode}
      describe={(r) => `${r.kode} · ${r.nama}`}
      columns={[
        { label: 'Kode', sort: 'kode', cell: (r) => <b>{r.kode}</b> },
        {
          label: 'Nama OPD',
          sort: 'nama',
          cell: (r) => (
            <>
              {r.nama}
              <small>{r.telepon}</small>
            </>
          ),
        },
        { label: 'Alamat', cell: (r) => r.alamat || 'Belum diisi' },
        { label: 'Kepala OPD', cell: (r) => r.kepala || 'Belum diisi' },
        {
          label: 'Status',
          cell: (r) => <span className="work-status">{r.isActive ? 'Aktif' : 'Tidak aktif'}</span>,
        },
      ]}
    />
  )
}
