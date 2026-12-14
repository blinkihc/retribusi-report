import { Directory } from '../components/sisretda/Directory'
import { relationPage } from '../components/sisretda/relations'
import {
  deleteOPDPelayanan,
  getOPDPelayananList,
  type OPDPelayanan,
} from '../lib/api/opd-pelayanan'
import { businessZone } from '../lib/business-time'
export default function OPDPelayananListPage() {
  return (
    <Directory<OPDPelayanan>
      path="opd-pelayanan"
      title="Relasi OPD dan pelayanan"
      label="relasi"
      load={async (f) => relationPage((await getOPDPelayananList()).data, f)}
      remove={(r) => deleteOPDPelayanan(r.id)}
      describe={(r) => `${r.opdKode} · ${r.jenisRetribusiNama}`}
      columns={[
        {
          label: 'OPD',
          sort: 'kode',
          cell: (r) => (
            <>
              <b>{r.opdKode}</b>
              <small>{r.opdNama}</small>
            </>
          ),
        },
        {
          label: 'Jenis retribusi',
          sort: 'jenis',
          cell: (r) => (
            <>
              {r.jenisRetribusiNama}
              <small>{r.jenisRetribusiKode}</small>
            </>
          ),
        },
        { label: 'Pelayanan', cell: (r) => r.deskripsi || 'Belum diisi' },
        { label: 'Kategori', cell: (r) => r.kategori || 'Belum diisi' },
        {
          label: 'Dibuat',
          sort: 'createdAt',
          cell: (r) =>
            new Date(r.createdAt).toLocaleDateString('id-ID', { timeZone: businessZone }),
        },
      ]}
    />
  )
}
