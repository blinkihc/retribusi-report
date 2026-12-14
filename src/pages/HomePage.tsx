/**
 * Beranda publik Sisretda.
 *
 * Halaman ini hanya memperkenalkan sistem dan cara melapor. Dasbor dan data
 * laporan hanya dapat dibuka setelah masuk, jadi tidak ada tautan ke /dashboard.
 */

import { Link } from 'react-router-dom'
import market from '../assets/sisretda/pasar.webp'
import '../components/sisretda/sisretda.css'
import styles from './HomePage.module.css'

const steps = [
  {
    title: 'Catat setoran',
    text: 'Pilih jenis retribusi. Isi tanggal dan nominal sesuai bukti setor.',
  },
  {
    title: 'Unggah bukti',
    text: 'Pilih JPG, PNG, atau PDF hingga 5 MB. Pastikan bukti setor terbaca jelas.',
  },
  {
    title: 'Periksa dan kirim',
    text: 'Cocokkan data dengan bukti setor, lalu pilih “Kirim”. Bapenda akan memeriksa laporan Anda.',
  },
]

const questions = [
  {
    question: 'Bisa menyimpan laporan sebelum dikirim?',
    answer: 'Bisa. Pilih “Simpan draf”, lalu buka kembali di menu Laporan retribusi pada tab Draf.',
  },
  {
    question: 'Bagaimana jika laporan ditolak?',
    answer: 'Buka tab Ditolak dan baca alasannya. Pilih “Perbaiki laporan”, lalu kirim kembali.',
  },
  {
    question: 'Kapan bukti laporan bisa diunduh?',
    answer: 'Setelah status laporan menjadi Final, pilih “Unduh PDF” pada laporan tersebut.',
  },
  {
    question: 'Bagaimana cara mendapat akun?',
    answer: 'Akun dibuat oleh admin Bapenda. Hubungi admin jika Anda belum punya akun.',
  },
]

export default function HomePage() {
  return (
    <div className={styles.home}>
      <a className={styles.skip} href="#konten-utama">
        Lewati ke konten utama
      </a>
      <header id="identitas-dan-navigasi" tabIndex={-1} className={styles.header}>
        <div className={styles.brand}>
          <svg aria-hidden="true" width="40" height="40" viewBox="0 0 24 24" fill="none">
            <path
              fill="#153FA5"
              d="M6 1H18L14.5 6H7L5.7 8.1 19 12.8 22 14 16 23H3L6.5 18H14.5L15.7 16.2 3 11.6 0 10.4Z"
            />
            <path fill="#F7BC35" d="M19.8 1H24L20.5 6H16.3Z" />
          </svg>
          <span translate="no">Sisretda</span>
          <span className={styles.subtitle}>Sistem Retribusi Daerah</span>
        </div>
        <nav aria-label="Panduan pelaporan">
          <a href="#cara-melapor">Cara melapor</a>
          <a href="#tanya-jawab">Tanya jawab</a>
        </nav>
      </header>

      <main id="konten-utama" tabIndex={-1}>
        <div className={styles.hero}>
          <div className={styles.intro}>
            <p className={styles.agency}>Badan Pendapatan Daerah</p>
            <h1>
              Pelaporan
              <br />
              retribusi daerah
            </h1>
            <p className={styles.lead}>
              Catat setoran, unggah bukti, dan pantau status laporan retribusi OPD Anda.
            </p>
            <div className={styles.actions}>
              <Link to="/login" className={styles.login}>
                Masuk ke sistem
                <svg aria-hidden="true" width="22" height="22" viewBox="0 0 24 24">
                  <path d="M4 12H20M13 5L20 12L13 19" />
                </svg>
              </Link>
              <a href="#cara-melapor">Lihat cara melapor</a>
            </div>
            <p className={styles.note}>
              Akun diberikan oleh Bapenda. Dasbor dan data laporan hanya dapat dibuka setelah masuk.
            </p>
          </div>
          <img src={market} alt="" width={1536} height={1024} loading="eager" />
        </div>

        <section
          className={styles.guide}
          id="cara-melapor"
          tabIndex={-1}
          aria-labelledby="judul-cara"
        >
          <h2 id="judul-cara">Cara melapor</h2>
          {/* biome-ignore lint/a11y/noRedundantRoles: Safari menghapus semantik daftar bila list-style: none */}
          <ol role="list">
            {steps.map(({ title, text }, index) => (
              <li key={title}>
                <span aria-hidden="true" className={styles.number}>
                  {String(index + 1).padStart(2, '0')}
                </span>
                <h3>{title}</h3>
                <p>{text}</p>
              </li>
            ))}
          </ol>
        </section>

        <section className={styles.faq} id="tanya-jawab" tabIndex={-1} aria-labelledby="judul-faq">
          <h2 id="judul-faq">Tanya jawab</h2>
          <div>
            {questions.map(({ question, answer }) => (
              <div className={styles.answer} key={question}>
                <h3>{question}</h3>
                <p>{answer}</p>
              </div>
            ))}
          </div>
        </section>
      </main>

      <footer className={styles.footer}>
        <p>
          <span translate="no">Sisretda</span> / Badan Pendapatan Daerah
        </p>
        <a href="#identitas-dan-navigasi">
          Kembali ke atas
          <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24">
            <path d="M12 20V4M5 11L12 4L19 11" />
          </svg>
        </a>
      </footer>
    </div>
  )
}
