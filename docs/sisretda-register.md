# Sisretda · Register laporan

Fondasi di `src/components/sisretda` aktif di dalam `.srui`. Impor komponennya dari folder itu. Halaman daftar membungkus isi dengan `srui` dan kelas hasil `useInputMode()`. Kelas `sd-*` dipakai bersama, sedangkan `lr-*` khusus laporan. Kerangka dashboard dan formulir laporan berbagi token serta komponen register. Header, navigasi samping, navigasi bawah dan footer masing-masing memakai kelas srui. Modul internal lain memakai srui di lingkup work mulai Sprint 7. Dialog tetap mengunci gulir saat terbuka.

## Kerangka dashboard dan formulir

- Header memuat logo dari pengaturan aplikasi, tautan bantuan, notifikasi dan menu akun. Menu dapat ditutup dengan Escape. Di bawah 1024 px ada lima tujuan di bilah bawah. Buat menempati satu kolom seperti menu lain. Hak cipta mengikuti konten dan dapat digulir di atas bilah.
- Formulir memakai tombol, fokus, kolom dan tipografi yang sama. Pada layar lebar ketiga bagian dibaca dalam dua kolom. Pada ponsel dan tablet, penanda kuning mengikuti langkah. Status selesai memakai centang dan langkah aktif ditandai aria-current. Pilihan kategori, pelayanan dan jenis tetap mengikuti OPD. Batas berkas tetap 5 MB untuk JPG, PNG atau PDF.
- Alasan penolakan tampil saat memilih instansi. Saat memperbaiki, bukti terdahulu tetap dapat dibuka jika ada. Penggantian bukti mengikuti validasi yang sudah berlaku. Draf otomatis hanya menyimpan isian, bukan lampiran.
- Tautan Daftar laporan mengembalikan pengguna ke tab asal, dengan pengaturan daftar dan posisi terakhir di memori untuk sesi halaman yang sama. Pilihan massal tidak dipulihkan. Pengiriman dan penyimpanan tetap memakai tujuan asli aplikasi.
- Gaya kerangka ada di src/components/layout/dashboard-shell.css. Gaya langkah, tanggal dan lampiran ada di src/pages/laporan-wizard.css. Gunakan sd-btn dan sd-field untuk kontrol tambahan.

## Token

| Kegunaan | Nilai |
| --- | --- |
| Teks dan bar pilihan | `--ink` #102550 |
| Tombol utama dan tab aktif | `--blue` #153fa5 |
| Penanda tab dan persetujuan massal | `--gold` #f7bc35, teks biru tinta |
| Garis, latar lembut dan teks sekunder | `--line` #cdd5e2, `--mist` #eff3f9, `--muted` #42526a |
| Gagal dan berhasil | `--red` #a32727, `--green` #11654d |
| Fokus | #ae5300 di permukaan terang, kuning di bar gelap |
| Spasi | `--s1/2/3/4/6/8` dalam kelipatan 4 px |
| Tipografi | Public Sans variabel lokal, teks 14 px, metadata 13 px, judul 26–32 px, bobot 460–750 |
| Gerak | `--quick` 150 ms saat ditekan, `--release` 100 ms saat dilepas, centang 220 ms, `--fast` 250 ms. Kurva `--out` untuk tekan dan dialog, `--glide` untuk garis dan panel bawah |

Gunakan angka tabular. Nominal diratakan ke kanan di tabel dan kiri di kartu. `rupiah` menjumlahkan nilai desimal nonnegatif dari API dalam sen memakai BigInt. Tidak ada animasi penghitungan uang. Font dan pola centang disertai berkas lisensi dalam folder komponen.

## Komponen dan perilaku

- `Button` memiliki varian base, primary, quiet, danger dan destructive. Tombol biasa menggunakan type button, hanya pengiriman formulir memakai submit. Gunakan Link dengan kelas sd-btn untuk navigasi. Target sentuh setinggi minimal 44 px. Skala tekan hanya untuk penunjuk bila pengurangan gerak nonaktif.
- `Field` membungkus label dan satu kontrol asli. Cari memakai label aksesibel. Rentang tanggal dibatasi silang. Alasan penolakan harus berisi teks setelah spasi tepi dihapus.
- `StatusTabs` menggunakan tombol, panah horizontal, Home dan End. Penanda miring mengikuti posisi tab dengan translate dan scale. URL lama draft, final, ditolak dan disetujui mengarah ke Draf, Verifikasi, Ditolak dan Final. Tanpa parameter, Draf tetap menjadi bawaan.
- `ReportTable` menampilkan satu struktur data dan `Actions` yang sama di kartu dan detail. Breakpoint mengikuti lebar konten di dalam dashboard. OPD pindah ke bawah jenis pada 990 px, tanggal pada 755 px, kartu pada 630 px. `Check` menyampaikan status campuran. Bilah pilihan mengambang, tidak menyisipkan baris.
- `Layer` memakai dialog native. Filter muncul dari tombol atau dari bawah pada layar hingga 680 px. Detail dan pembesaran bukti memakai titik asal pemicu. Escape menutup satu lapisan dan mengembalikan fokus. Saat pengiriman berlangsung, konfirmasi terkunci. Browser tanpa transisi diskret tetap bisa membuka dialog. Papan ketik dan preferensi gerak minimum meniadakan transisi. Hover hanya untuk pointer presisi.
- `Feedback` menangani loading, kosong, dan gagal dengan coba lagi. `Notice` mengumumkan berhasil atau gagal. Tautan bukti asli tersedia terpisah dari pratinjau. Jumlah diproses dan dilewati mengikuti server. Jangan mengarang identitas laporan yang terlewati.

## Kontrak

Kunci kueri mencakup pemilik sesi dan parameter. AbortSignal membatalkan pembacaan yang ditinggalkan. Perubahan konteks menghapus seleksi. Koreksi otomatis halaman mempertahankan hasil keputusan. Navigasi halaman manual, perubahan tab, filter, pencarian, urutan, batas halaman atau identitas menghapus pesan dan mengabaikan respons lama. Periksa irisan ID halaman, peran, status, nomor, nominal dan waktu pembaruan sebelum mengirim. Server memeriksa status lagi saat menulis. Admin dapat memutuskan laporan submitted. Operator melihat laporan sendiri. Hapus hanya untuk draf. Perbaikan memakai formulir yang sama dan menunggu penyimpanan sebelum submit. Di bawah 1024 px, laporan-wizard.css memberi ruang bagi navigasi bawah. Bilah aksi formulir mengikuti gulir, fokus kembali ke penanda langkah dan pintasan bantuan tersedia di header. Gaya ini dimuat oleh formulir saja.

Daftar, hitungan, ekspor Excel dan PDF memakai reportScope. Ekspor mengambil semua halaman sesuai status, pencarian, OPD, jenis dan rentang tanggal termasuk hari terakhir. Cakupan tidak dibatasi centang. Rute PDF per laporan dipakai di tab Final. Bukti mengikuti lokasi /uploads pada origin API. Tidak ada migrasi, akun uji atau dependensi runtime baru.

Jalankan `node --import tsx --test tests/laporan-register.test.ts` dan `npm run build:check`. TypeScript bawaan mengecualikan server. Untuk pemeriksaan rute, gunakan konfigurasi terpisah yang menyertakan server/routes/laporan-retribusi.ts dan meniadakan exclude.

## Sprint 7 · Ruang kerja internal

Di luar alur laporan, DashboardLayout mengaktifkan srui dan work hanya di konten internal. Pembungkus daftar, detail dan formulir laporan tetap mandiri. Gunakan komponen di src/components/sisretda/Workspace.tsx dan Directory.tsx bersama Button, Field, Feedback, Layer dan Notice. Tabel matriks mempunyai wilayah gulir sendiri yang bisa difokuskan. Daftar administrasi beralih ke baris berlabel ketika ruang konten kurang dari 890 px.

- Heading menempatkan judul, cakupan dan aksi utama dalam urutan baca. Totals menyajikan nominal dan keterangan dalam satu deret dengan angka tabular. Amount memakai pemisah Indonesia dan mempertahankan dua angka desimal bila ada sen.
- Choices memakai tombol dengan aria-pressed dan garis kuning. Saat pilihan dibalik, transisi berlanjut dari posisi sekarang. Panel akun tetap terpasang dengan inert saat tertutup. Bantuan memakai tombol aria-expanded dengan panel yang dapat dibalik. Gerak ditiadakan saat keyboard aktif atau preferensi gerak minimum dipilih.
- Readout memisahkan pemuatan, kesalahan dan data kosong per kueri. Ringkasan dan setiap grafik dasbor memiliki kueri masing-masing. Statistik, tren, peringkat dan lima laporan terbaru hanya memakai Final aktif sampai hari server menurut tanggal setor. Operator hanya melihat kiriman sendiri. Total tahunan sejak 1 Januari. Peringkat mencakup seluruh tahun.
- Tautan terbaru meneruskan ID dan nomor melalui state router ke tab status. Detail hanya terbuka setelah keduanya cocok dengan hasil pencarian yang diizinkan server. Menyalin URL hanya menyalin tab. Seleksi tidak dipulihkan.
- Target memakai perubahan per tahun di memori halaman. Menutup editor mempertahankan draf yang sudah ditambahkan. Berpindah modul mengakhiri sesi draf. Keluarkan membuang entri baru dari draf, Urungkan memulihkan angka tersimpan. Hanya baris yang diedit yang dikirim lewat bulk. Realisasi hanya menghitung Final aktif hingga hari server. Tahun lampau memuat 12 bulan, tahun mendatang hanya rencana. Kedua tabel dan berkas hanya memuat jenis bertarget. Operator melihat OPD aktif sendiri dan admin melihat keseluruhan. Di Atur target, masukkan alokasi per OPD untuk tiap jenis. Isian alokasi belum tersimpan hilang saat editor ditutup.
- Rekap khusus admin memakai Final aktif hingga hari server. Rincian dan ringkasan mencakup laporan tanpa kategori atau pelayanan. Ekspor memakai bulan, tahun dan kelompok yang dipilih.
- Directory menangani pencarian, pengurutan, navigasi halaman dan konfirmasi. OPD dan Jenis memakai pembagian halaman server. Relasi mengolah kumpulan lengkap dari server sesuai kontrak rute saat ini. Uji di tests/sisretda-workspace.test.ts melindungi urutan pencarian, pengurutan dan pembagian halaman.
- Menu akun ponsel mendukung Rekap dan Pengguna khusus admin. Formulir anak Pengaturan mengikuti penjagaan rute induk dan pemeriksaan admin yang sudah ada di server. Profil mengembalikan avatar bila dibatalkan. Panduan cetak memuat topik dari bagian yang dipilih.
