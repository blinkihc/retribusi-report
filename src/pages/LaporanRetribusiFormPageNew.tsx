import { useQuery, useQueryClient } from '@tanstack/react-query'
import { format } from 'date-fns'
import { ArrowLeft, Check, ChevronRight, HelpCircle, Save, Send } from 'lucide-react'
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom'
import { toast } from 'sonner'
import FileUpload from '../components/LaporanForm/FileUpload'
import JenisRetribusiSelector from '../components/LaporanForm/JenisRetribusiSelector'
import { Button, Feedback, Notice, useInputMode } from '../components/sisretda'
import { DatePicker } from '../components/ui/date-picker'
import { useDevice } from '../hooks/use-device'
import { useMediaQuery } from '../hooks/use-media-query'
import { useProof } from '../hooks/use-proof'
import {
  checkDuplicateLaporan,
  getLaporanRetribusiDetail,
  type LaporanRetribusiCreateData,
  saveDeviceReport,
} from '../lib/api/laporan-retribusi'
import { getOPDList } from '../lib/api/opd'
import { Changed, type Item, type Snapshot } from '../lib/auth/device'
import { draftFor } from '../lib/auth/drafts'
import { useAuth } from '../lib/auth/useAuth'
import '../components/LaporanRetribusi/device.css'
import { businessClock } from '../lib/business-time'
import './laporan-wizard.css'

export default function LaporanRetribusiFormPage() {
  const { id } = useParams<{ id: string }>()
  const location = useLocation()
  return <ReportForm key={(id ?? 'create') + location.search} />
}

function ReportForm() {
  const keys = useInputMode()
  const location = useLocation()
  const { id } = useParams<{ id: string }>()
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const { user, token } = useAuth()
  const draft = useMemo(() => (user && token ? draftFor(user, token) : undefined), [user, token])
  const device = useDevice()
  const { vault, online } = device
  const restore = new URLSearchParams(location.search).get('device')
  const isEditMode = !!id
  const isOPDUser = user?.role === 'operator' && user?.opdId

  // Form state
  const [formData, setFormData] = useState<LaporanRetribusiCreateData>({
    opdId: 0,
    jenisRetribusiId: 0,
    tanggalSetor: '',
    nominal: '',
    keterangan: '',
  })

  const [errors, setErrors] = useState<Record<string, string>>({})
  const [uploadedFile, setUploadedFile] = useState<File | null>(null)
  const isFormPopulatedRef = useRef(false)
  const [deviceId] = useState(() => restore || crypto.randomUUID?.() || '')
  const [tiers, setTiers] = useState({ category: '', service: '' })
  const [needsProof, setNeedsProof] = useState(false)
  const [ready, setReady] = useState(false)
  const [problem, setProblem] = useState('')
  const [busy, setBusy] = useState(false)
  const [dirty, setDirty] = useState(false)
  const [nonce, retrySave] = useState(0)
  const [state, setState] = useState<
    'idle' | 'saving' | 'saved' | 'failed' | 'conflict' | 'missing'
  >('idle')
  const [last, setLast] = useState(0)
  const local = useRef<Item>()
  const localFile = useRef<File | null>(null)
  const base = useRef<string>()
  const queue = useRef(Promise.resolve())
  const sequence = useRef(0)
  const sending = useRef(false)
  const [serverError, setServerError] = useState('')
  const [legacy, setLegacy] = useState<string | null>(null)
  const [duplicateWarning, setDuplicateWarning] = useState<any>(null)
  const [uploadProgress, setUploadProgress] = useState(0)

  // Mobile Wizard State
  const [currentStep, setCurrentStep] = useState(1)
  const isDesktop = useMediaQuery('(min-width: 1024px)')

  const stepper = useRef<HTMLDivElement>(null)
  const banner = useRef<HTMLDivElement>(null)
  const [showSummary, setShowSummary] = useState(false)
  useEffect(() => {
    const current = banner.current
    if (!isDesktop || !current) return
    const measure = () => setShowSummary(current.getBoundingClientRect().top < 66)
    measure()
    window.addEventListener('scroll', measure, true)
    window.addEventListener('resize', measure)
    return () => {
      window.removeEventListener('scroll', measure, true)
      window.removeEventListener('resize', measure)
    }
  }, [isDesktop, ready])
  const actions = useRef<HTMLDivElement>(null)
  const previousStep = useRef(currentStep)
  useLayoutEffect(() => {
    if (previousStep.current === currentStep) return
    previousStep.current = currentStep
    stepper.current?.focus({ preventScroll: true })
    stepper.current?.scrollIntoView({ block: 'start', behavior: 'instant' })
  }, [currentStep])

  const STEPS = ['Instansi', 'Rincian', 'Bukti']
  useLayoutEffect(() => {
    window.scrollTo({ top: 0, behavior: 'instant' })
  }, [id])
  const [hint, setHint] = useState('')
  const info = (name: string, label: string, copy: string) => (
    <div className="lw-label">
      <label htmlFor={name}>{label}</label>
      <button
        type="button"
        className="lw-tip"
        aria-label={`Petunjuk ${label}`}
        aria-expanded={hint === name}
        onClick={() => setHint(hint === name ? '' : name)}
        onKeyDown={(e) => {
          if (e.key === 'Escape') setHint('')
        }}
      >
        <HelpCircle />
      </button>
      {hint === name && <small>{copy}</small>}
    </div>
  )

  // Check for Duplicates
  useEffect(() => {
    const checkDuplicate = async () => {
      // Only check if all required fields for uniqueness are present
      if (
        online &&
        formData.opdId &&
        formData.jenisRetribusiId &&
        formData.tanggalSetor &&
        formData.nominal
      ) {
        try {
          const result = await checkDuplicateLaporan({
            opdId: formData.opdId,
            jenisRetribusiId: formData.jenisRetribusiId,
            tanggalSetor: formData.tanggalSetor,
            nominal: formData.nominal,
            excludeId: isEditMode ? Number(id) : undefined,
          })

          if (result.exists) {
            setDuplicateWarning(result.data)
          } else {
            setDuplicateWarning(null)
          }
        } catch (_error) {
          setDuplicateWarning(null)
        }
      } else {
        setDuplicateWarning(null)
      }
    }

    const timer = setTimeout(checkDuplicate, 800) // Debounce 800ms
    return () => clearTimeout(timer)
  }, [
    online,
    formData.opdId,
    formData.jenisRetribusiId,
    formData.tanggalSetor,
    formData.nominal,
    isEditMode,
    id,
  ])

  // Fetch OPD list (for admin) or single OPD (for operator)
  const { data: opdList } = useQuery({
    queryKey: ['opd-list-all'],
    queryFn: () => getOPDList({ limit: 1000 }),
    enabled: !isOPDUser, // Admin fetches all OPDs
  })

  // Fetch operator's OPD info
  const { data: operatorOpdList } = useQuery({
    queryKey: ['opd-operator', user?.opdId],
    queryFn: () => getOPDList({ limit: 1000 }),
    enabled: Boolean(isOPDUser && !isEditMode), // Operator fetches their OPD for create mode
  })

  // Fetch laporan data for edit mode
  const { data: laporanData, isLoading: isLoadingLaporan } = useQuery({
    queryKey: ['laporan-retribusi-detail', user?.id, id],
    queryFn: () => getLaporanRetribusiDetail(Number(id)),
    enabled: isEditMode && !!user?.id,
  })

  const report = laporanData?.data
  const rejected = report?.status === 'rejected'
  // Hydrate once, before any control is editable. Never replace input on query refresh.
  useEffect(() => {
    if (isFormPopulatedRef.current || !user || !vault || (isEditMode && !report)) return
    let live = true
    async function hydrate() {
      if (!vault || !user) return
      vault.check()
      const resumed = restore ? await vault.load(restore) : undefined
      if (!live) return
      const info = resumed?.item.info
      if (
        info &&
        (info.reportId !== (id ? Number(id) : undefined) ||
          (user.role === 'operator' && info.fields.opdId !== user.opdId))
      )
        throw new Changed()
      if (!info && report && !['draft', 'rejected'].includes(report.status)) throw new Changed()
      if (report && user.role === 'operator' && report.opdId !== user.opdId) throw new Changed()
      base.current = info?.version ?? report?.version
      if (resumed && info) {
        local.current = resumed.item
        localFile.current = resumed.file
        setFormData(info.fields)
        setTiers({ category: info.category, service: info.service })
        setUploadedFile(resumed.file)
        setNeedsProof(!!info.missing)
        setCurrentStep(info.step)
        setLast(info.at)
        setState(info.missing ? 'missing' : 'saved')
      } else if (report) {
        setFormData({
          opdId: report.opdId,
          jenisRetribusiId: report.jenisRetribusiId,
          tanggalSetor: report.tanggalSetor.slice(0, 10),
          nominal: report.nominal,
          keterangan: report.keterangan ?? '',
        })
      } else {
        if (user.role === 'operator') setFormData((prev) => ({ ...prev, opdId: user.opdId ?? 0 }))
        try {
          setLegacy(draft?.read() ?? null)
        } catch {}
      }
      isFormPopulatedRef.current = true
      setReady(true)
    }
    hydrate().catch(() => {
      if (live)
        setProblem('Draf tidak tersedia untuk akun atau laporan ini. Buka kembali daftar Draf.')
    })
    return () => {
      live = false
    }
  }, [user, vault, report, id, isEditMode, restore, draft])

  useEffect(() => {
    if (serverError)
      document.querySelector('.lw-form .device-response')?.scrollIntoView({ block: 'center' })
    else if (state === 'conflict' || state === 'failed')
      document.querySelector('.lw-form .device-state')?.scrollIntoView({ block: 'center' })
  }, [serverError, state])
  const label = report ? (rejected ? 'Perbaikan ' : 'Edit ') + report.nomorLaporan : 'Laporan baru'
  function persist(snapshot: Snapshot, file: File | null) {
    if (!vault) return
    const n = ++sequence.current
    setState('saving')
    queue.current = queue.current.then(async () => {
      try {
        const saved = await vault.save(
          deviceId,
          local.current?.rev,
          snapshot,
          file,
          file === localFile.current ? local.current?.info.proof : undefined
        )
        local.current = saved
        localFile.current = file
        if (n === sequence.current) {
          setLast(saved.info.at)
          setState(saved.info.missing ? 'missing' : 'saved')
        }
      } catch (e) {
        if (n === sequence.current) setState(e instanceof Changed ? 'conflict' : 'failed')
      }
    })
  }
  useLayoutEffect(() => {
    if (!ready || !dirty || sending.current) return
    persist(
      {
        fields: formData,
        ...tiers,
        step: currentStep,
        version: base.current,
        reportId: id ? Number(id) : undefined,
        label,
        missing: needsProof,
      },
      uploadedFile
    )
  }, [ready, dirty, formData, tiers, currentStep, uploadedFile, needsProof, nonce])

  // Only the two explicit buttons may initiate server writes.
  async function post(intent: 'save' | 'send') {
    if (sending.current || !token || !vault || !online || state === 'conflict' || !validateForm())
      return
    if (isEditMode && !base.current) {
      setServerError('Muat ulang untuk mendapatkan versi laporan.')
      return
    }
    sending.current = true
    setBusy(true)
    setServerError('')
    try {
      await queue.current
      vault.check()
      if (local.current) await vault.assertCurrent(local.current)
      const data = prepareFormData()
      data.set('deviceId', deviceId)
      data.set('intent', intent)
      if (base.current) data.set('baseVersion', base.current)
      const saved = await saveDeviceReport(
        id ? Number(id) : undefined,
        data,
        token,
        setUploadProgress
      )
      vault.check()
      if (!saved.success || !saved.data?.id || (id && saved.data.id !== Number(id)))
        throw new Error()
      if (local.current) {
        try {
          await vault.remove(local.current)
        } catch {
          toast.warning(
            'Server sudah menerima laporan. Draf perangkat berubah atau gagal dibersihkan. Periksa daftar sebelum mencoba lagi.'
          )
        }
      }
      vault.check()
      queryClient.invalidateQueries({ queryKey: ['laporan-retribusi'] })
      queryClient.invalidateQueries({ queryKey: ['laporan-retribusi-detail'] })
      toast.success(
        intent === 'send' ? 'Laporan berhasil dikirim' : 'Perubahan tersimpan di server'
      )
      navigate(
        '/dashboard/laporan-retribusi?tab=' +
          (intent === 'send' ? 'final' : rejected ? 'ditolak' : 'draft'),
        { replace: true }
      )
    } catch (error) {
      if (error instanceof Changed) setState('conflict')
      else {
        const response = (error as { response?: { status: number; data?: { message?: string } } })
          .response
        if (!response)
          setServerError(
            'Belum ada konfirmasi server. Periksa koneksi dan coba lagi dengan tombol yang sama.'
          )
        else if (response.status >= 500)
          setServerError(
            `Server mengalami gangguan (${response.status}). Coba lagi dengan tombol yang sama. Jangan buat laporan baru.`
          )
        else
          setServerError(
            response.data?.message ||
              `Server menolak permintaan (${response.status}). Periksa isian dan hak akses.`
          )
      }
    } finally {
      setBusy(false)
      sending.current = false
      setUploadProgress(0)
    }
  }

  // Convert form data to FormData for file upload
  const prepareFormData = (): FormData => {
    const data = new FormData()

    data.append('opdId', formData.opdId.toString())
    data.append('jenisRetribusiId', formData.jenisRetribusiId.toString())
    data.append('tanggalSetor', formData.tanggalSetor)
    data.append('nominal', formData.nominal.replace(/\.$/, ''))
    if (isEditMode || formData.keterangan) {
      data.append('keterangan', formData.keterangan ?? '')
    }
    if (uploadedFile) {
      data.append('fileBukti', uploadedFile)
    }

    return data
  }

  // Validate form
  const validateForm = (): boolean => {
    const newErrors: Record<string, string> = {}

    if (!formData.opdId || formData.opdId === 0) {
      newErrors.opdId = 'OPD wajib dipilih'
    }
    if (!formData.jenisRetribusiId || formData.jenisRetribusiId === 0) {
      newErrors.jenisRetribusiId = 'Pilih kategori, pelayanan, lalu jenis retribusi.'
    }
    if (!formData.tanggalSetor) {
      newErrors.tanggalSetor = 'Pilih tanggal setor.'
    }
    if (!formData.nominal || Number(formData.nominal) <= 0) {
      newErrors.nominal = 'Nominal harus lebih dari 0'
    }
    if (!uploadedFile && (!report?.fileBukti || needsProof)) {
      newErrors.file = 'Bukti pembayaran wajib diunggah'
    }

    setErrors(newErrors)
    if (Object.keys(newErrors).length) {
      requestAnimationFrame(() => {
        const invalid = document.querySelector<HTMLElement>(
          '.lw-form [aria-invalid=true]:not(:disabled)'
        )
        invalid?.focus()
        if (!invalid)
          document
            .querySelector<HTMLElement>('.lw-form [role=alert]')
            ?.scrollIntoView({ block: 'center' })
      })
    }
    return Object.keys(newErrors).length === 0
  }

  // Wizard Handlers
  const validateStep = (step: number): boolean => {
    const newErrors: Record<string, string> = {}
    let isValid = true

    if (step === 1) {
      if (!formData.opdId || formData.opdId === 0) {
        newErrors.opdId = 'OPD wajib dipilih'
        isValid = false
      }
      if (!formData.jenisRetribusiId || formData.jenisRetribusiId === 0) {
        newErrors.jenisRetribusiId = 'Pilih kategori, pelayanan, lalu jenis retribusi.'
        isValid = false
      }
    }

    if (step === 2) {
      if (!formData.tanggalSetor) {
        newErrors.tanggalSetor = 'Pilih tanggal setor.'
        isValid = false
      }
      if (!formData.nominal || Number(formData.nominal) <= 0) {
        newErrors.nominal = 'Nominal harus lebih dari 0'
        isValid = false
      }
    }

    if (step === 3) {
      if (!uploadedFile && (!report?.fileBukti || needsProof)) {
        newErrors.file = 'Bukti pembayaran wajib diunggah'
        isValid = false
      }
    }

    setErrors(newErrors)
    if (Object.keys(newErrors).length) {
      requestAnimationFrame(() => {
        const invalid = document.querySelector<HTMLElement>(
          '.lw-form [aria-invalid=true]:not(:disabled)'
        )
        invalid?.focus()
        if (!invalid)
          document
            .querySelector<HTMLElement>('.lw-form [role=alert]')
            ?.scrollIntoView({ block: 'center' })
      })
    }
    return isValid
  }

  const handleNext = () => {
    if (validateStep(currentStep)) {
      setHint('')
      setDirty(true)
      setCurrentStep((prev) => Math.min(prev + 1, 3))
    }
  }

  const handlePrev = () => {
    setDirty(true)
    setHint('')
    setCurrentStep((prev) => Math.max(prev - 1, 1))
  }

  // Keep the decimal as a string, including a trailing separator during input.
  const handleNominalChange = (value: string) => {
    const cleaned = value.replace(/\./g, '').replace(/[^0-9,]/g, '')
    const [whole, cents, ...extra] = cleaned.split(',')
    if (extra.length || whole.length > 13 || cents?.length > 2) return
    setFormData({
      ...formData,
      nominal: cents === undefined ? whole : `${whole || '0'}.${cents}`,
    })
  }
  const formatCurrencyDisplay = (value: string) =>
    value.replace('.', ',').replace(/\B(?=(\d{3})+(?!\d))/g, '.')

  const [fileError, setFileError] = useState('')
  const { url: existingProof, failed, reload } = useProof(report)
  const backTab = rejected ? 'ditolak' : 'draft'
  const back = location.state?.origin
  const backUrl = `/dashboard/laporan-retribusi${back?.search ?? `?tab=${backTab}`}`

  if (problem || (!vault && device.failed))
    return (
      <div className="srui lw-form">
        <Notice error>
          {problem || 'Periksa koneksi, sesi dan dukungan penyimpanan aman peramban ini.'}
        </Notice>
        <Link className="lw-back" to="/dashboard/laporan-retribusi?tab=draft">
          Daftar Draf
        </Link>{' '}
        {!problem && <Button onClick={device.retry}>Coba lagi</Button>}
      </div>
    )
  if (isLoadingLaporan || (!ready && (!id || !!report)))
    return (
      <div className="srui">
        <Feedback kind="loading">Memuat laporan…</Feedback>
      </div>
    )
  if (isEditMode && !report)
    return (
      <div className="srui">
        <Feedback
          kind="error"
          retry={() => queryClient.invalidateQueries({ queryKey: ['laporan-retribusi-detail'] })}
        >
          Laporan tidak dapat dimuat.
        </Feedback>
      </div>
    )
  // Get OPD info - from opdList (admin create), operatorOpdList (operator create), or laporanData (edit mode)
  const selectedOPD = isOPDUser
    ? operatorOpdList?.data?.find((o) => o.id === formData.opdId)
    : opdList?.data?.find((o) => o.id === formData.opdId)
  const opdKode = isEditMode ? laporanData?.data?.opdKode : selectedOPD?.kode

  // Check if operator OPD data is still loading
  const isOperatorOpdLoading = isOPDUser && !isEditMode && !operatorOpdList

  const goBack = (
    <Link className="lw-back" to={backUrl} state={{ restore: back }}>
      <ArrowLeft /> Daftar laporan
    </Link>
  )
  const title = rejected ? 'Perbaiki laporan' : isEditMode ? 'Edit draf' : 'Buat laporan'
  const clear = (key: string) => setErrors((prev) => ({ ...prev, [key]: '' }))
  return (
    <div className={`srui lw-form ${keys}`}>
      {goBack}
      <div className="sd-row lw-title">
        <h1>{title}</h1>
        {report && <span>{report.nomorLaporan}</span>}
      </div>
      <div
        ref={banner}
        className="device-state"
        role="status"
        data-warning={!online || ['missing', 'failed', 'conflict'].includes(state)}
      >
        {!online && <strong>Offline · Simpan ke server dan kirim perlu koneksi</strong>}
        {state === 'idle' && 'Isian otomatis disimpan di perangkat ini.'}
        {state === 'saving' && 'Menyimpan di perangkat…'}
        {(state === 'saved' || state === 'missing') && (
          <>
            Tersimpan di perangkat · {businessClock(new Date(last))} WIB
            {state === 'saved' && uploadedFile ? ' · Termasuk bukti' : ''}
          </>
        )}
        {state === 'missing' && ' Bukti tidak tersimpan. Pilih ulang bukti.'}
        {state === 'failed' && (
          <>
            Perubahan belum tersimpan. Periksa ruang atau izin penyimpanan.{' '}
            {uploadedFile ? 'Pilih ulang bukti saat membuka kembali.' : ''}
            <button type="button" onClick={() => retrySave((n) => n + 1)}>
              Coba lagi
            </button>
          </>
        )}
        {state === 'conflict' &&
          'Draf telah berubah atau dihapus di tab lain. Isian ini belum tersimpan.'}
        <Link to="/dashboard/laporan-retribusi?tab=draft">Lihat Draf</Link>
      </div>
      {legacy && !dirty && (
        <Button
          onClick={() => {
            try {
              if (draft?.read() !== legacy) return
              const old = JSON.parse(legacy)
              if (isOPDUser && old.opdId !== user?.opdId) return
              setFormData(old)
              setDirty(true)
            } catch {
              toast.error('Draf lama tidak dapat dibuka')
            }
          }}
        >
          Pulihkan isian tab versi lama
        </Button>
      )}
      {report && base.current !== report.version && (
        <Notice error>
          Versi server berubah. Periksa daftar laporan. Simpan ulang hanya untuk memeriksa
          permintaan sebelumnya.
        </Notice>
      )}
      {serverError && (
        <div className="device-response" role="alert">
          <Notice error>{serverError}</Notice>
        </div>
      )}
      {!isDesktop && (
        <div
          className="lr-wizard"
          ref={stepper}
          tabIndex={-1}
          role="group"
          aria-label={`Langkah ${currentStep} dari 3, ${STEPS[currentStep - 1]}`}
        >
          {STEPS.map((step, i) => (
            <span key={step} aria-current={currentStep === i + 1 ? 'step' : undefined}>
              {currentStep > i + 1 ? <Check /> : <b>{i + 1}</b>}
              {step}
            </span>
          ))}
          <i aria-hidden="true" style={{ transform: `translateX(${(currentStep - 1) * 100}%)` }} />
        </div>
      )}
      {rejected && report.rejectionReason && (isDesktop || currentStep === 1) && (
        <Notice error>
          <strong>Alasan penolakan</strong>
          <p>{report.rejectionReason}</p>
        </Notice>
      )}
      {duplicateWarning && (
        <div role="status" className="lw-caution">
          <strong>Laporan serupa ditemukan</strong>
          <p>
            {duplicateWarning.nomorLaporan} · {duplicateWarning.submittedByName} ·{' '}
            {duplicateWarning.status}
          </p>
        </div>
      )}
      <div
        className="lw-sections"
        ref={(node) => node?.toggleAttribute('inert', busy)}
        onChangeCapture={(e) => {
          if ((e.target as HTMLInputElement).type !== 'file') setDirty(true)
        }}
        onFocusCapture={({ target }) => {
          if (isDesktop || !actions.current) return
          const r = target.getBoundingClientRect()
          if (r.top < 68 || r.bottom > actions.current.getBoundingClientRect().top)
            target.scrollIntoView({ block: 'center', behavior: 'instant' })
        }}
      >
        <section hidden={!isDesktop && currentStep !== 1} aria-label="Instansi">
          {isDesktop && <h2>Instansi</h2>}
          <div className="sd-field">
            {info(
              'opd',
              'OPD',
              'Organisasi perangkat daerah yang menerima setoran. Untuk operator, OPD mengikuti akun.'
            )}
            {isOPDUser || isEditMode ? (
              <output id="opd">
                {isOperatorOpdLoading
                  ? 'Memuat OPD…'
                  : report?.opdNama || selectedOPD?.nama || 'OPD tidak ditemukan'}
              </output>
            ) : (
              <select
                id="opd"
                value={formData.opdId}
                aria-invalid={!!errors.opdId}
                required
                onChange={(e) => {
                  clear('opdId')
                  setTiers({ category: '', service: '' })
                  setFormData({ ...formData, opdId: Number(e.target.value), jenisRetribusiId: 0 })
                }}
              >
                <option value="0">Pilih OPD</option>
                {opdList?.data.map((opd) => (
                  <option key={opd.id} value={opd.id}>
                    {opd.nama}
                  </option>
                ))}
              </select>
            )}
            {errors.opdId && <p role="alert">{errors.opdId}</p>}
          </div>
          <JenisRetribusiSelector
            key={formData.opdId}
            initialCategory={tiers.category}
            initialService={tiers.service}
            onTierChange={(category, service) => setTiers({ category, service })}
            opdId={formData.opdId}
            opdKode={opdKode}
            selectedJenisId={formData.jenisRetribusiId}
            onJenisChange={(jenisId) => {
              if (jenisId) clear('jenisRetribusiId')
              setFormData((prev) => ({ ...prev, jenisRetribusiId: jenisId }))
            }}
            errors={errors}
          />
        </section>
        <section hidden={!isDesktop && currentStep !== 2} aria-label="Rincian">
          {isDesktop && <h2>Rincian</h2>}
          <div className="sd-field">
            {info('tanggal', 'Tanggal setor', 'Gunakan tanggal pada bukti setoran ke kas daerah.')}
            <DatePicker
              date={
                formData.tanggalSetor ? new Date(`${formData.tanggalSetor}T12:00:00`) : undefined
              }
              invalid={!!errors.tanggalSetor}
              setDate={(date) => {
                setDirty(true)
                clear('tanggalSetor')
                setFormData({ ...formData, tanggalSetor: date ? format(date, 'yyyy-MM-dd') : '' })
              }}
            />
            {errors.tanggalSetor && <p role="alert">{errors.tanggalSetor}</p>}
          </div>
          <div className="sd-field">
            {info(
              'nominal',
              'Nominal setoran',
              'Masukkan nominal sesuai bukti. Gunakan koma untuk sen.'
            )}
            <div className="lw-money">
              <span>Rp</span>
              <input
                id="nominal"
                inputMode="decimal"
                placeholder="0"
                required
                aria-invalid={!!errors.nominal}
                value={formatCurrencyDisplay(formData.nominal)}
                onChange={(e) => {
                  clear('nominal')
                  handleNominalChange(e.target.value)
                }}
              />
            </div>
            {errors.nominal && <p role="alert">{errors.nominal}</p>}
          </div>
        </section>
        <section hidden={!isDesktop && currentStep !== 3} aria-label="Bukti">
          {isDesktop && <h2>Bukti</h2>}
          <div className="lw-proof">
            <div className="sd-row">
              <strong>Bukti pembayaran</strong>
              {failed && <Button onClick={reload}>Muat ulang bukti lama</Button>}
              {existingProof && (
                <a href={existingProof} target="_blank" rel="noreferrer">
                  Buka bukti lama
                </a>
              )}
            </div>
            <FileUpload
              file={uploadedFile}
              onFileChange={(file) => {
                setDirty(true)
                setNeedsProof(false)
                setUploadedFile(file)
                clear('file')
              }}
              invalidFile={!!fileError}
              error={fileError || errors.file}
              onError={setFileError}
              progress={uploadProgress}
              existing={!!report?.fileBukti}
            />
          </div>
          <div className="sd-field">
            {info(
              'keterangan',
              'Keterangan (opsional)',
              'Tambahkan catatan yang perlu diketahui verifikator.'
            )}
            <textarea
              id="keterangan"
              rows={3}
              value={formData.keterangan}
              onChange={(e) => setFormData({ ...formData, keterangan: e.target.value })}
              placeholder="Tambahkan catatan…"
            />
          </div>
        </section>
      </div>
      <div className="lr-wizard-actions sd-row" ref={actions}>
        {isDesktop ? (
          <Link className="sd-btn quiet" to={backUrl} state={{ restore: back }}>
            Batal
          </Link>
        ) : currentStep > 1 ? (
          <Button tone="quiet" disabled={busy} onClick={handlePrev}>
            <ArrowLeft />
            Kembali
          </Button>
        ) : (
          <span />
        )}
        {isDesktop && showSummary && (
          <small
            className="device-summary"
            aria-hidden="true"
            data-warning={
              !online || !!serverError || ['failed', 'missing', 'conflict'].includes(state)
            }
          >
            {!online && <strong>Offline · </strong>}
            {state === 'idle' && 'Simpan otomatis di perangkat'}
            {state === 'saving' && 'Menyimpan di perangkat…'}
            {state === 'saved' && `Tersimpan di perangkat · ${businessClock(new Date(last))} WIB`}
            {state === 'failed' && 'Perubahan belum tersimpan'}
            {state === 'missing' && 'Bukti belum tersimpan'}
            {state === 'conflict' && 'Draf berubah di tab lain'}
            {online && serverError && ' · Server belum mengonfirmasi'}
          </small>
        )}
        {!isDesktop && currentStep < 3 ? (
          <Button tone="primary" onClick={handleNext}>
            Lanjut
            <ChevronRight />
          </Button>
        ) : (
          <div className="sd-group">
            <Button
              onClick={() => post('save')}
              disabled={busy || !!fileError || !online || state === 'conflict'}
              aria-label={rejected ? 'Simpan perubahan' : 'Simpan draf'}
            >
              <Save />
              <span className="lw-save-short">Simpan</span>
              <span className="lw-save-long">{rejected ? 'Simpan perubahan' : 'Simpan draf'}</span>
            </Button>
            <Button
              tone="primary"
              disabled={busy || !!fileError || !online || state === 'conflict'}
              onClick={() => post('send')}
            >
              <Send />
              {busy ? 'Memproses…' : 'Kirim'}
            </Button>
          </div>
        )}
      </div>
    </div>
  )
}
