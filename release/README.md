# Sisretda | Jalur rilis Sprint 14

**Hanya persiapan.** Rilis berjalan dari `build/runtime` dengan Node 22.24.0, npm 10.9.9 dan PostgreSQL 16. Jalur yang dilatih memakai Linux x64, satu proses aplikasi, satu asal HTTPS untuk web dan API di tujuan. Tidak perlu server Vite. Dockerfile mengikuti jalur npm yang sama tetapi belum diuji. Compose lama hanya PostgreSQL 15 untuk pengembangan. Jangan jalankan Compose, Bun, seed, push atau migrasi Drizzle lama untuk rilis.

## Bangun di direktori baru

Gunakan basis bersih yang sudah diberi satu patch. Tinggalkan semua berkas lingkungan lama di luar direktori build, jangan muat atau kemas nilainya. Jangan set VITE_API_URL. Gunakan lingkungan bebas kredensial dan hanya sumber yang sudah ditinjau. Salin daftar sumber ini ke direktori baru dengan hak akses privat. Jalankan dari akar sumber.

```bash
set -euo pipefail
umask 077
work=$(mktemp -d)
cp -a package.json package-lock.json tsconfig*.json index.html postcss.config.js tailwind.config.js vite.config.ts server src public migrations tests release "$work/"
cd "$work"
npm ci --ignore-scripts --no-fund --no-audit
npm run test:unit
npm run build:release
cd build/runtime
npm ci --omit=dev --ignore-scripts --no-fund --no-audit
npm ls --omit=dev --all
```

Pastikan sumber tidak memuat unggahan pengguna, berkas lokal, tautan simbolik atau data lama. Untuk membangun ulang gunakan lokasi baru. Simpan identitas rilis dan hash artefak di tempat tepercaya. Hanya runtime yang masuk ke direktori aplikasi. Jangan menyalin data, berkas uji, .env, skrip seed, atau node_modules dari mesin lain. Sediakan paket npm termasuk biner sharp sesuai platform. Pasang dependensi runtime sebelum menambahkan rahasia.

## Sebelum ada trafik

- Sediakan PostgreSQL 16 khusus aplikasi, UTF-8, skema public, tanpa objek lain. Batasi izin CREATE untuk migrator. Akun aplikasi terpisah memerlukan CONNECT, USAGE skema, SELECT/INSERT/UPDATE/DELETE tabel aplikasi dan USAGE/SELECT sekuens. Tidak memerlukan superuser atau DDL. Pastikan jalur koneksi privat dan perlindungan koneksi sesuai tujuan.
- Atur variabel proses dari penyimpanan rahasia. Lihat config.example di direktori release sumber. DATABASE_URL harus menunjuk basis yang dipilih secara eksplisit. Pisahkan akun migrator dan akun aplikasi. Jangan memasukkan nilai rahasia di perintah, log, Git atau aset frontend. JWT_SECRET dan DRAFT_SECRET harus acak dan berbeda, masing-masing minimal 32 byte. Cadangkan kunci draf secara terpisah. Saat peningkatan, pertahankan kunci draf efektif lama dan asal web termasuk port. Bila sebelumnya bergantung pada JWT_SECRET, pertahankan nilai lama khusus untuk DRAFT_SECRET dan ganti kunci JWT sehingga pengguna masuk ulang. Jangan ganti ID akun atau OPD.
- SISRETDA_STORAGE wajib absolut, persisten, direktori nyata 0700 di luar aplikasi, milik akun layanan. Periksa izin berkas 0600, volume, kapasitas dan pemulihan. Jangan sajikan sebagai aset statis. Bila ada unggahan format lama, pasang salinan privat tervalidasi di server/public/uploads hanya-baca dengan struktur asli untuk pembaca lama. Sertakan dalam pencadangan terpisah. Jangan menyalin unggahan lama yang belum divalidasi ke ruang berkas tepercaya.
- Gunakan HOST loopback di belakang proksi lokal. Batasi akses ke port aplikasi. Isi TRUSTED_PROXY_IPS hanya dengan alamat proksi terakhir yang menimpa header penerusan dari klien. Tetapkan FRONTEND_URL ke origin publik HTTPS tunggal dan cocokkan dengan EXPECTED_ORIGIN dari catatan terpisah. Gunakan HTTPS, jam tersinkron dan WIB untuk periode bisnis. Pembatas masuk dan soal verifikasi berada di memori proses.
- Sebelum peningkatan, tutup akses tulis dan hentikan semua proses aplikasi secara tertib. Tunggu sampai benar-benar berhenti. Cadangkan dan buktikan pemulihan data, sekuens, pengaturan, lampiran dan tanda terima. Latih dahulu pada salinan tertutup. Catat versi sebelumnya dan kondisi sebelum perubahan.

## Migrasi dan startup

Dari runtime gunakan koneksi migrator, lalu jalankan perintah berikut. Verifikasi nama basis dan skema sebelum memberi izin tulis.

```sh
npm run db:migrate
npm run db:check
```

Migrator memeriksa struktur kolom, nilai baku, enum dan batasan pada public. Instalasi kosong memakai annual.sql yang sudah memuat bentuk akhir 0000 sampai 0003 beserta penyesuaian tahunan. Skema tahunan yang cocok langsung dipakai. Migrator mengisi pengaturan yang hilang melalui 0004, lalu menjalankan 0005 dan 0006 hanya jika tabel terkait belum ada. Satu transaksi memakai kunci penasihat untuk membatasi migrasi paralel. Tidak menyusun ulang nomor, tanggal, target atau riwayat. Bila ada ketidakcocokan, berhenti dan cocokkan struktur pada salinan. Jangan mengubah daftar fakta pg16.json agar pemeriksaan lolos. Ia merekam kontrak PostgreSQL 16 dari ketiga SQL struktur. Periksa juga izin, indeks performa, trigger, sekuens dan isi secara terpisah.

Hanya untuk basis benar-benar baru, masukkan JSON admin pertama dari penyimpanan terlindungi melalui stdin ke `npm run db:admin`. Bidang wajib username, email, fullName, password. Kata sandi 14 karakter atau lebih, maksimal 72 byte, memuat angka, huruf besar dan kecil. Jangan gunakan argumen baris perintah atau akun bawaan. Pembuatan ditolak bila sudah ada pengguna. Siapkan master OPD, jenis, pemetaan dan akun melalui admin. Terapkan alokasi resmi lewat editor setelah dasar alokasi tersedia, jangan membagi nominal gabungan secara otomatis.

Beralih ke akun basis aplikasi. Jalankan `npm run db:check`, lalu dari runtime mulai proses dengan `NODE_ENV=production node --import tsx server/index.ts` di bawah pengelola proses. Kirim SIGTERM langsung ke proses Node untuk penghentian tertib. Cek /health untuk proses, /ready untuk akses dasar basis, direktori dan index.html. Keduanya harus 200. Uji login, cakupan OPD, nominal dan bukti sebelum membuka trafik. Pemeriksaan kesiapan tidak membuktikan isi volume cocok, ruang cukup, semua izin tulis, atau kunci lama benar.

**Hentikan** jika muncul perbedaan data, rahasia hilang, hak akses berubah, bukti tidak terbaca, galat 5xx atau proses belum berhenti. Jangan memulihkan cadangan lama di atas tulisan baru. Utamakan kembali ke aplikasi sebelumnya yang kompatibel pada salinan terbaru, di jaringan tertutup. Jika belum kompatibel, pertahankan mode pemeliharaan dan rekonsiliasi seluruh selisih termasuk tanda terima, aktivitas akun dan berkas. Jangan buka trafik tanpa izin penerapan.

## Pemeriksaan Sprint 14

Lihat panduan operasi beserta contoh di ops/. Ikuti langkah di bawah sebelum membuka akses. Selalu gunakan proses dengan akun yang tepat. Jangan menyalin rahasia ke sumber, berkas build atau log.

1. Validasi skema sebagai migrator dengan `node release/preflight.mjs migrator`. Hanya skema kosong atau tahunan yang cocok dapat dilanjutkan. Hentikan bila hasilnya TAHAN. Cadangkan di bawah pembekuan penulisan sebelum migrasi. Jangan gunakan akun superuser.
2. Sesudah migrasi dan pemberian izin, jalankan `node release/preflight.mjs app` sebagai pengguna layanan dengan lingkungan aplikasi. DRAFT_REFERENCE_FILE menunjuk referensi kunci efektif sebelumnya yang disediakan pengelola rahasia sebagai berkas privat tanpa baris baru, di luar aplikasi dan volume. Gunakan acuan kunci tetap yang disetujui untuk instalasi kosong. Jangan menghasilkan acuan pembanding dari kunci kandidat saat pemeriksaan. EXPECTED_ORIGIN harus berasal dari acuan terpisah.
3. Jalur yang diuji memakai alamat 127.0.0.1 untuk aplikasi dan proksi terakhir. Contoh domain .invalid harus diganti di tujuan. Jangan menerbitkan alamat, menyalakan unit atau memasang jadwal dari paket ini. Gunakan persetujuan penerapan terpisah.
