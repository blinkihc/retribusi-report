import { businessDay } from '../lib/business-time'
/**
 * Login Page — dengan Rate Limiting & CAPTCHA Matematika
 *
 * Fungsi yang dipertahankan:
 * - Nama pengguna & kata sandi (validasi di loginAction)
 * - CAPTCHA matematika (dimuat saat halaman dibuka, dimuat ulang otomatis setelah login gagal karena soal hanya berlaku sekali, bisa dicoba lagi jika gagal dimuat)
 * - Tombol tampilkan/sembunyikan kata sandi
 * - Ingat saya (JWT 7 hari)
 * - Status memuat saat mengirim, pesan gagal, dan sisa percobaan
 *
 * Tampilan mengikuti identitas internal Sisretda (Public Sans, biru tinta, kuning, garis tipis).
 */

import { Eye, EyeOff, RefreshCw } from 'lucide-react'
import { useCallback, useEffect, useState } from 'react'
import { Form, Link, useActionData, useNavigation } from 'react-router-dom'
import '../components/sisretda/sisretda.css'
import styles from './LoginPage.module.css'

type ActionData = {
  success: boolean
  message?: string
  errors?: string[]
  captchaError?: boolean
  remainingAttempts?: number
}

async function fetchCaptcha(): Promise<{ id: string; question: string } | null> {
  try {
    const res = await fetch('/api/captcha')
    if (!res.ok) return null
    const json = await res.json()
    return json.data ?? null
  } catch {
    return null
  }
}

export default function LoginPage() {
  const actionData = useActionData() as ActionData | undefined
  const navigation = useNavigation()
  const isSubmitting = navigation.state === 'submitting'
  const [showPassword, setShowPassword] = useState(false)
  const [answer, setAnswer] = useState('')

  // CAPTCHA state
  const [captcha, setCaptcha] = useState<{ id: string; question: string } | null>(null)
  const [captchaLoading, setCaptchaLoading] = useState(false)

  const loadCaptcha = useCallback(async () => {
    setCaptchaLoading(true)
    const data = await fetchCaptcha()
    setCaptcha(data)
    setCaptchaLoading(false)
  }, [])

  useEffect(() => {
    loadCaptcha()
  }, [loadCaptcha])

  // Soal CAPTCHA hanya berlaku sekali. Setelah login gagal (kata sandi salah, captcha salah,
  // atau kadaluarsa) soal lama sudah hangus, jadi muat soal baru dan kosongkan jawaban.
  useEffect(() => {
    if (actionData && !actionData.success) {
      setAnswer('')
      loadCaptcha()
    }
  }, [actionData, loadCaptcha])

  const failed = actionData && !actionData.success
  const captchaWrong = Boolean(actionData?.captchaError)

  return (
    <div className={styles.page}>
      <a className={styles.skip} href="#form-masuk">
        Lewati ke formulir masuk
      </a>
      <header className={styles.header}>
        <Link to="/" className={styles.brand} aria-label="Sisretda, kembali ke beranda">
          <svg aria-hidden="true" width="40" height="40" viewBox="0 0 24 24" fill="none">
            <path
              fill="#153FA5"
              d="M6 1H18L14.5 6H7L5.7 8.1 19 12.8 22 14 16 23H3L6.5 18H14.5L15.7 16.2 3 11.6 0 10.4Z"
            />
            <path fill="#F7BC35" d="M19.8 1H24L20.5 6H16.3Z" />
          </svg>
          <span translate="no">Sisretda</span>
        </Link>
        <Link to="/" className={styles.back}>
          Beranda
        </Link>
      </header>

      <main className={styles.main}>
        <section className={styles.card} aria-labelledby="judul-masuk">
          <p className={styles.agency}>Badan Pendapatan Daerah</p>
          <h1 id="judul-masuk">Masuk ke Sisretda</h1>
          <p className={styles.lead}>Gunakan akun dari Bapenda.</p>

          <Form method="post" id="form-masuk" className={styles.form}>
            {new URLSearchParams(window.location.search).get('local') === '1' && !failed && (
              <p role="status" className={styles.alert}>
                Anda sudah keluar di perangkat ini. Server belum mengonfirmasi penutupan sesi.
              </p>
            )}
            {failed && (
              <div className={styles.alert} role="alert">
                <strong>Login gagal</strong>
                <span>{actionData.message || 'Periksa kembali nama pengguna dan kata sandi.'}</span>
                {typeof actionData.remainingAttempts === 'number' &&
                  actionData.remainingAttempts > 0 &&
                  !actionData.message?.includes('Sisa percobaan') && (
                    <span>
                      Sisa percobaan: <strong>{actionData.remainingAttempts}</strong>
                    </span>
                  )}
              </div>
            )}

            <div className={styles.field}>
              <label htmlFor="username">Nama pengguna</label>
              <input
                id="username"
                name="username"
                type="text"
                autoComplete="username"
                autoCapitalize="none"
                spellCheck={false}
                placeholder="Masukkan nama pengguna"
                required
              />
            </div>

            <div className={styles.field}>
              <label htmlFor="password">Kata sandi</label>
              <div className={styles.password}>
                <input
                  id="password"
                  name="password"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="current-password"
                  placeholder="Masukkan kata sandi"
                  required
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  aria-label={showPassword ? 'Sembunyikan kata sandi' : 'Tampilkan kata sandi'}
                  aria-pressed={showPassword}
                >
                  {showPassword ? <EyeOff aria-hidden="true" /> : <Eye aria-hidden="true" />}
                </button>
              </div>
            </div>

            <div className={styles.field}>
              <label htmlFor="captchaAnswer">Verifikasi anti-bot</label>
              <div className={styles.captcha} data-wrong={captchaWrong || undefined}>
                {captchaLoading ? (
                  <span className={styles.loading} role="status">
                    Memuat soal…
                  </span>
                ) : captcha ? (
                  <>
                    <span className={styles.question}>{captcha.question}</span>
                    <button
                      type="button"
                      onClick={loadCaptcha}
                      className={styles.refresh}
                      title="Muat soal baru"
                      aria-label="Muat soal baru"
                    >
                      <RefreshCw aria-hidden="true" />
                    </button>
                    {/* Hidden field untuk dikirim ke server */}
                    <input type="hidden" name="captchaId" value={captcha.id} />
                  </>
                ) : (
                  <button type="button" onClick={loadCaptcha} className={styles.retry}>
                    Gagal memuat CAPTCHA — klik untuk coba lagi
                  </button>
                )}
              </div>
              <input
                id="captchaAnswer"
                name="captchaAnswer"
                type="number"
                inputMode="numeric"
                autoComplete="off"
                value={answer}
                onChange={(event) => setAnswer(event.target.value)}
                placeholder="Masukkan jawaban…"
                aria-invalid={captchaWrong || undefined}
                aria-describedby={captchaWrong ? 'captcha-salah' : undefined}
                required
              />
              {captchaWrong && (
                <p id="captcha-salah" className={styles.error}>
                  Jawaban salah atau CAPTCHA kadaluarsa. Soal baru telah dimuat.
                </p>
              )}
            </div>

            <div className={styles.remember}>
              <input id="rememberMe" name="rememberMe" type="checkbox" />
              <label htmlFor="rememberMe">Ingat saya selama 7 hari</label>
            </div>

            <button type="submit" className={styles.submit} disabled={isSubmitting || !captcha}>
              {isSubmitting ? (
                <>
                  <span className={styles.spinner} aria-hidden="true" />
                  Memeriksa…
                </>
              ) : (
                'Masuk'
              )}
            </button>
          </Form>
        </section>
      </main>

      <footer className={styles.footer}>
        <p>
          © {businessDay().slice(0, 4)} Sisretda oleh{' '}
          <a href="https://tigasama.com" target="_blank" rel="noopener noreferrer">
            Tigasama
          </a>
          . Hak cipta dilindungi.
        </p>
      </footer>
    </div>
  )
}
