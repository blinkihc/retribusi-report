# API Documentation - Sistem Laporan Retribusi

<!-- 
  File: API-DOCUMENTATION.md
  Created: 2025-11-25
-->

## Base URL
```
Development: http://localhost:5000
Production: https://api.retribusi.example.com
```

## Authentication
Rute internal memerlukan token JWT dengan sesi server aktif. Login dan soal validasi tersedia tanpa sesi. Gunakan header berikut.
```
Authorization: Bearer <token>
```

---

## Endpoints

### 1. Authentication

#### POST /api/auth/login
Ambil soal melalui `GET /api/captcha` lalu kirim ID dan jawaban bersama formulir masuk. Soal sekali pakai. Setelah lima kegagalan autentikasi per IP dalam 15 menit, permintaan berikutnya mendapat 429 dengan header `Retry-After` dalam detik. Status pembatas berlaku per proses. Proksi tepercaya hanya dari daftar alamat eksplisit `TRUSTED_PROXY_IPS`.

**Request Body:**
```json
{
  "username": "admin",
  "password": "<kata sandi akun uji>",
  "captchaId": "<id soal>",
  "captchaAnswer": "<jawaban>",
  "rememberMe": false
}
```

**Response (200):**
```json
{
  "success": true,
  "message": "Login berhasil",
  "token": "<token sesi>",
  "user": {
    "id": 1,
    "username": "admin",
    "fullName": "Administrator",
    "email": "admin@example.com",
    "role": "admin",
    "opdId": null,
    "avatar": null
  }
}
```

**Error (401):**
```json
{
  "success": false,
  "message": "Nama pengguna atau kata sandi salah. Sisa percobaan: 4",
  "remainingAttempts": 4
}
```

#### POST /api/auth/logout
Mengakhiri sesi pemanggil. Kirim header autentikasi tanpa isi permintaan. Identitas ditentukan oleh sesi. Setelah keluar, permintaan dengan sesi itu mendapat 401. Perubahan peran, pemindahan OPD, reset sandi dan penonaktifan melalui pengelolaan pengguna mencabut sesi akun. Ganti sandi sendiri mempertahankan sesi pemanggil.

#### GET /api/laporan-retribusi/:id/bukti
Admin atau pengirim membuka JPG, PNG atau PDF pada laporan yang belum dihapus. Lampiran yang tidak tersedia bagi akun tersebut mengembalikan 404. Gunakan unggahan multipart dengan kolom berkas `fileBukti` untuk memasang atau mengganti lampiran. Alamat unggahan lama dalam data laporan bukan tautan publik.

Bukti maksimal 5 MiB, JPG atau PNG sampai 40 juta piksel, atau PDF statis tanpa enkripsi sampai 200 halaman. Berkas salah format atau melewati batas mendapat 400. Bukti baru disimpan di luar direktori publik, dengan lokasi dasar `SISRETDA_STORAGE`. Respons bukti memakai `private, no-store`.

#### POST /api/settings/logo/upload
Admin mengirim satu berkas `logo` berupa JPG atau PNG, maksimal 2 MiB dan 16 juta piksel. Gambar dikodekan ulang. Hanya logo aktif tersedia tanpa autentikasi. Pengaturan `logo_kabupaten` tidak dapat diubah lewat PUT umum.

#### GET /api/auth/me
Get current user info.

**Response (200):**
```json
{
  "success": true,
  "user": { ... }
}
```

---

### 2. Laporan Retribusi

#### GET /api/laporan-retribusi
List laporan dengan pagination dan filter.

**Query Parameters:**
| Parameter | Type | Description |
|-----------|------|-------------|
| page | number | Halaman (default: 1) |
| limit | number | Jumlah per halaman (default: 10) |
| search | string | Cari berdasarkan nomor/keterangan |
| status | string | Filter status: draft/submitted/rejected |
| opdId | number | Filter berdasarkan OPD |
| jenisRetribusiId | number | Filter berdasarkan jenis |
| startDate | string | Tanggal mulai (YYYY-MM-DD) |
| endDate | string | Tanggal akhir (YYYY-MM-DD) |
| sortBy | string | Field untuk sorting |
| sortOrder | string | asc/desc |

**Response (200):**
```json
{
  "success": true,
  "data": [...],
  "pagination": {
    "page": 1,
    "limit": 10,
    "total": 100,
    "totalPages": 10
  }
}
```

#### GET /api/laporan-retribusi/:id
Detail laporan menyertakan `version` berupa string versi baris untuk pemeriksaan saat mengedit. Perlakukan nilai ini sebagai penanda buram. Saat mengedit, gunakan versi yang dibaca pertama kali, termasuk saat melanjutkan draf perangkat.

#### GET /api/laporan-retribusi/device-key

Sesi aktif diperlukan. Akun operator memerlukan OPD aktif. Server mengirim `scope`, `namespace`, `remainingMs` dan kunci sementara di memori peramban dengan `Cache-Control: private, no-store`. Jangan masukkan jawaban ke cache, log, URL atau pelacak kesalahan. Gunakan HTTPS. Sediakan `DRAFT_SECRET` acak minimal 32 byte yang stabil dan terpisah per lingkungan sejak awal. Jika belum disediakan, sumber kunci mengikuti `JWT_SECRET`. Mengganti sumber dapat membuat draf sebelumnya tidak dapat dibuka.

#### Menyimpan dari perangkat

Jalankan migrasi tambahan `migrations/0006_device_receipts.sql` sebelum memperbarui aplikasi. Formulir mengirim `deviceId` (UUID tetap per draf), `intent` (`save` atau `send`) dan, untuk PUT, `baseVersion`. Bukti diperlukan saat membuat atau jika belum ada di server. Tanpa `deviceId`, kontrak lama tetap berlaku.

Server mengembalikan `success` dan `data.id` untuk operasi perangkat. Pengulangan identik mengenali bukti transaksi lama, tanpa mengirim ulang notifikasi atau menyimpan berkas kedua. ID sama dengan isi atau tindakan berbeda, atau versi dasar yang kedaluwarsa, menghasilkan 409. Periksa daftar server sebelum mencoba lagi. Hanya `send` yang memindahkan laporan ke Verifikasi. Draf dan Verifikasi tidak masuk pendapatan. Simpan tabel `device_receipts` dalam cadangan yang konsisten dengan laporan dan lampiran. Setelah pemulihan basis, buka ulang versi server karena penanda versi PostgreSQL dapat berubah.

#### POST /api/laporan-retribusi
Create laporan baru.

**Request Body (multipart/form-data):**
| Field | Type | Required | Description |
|-------|------|----------|-------------|
| opdId | number | Yes | ID OPD |
| jenisRetribusiId | number | Yes | ID Jenis Retribusi |
| nominal | string | Yes | Angka desimal dengan titik dan maksimal dua digit sen |
| tanggalSetor | string | Yes | Tanggal setor (YYYY-MM-DD) |
| keterangan | string | No | Keterangan tambahan |
| fileBukti | file | No | Bukti JPG, PNG atau PDF maksimal 5 MiB |

#### PUT /api/laporan-retribusi/:id
Edit melalui formulir perangkat hanya berlaku untuk Draf dan Ditolak sesuai hak akses.

#### DELETE /api/laporan-retribusi/:id
Soft delete laporan.

#### POST /api/laporan-retribusi/:id/submit
Submit laporan (draft → submitted).

#### POST /api/laporan-retribusi/:id/reject
Reject laporan (admin only).

**Request Body:**
```json
{
  "reason": "Alasan penolakan"
}
```

---

### 3. OPD (Master Data)

#### GET /api/opd
List semua OPD.

**Query Parameters:**
| Parameter | Type | Description |
|-----------|------|-------------|
| page | number | Halaman |
| limit | number | Jumlah per halaman |
| search | string | Cari berdasarkan nama/kode |

#### GET /api/opd/:id
Get detail OPD.

#### POST /api/opd
Create OPD baru (admin only).

**Request Body:**
```json
{
  "kode": "DISDIK",
  "nama": "Dinas Pendidikan",
  "singkatan": "Disdik"
}
```

#### PUT /api/opd/:id
Update OPD (admin only).

#### DELETE /api/opd/:id
Delete OPD (admin only).

---

### 4. Jenis Retribusi (Master Data)

#### GET /api/jenis-retribusi
List jenis retribusi.

**Query Parameters:**
| Parameter | Type | Description |
|-----------|------|-------------|
| opdId | number | Filter berdasarkan OPD |
| kategori | string | Filter kategori |

#### POST /api/jenis-retribusi
Create jenis retribusi (admin only).

**Request Body:**
```json
{
  "kode": "RET001",
  "nama": "Retribusi Parkir",
  "kategori": "Jasa Umum",
  "opdId": 1
}
```

---

### 5. Pelayanan OPD (Master Data)

#### GET /api/opd-pelayanan
List pelayanan OPD.

#### POST /api/opd-pelayanan
Create pelayanan (admin only).

---

### 6. Dashboard

Semua endpoint dasbor hanya menghitung laporan **Final** (`status = verified`) yang belum dihapus
(`deleted_at IS NULL`), dihitung menurut `tanggal_setor` sampai hari ini (tanpa data tanggal depan).
Operator hanya melihat laporan miliknya, admin melihat semua instansi.

#### GET /api/dashboard/stats
Statistik dasbor. Minggu dihitung dari hari Senin. `totalRevenue` dan `totalReports` kumulatif
sejak 1 Januari tahun berjalan sampai hari ini. Kolom `*Growth` (persen) tetap ada untuk kompatibilitas,
kini hanya dari data Final: hari ini vs kemarin, minggu berjalan vs minggu Senin-Minggu sebelumnya, bulan
berjalan vs seluruh bulan sebelumnya. Tanpa pembanding, nilainya 100 (ada pendapatan) atau 0. Dasbor tidak menampilkannya.

**Response:**
```json
{
  "success": true,
  "data": {
    "dailyRevenue": 3500000.5,
    "dailyGrowth": 16.67,
    "weeklyRevenue": 13950000.5,
    "weeklyGrowth": 1295,
    "monthlyRevenue": 14950000.5,
    "monthlyGrowth": 199,
    "totalRevenue": 19950000.5,
    "totalReports": 6,
    "period": { "year": 2026, "month": 12, "today": "2026-12-13", "weekStart": "2026-12-07", "yearStart": "2026-01-01" }
  }
}
```

#### GET /api/dashboard/recent-reports
Laporan Final terbaru (`limit` 1-100), urut `tanggal_setor` lalu `id` menurun. Memakai batas hari server yang
sama dengan `stats`, sehingga dasbor tidak perlu mengirim tanggal dari peramban.

#### GET /api/dashboard/revenue-trend
Tren pendapatan Final bulanan (`months` 1-60), termasuk bulan berjalan.

#### GET /api/dashboard/revenue-trend-daily
Tren pendapatan Final harian (`days` 1-366), hari terakhir adalah hari ini.

#### GET /api/dashboard/opd-revenue
Pendapatan Final per OPD. Endpoint `category-revenue` dan `top-retribusi` memakai cakupan yang sama.

---

### 7. Rekap laporan dan Target

Dasbor, Rekap dan realisasi memakai laporan `verified` dengan `deleted_at IS NULL`. Bandingkan `tanggal_setor` dengan awal periode (termasuk), awal berikutnya dan awal esok hari server (keduanya tidak termasuk). Tanggal dan periode resmi Sisretda menggunakan WIB (Asia/Jakarta), terlepas dari zona mesin. Waktu pembuatan dan cetak ditampilkan dalam WIB. Tanggal setor adalah tanggal kalender. GET /api/dashboard/calendar mengembalikan today dalam YYYY-MM-DD. Jangan ubah tanggal setor lama. Daftar kerja dan ekspornya tetap mengikuti status dan filter yang dipilih, termasuk tanggal mendatang.

- Admin saja untuk `GET /api/reports/{summary,by-opd,by-kategori,by-jenis-pelayanan}`. Parameter opsional `year`, `month` bersama tahun dan `opdId`. Kategori dan pelayanan memakai isian laporan saat disimpan. Nilai kosong menjadi Tanpa kategori atau Tanpa jenis pelayanan.
- Admin saja untuk `GET /api/reports/export/{excel,pdf}` dengan `month`, `year`, `type=opd|kategori|jenis-pelayanan`. Header dihitung dari baris ekspor.
- Admin dan operator boleh membaca `GET /api/target-realisasi/{matrix,rekap}?tahun=2026` serta `GET /api/target-realisasi/export/{excel,pdf}?tahun=2026&tabel=matrix|rekap`. Admin melihat semua jenis bertarget. Operator hanya menerima jenis bertarget yang terhubung aktif dengan OPD aktif akunnya, semua pengirim dalam OPD itu. Cakupan berasal dari basis data. Tanpa OPD aktif, akses operator ditolak 403. Target, sisa dan persen null jika belum ada alokasi, realisasi OPD tetap dihitung. `hariServer` berbentuk YYYY-MM-DD. `bulanSekarang` dan `namaBulan` menunjukkan kolom acuan. Desember untuk tahun lampau, bulan server untuk tahun berjalan, Januari dengan realisasi nol untuk tahun mendatang. Rencana tetap tahunan. Sisa negatif berarti target terlampaui.
- Semua rute editor `/api/target-retribusi` khusus admin. Tanpa sesi 401, peran tidak diizinkan 403. PUT /api/target-retribusi/:id/alokasi menerima alokasi berisi opdId dan nominal tiap OPD aktif terhubung, serta targetNominal opsional. Jumlah harus tepat hingga sen. Untuk target yang sudah dialokasikan, PUT nominal biasa dan bulk ditolak 409. Terapkan migrations/0005_target_opd.sql dahulu.

---

### 8. Users (Admin Only)

#### GET /api/users
List semua user.

#### POST /api/users
Create user baru.

**Request Body:**
```json
{
  "username": "operator1",
  "password": "<kata sandi akun uji>",
  "fullName": "Operator Satu",
  "email": "operator1@example.com",
  "role": "operator",
  "opdId": 1
}
```

#### PUT /api/users/:id
Update user.

#### DELETE /api/users/:id
Delete user.

---

## Error Responses

### 400 Bad Request
```json
{
  "success": false,
  "message": "Data tidak valid",
  "errors": ["Field X wajib diisi"]
}
```

### 401 Unauthorized
```json
{
  "success": false,
  "message": "Token tidak valid atau expired"
}
```

### 403 Forbidden
```json
{
  "success": false,
  "message": "Anda tidak memiliki akses"
}
```

### 404 Not Found
```json
{
  "success": false,
  "message": "Data tidak ditemukan"
}
```

### 500 Internal Server Error
```json
{
  "success": false,
  "message": "Terjadi kesalahan server"
}
```

---

## Status Codes

| Code | Description |
|------|-------------|
| 200 | Success |
| 201 | Created |
| 400 | Bad Request |
| 401 | Unauthorized |
| 403 | Forbidden |
| 404 | Not Found |
| 500 | Server Error |
