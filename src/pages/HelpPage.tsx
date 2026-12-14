import { ChevronDown, Printer } from 'lucide-react'
import { useState } from 'react'
import { Link } from 'react-router-dom'
import { Button } from '../components/sisretda'
import { Choices, Heading } from '../components/sisretda/Workspace'
import { getStoredUser } from '../lib/auth/storage'

const common = [
  [
    'Bagaimana membuat laporan?',
    'Pilih Buat, lalu tentukan instansi, kategori, pelayanan dan jenis retribusi. Isi tanggal setor, nominal dan keterangan di Rincian. Periksa lampiran di Bukti. Simpan sebagai draf jika belum siap dikirim.',
  ],
  [
    'Bagaimana jika internet atau listrik terputus?',
    'Setiap perubahan disimpan otomatis di peramban ini. Periksa waktu tersimpan dan status bukti. Setelah terhubung, masuk dengan akun dan OPD yang sama, buka Laporan retribusi → Draf → Draf di perangkat ini, lalu pilih Lanjutkan. Pilih ulang bukti jika diminta. Simpan draf di server atau Kirim saat siap. Jika jawaban server terputus, coba tombol yang sama pada draf itu. Jangan buat laporan baru.',
  ],
  [
    'Apakah draf perangkat bisa hilang?',
    'Perubahan yang masih diproses saat listrik padam bisa hilang. Mode privat, ruang penuh atau menghapus data situs bisa menghilangkan draf. Simpan di server saat bisa. Keluar dari akun di komputer bersama. Hapus draf perangkat hanya jika tidak diperlukan.',
  ],
  [
    'Bukti apa yang bisa diunggah?',
    'Gunakan JPG, PNG atau PDF hingga 5 MB. Pastikan tanggal dan nominal terlihat jelas dan cocok dengan isian laporan.',
  ],
  [
    'Mengapa OPD saya tidak muncul?',
    'Akun operator mengikuti OPD yang ditetapkan. Hubungi admin bila penugasan keliru. Jika pilihan pelayanan kosong, minta admin memeriksa jenis dan relasi OPD.',
  ],
  [
    'Bisakah laporan yang dikirim diubah?',
    'Laporan yang sudah dikirim masuk ke Verifikasi. Anda bisa mengedit Draf. Jika ada kesalahan selama verifikasi, hubungi pemeriksa. Laporan Final tidak bisa diedit.',
  ],
  [
    'Bagaimana memperbaiki laporan ditolak?',
    'Buka Laporan, pilih Ditolak lalu Perbaiki laporan. Baca catatan penolakan, perbaiki isian, periksa bukti dan kirim ulang.',
  ],
  [
    'Kapan tanda terima tersedia?',
    'Setelah laporan menjadi Final, buka laporan tersebut dan pilih PDF untuk mengunduh tanda terima. Ekspor daftar mengikuti filter dan status yang aktif.',
  ],
  [
    'Bagaimana membaca realisasi?',
    'Admin melihat semua OPD. Operator melihat alokasi dan setoran Final aktif semua pengirim di OPD sendiri untuk jenis yang terhubung dan punya target. Target kosong menunggu alokasi admin. Tanggal dan periode mengikuti WIB. Tanggal setor dihitung sampai hari ini. Tahun lalu mencakup 12 bulan. Tahun depan hanya menampilkan rencana.',
  ],
  [
    'Di mana mengubah akun?',
    'Pilih Profil saya melalui menu akun. Simpan nama, email dan avatar lewat Edit profil. Untuk kata sandi, buka Keamanan akun.',
  ],
]
const admin = [
  [
    'Navigasi dan dasbor',
    'Di ponsel, buka menu akun di kanan atas untuk Rekap laporan, Manajemen pengguna dan Pengaturan. Dasbor hanya menghitung laporan Final yang aktif sampai hari ini menurut tanggal setor, dengan total sejak 1 Januari. Klik nomor laporan untuk melihat detail.',
  ],
  [
    'Verifikasi laporan masuk',
    'Buka Verifikasi. Cocokkan nomor, tanggal, nominal dan bukti. Periksa jumlah serta total sebelum menyetujui laporan terpilih di halaman ini. Isi alasan jika menolak. Periksa hasil bila sebagian laporan dilewati.',
  ],
  [
    'Target dan rekap',
    'Pilih tahun lalu Atur target. Tambahkan jenis ke draf atau ubah nominal. Tinjau selisih sebelum menyimpan. Rekap laporan menghitung semua Final aktif menurut tanggal setor sampai hari ini, termasuk jenis tanpa target. Pilih periode dan kelompok untuk mengunduh Excel atau PDF.',
  ],
  [
    'Data OPD',
    'Di Pengaturan, pilih OPD. Gunakan kode dan nama yang tepat, isi kontak serta pimpinan. Periksa status aktif sebelum menghubungkan layanan.',
  ],
  [
    'Jenis retribusi',
    'Pilih Jenis. Periksa kode, nama, kategori dan pelayanan. Pelayanan yang kosong bisa menghambat pemilihan di laporan. Periksa relasi sebelum mengganti nama jenis.',
  ],
  [
    'Relasi pelayanan',
    'Pilih Relasi, lalu Tambah relasi. Cari OPD dan jenis yang dilayani. Cocokkan kembali pasangan sebelum menyimpan.',
  ],
  [
    'Manajemen pengguna',
    'Masukkan nama pengguna, email, kata sandi dan nama lengkap. Tentukan peran. Untuk operator, pilih OPD yang sesuai. Periksa ulang penugasan sebelum menyimpan.',
  ],
  [
    'Konfigurasi umum',
    'Pilih Umum untuk meninjau contoh nomor laporan, logo dan kop PDF. Pertahankan unsur nomor urut, bulan Romawi, kode OPD dan tahun sesuai format instansi.',
  ],
]
export default function HelpPage() {
  const [section, select] = useState('umum')
  const [active, set] = useState(0)
  const manager = getStoredUser()?.role === 'admin'
  return (
    <div className="work-stack work-guide">
      <Heading title="Pusat bantuan">
        <Button onClick={() => window.print()}>
          <Printer />
          Cetak atau simpan PDF
        </Button>
      </Heading>
      <Choices
        label="Panduan"
        value={section}
        options={[
          { id: 'umum', label: 'Pelaporan' },
          { id: 'admin', label: 'Panduan admin' },
        ]}
        select={(id) => {
          select(id)
          set(0)
        }}
      />
      <div className="work-sheet">
        {(section === 'umum' ? common : admin).map(([q, a], i) => (
          <section className="work-question" key={q}>
            <h2>
              <button
                type="button"
                aria-expanded={active === i}
                aria-controls={`answer-${i}`}
                onClick={() => set(active === i ? -1 : i)}
              >
                {q}
                <ChevronDown size={18} />
              </button>
            </h2>
            <div aria-hidden={active !== i} id={`answer-${i}`}>
              <div>
                <p>{a}</p>
              </div>
            </div>
          </section>
        ))}
      </div>
      <div className="sd-group">
        <Link className="sd-btn quiet" to="/dashboard/laporan-retribusi">
          Daftar laporan
        </Link>
        {section === 'umum' ? (
          <Link className="sd-btn primary" to="/dashboard/laporan-retribusi/create">
            Buat laporan
          </Link>
        ) : (
          manager && (
            <Link className="sd-btn primary" to="/dashboard/settings">
              Pengaturan
            </Link>
          )
        )}
      </div>
    </div>
  )
}
