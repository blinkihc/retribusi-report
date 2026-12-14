import { Feedback, Field } from '../components/sisretda'
/**
 * OPD-Pelayanan Form Page
 *
 * Form for creating OPD-Pelayanan relationship
 * - Toast notifications for success/error feedback
 *
 * Last Updated: 2025-11-14
 */

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { AlertCircle, ArrowLeft, Link2, Loader2, Save } from 'lucide-react'
import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { toast } from 'sonner'
import { getJenisRetribusiList } from '../lib/api/jenis-retribusi'
import { getOPDList } from '../lib/api/opd'
import { createOPDPelayanan, type OPDPelayananCreateData } from '../lib/api/opd-pelayanan'

export default function OPDPelayananFormPage() {
  const navigate = useNavigate()
  const queryClient = useQueryClient()

  // Form state
  const [formData, setFormData] = useState({
    opdKode: '',
    jenisRetribusiKode: '',
  })

  const [opdFilter, setOpdFilter] = useState('')
  const [typeFilter, setTypeFilter] = useState('')
  const [errors, setErrors] = useState<Record<string, string>>({})

  // Fetch OPD list for dropdown
  const {
    isError: opdFailed,
    refetch: retryOpd,
    data: opdList,
    isLoading: isLoadingOPD,
  } = useQuery({
    queryKey: ['opd-list-all'],
    queryFn: () => getOPDList({ limit: 1000 }),
  })

  // Fetch Jenis Retribusi list for dropdown
  const {
    isError: typeFailed,
    refetch: retryType,
    data: jenisRetribusiList,
    isLoading: isLoadingJenisRetribusi,
  } = useQuery({
    queryKey: ['jenis-retribusi-list-all'],
    queryFn: () => getJenisRetribusiList({ limit: 1000 }),
  })

  // Debug: Log data

  // Create mutation
  const createMutation = useMutation({
    mutationFn: createOPDPelayanan,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['opd-pelayanan-list'] })
      toast.success('Hubungan OPD-Pelayanan berhasil ditambahkan')
      navigate('/dashboard/settings?tab=opd-pelayanan')
    },
    onError: (error: any) => {
      const errorData = error.response?.data
      let errorMessage = 'Gagal menyimpan data'
      const fieldErrors: Record<string, string> = {}

      if (errorData?.errors && Array.isArray(errorData.errors)) {
        const errorMessages = errorData.errors.map((e: any) => {
          const field = e.path?.[0] || e.path?.join('.') || 'unknown'
          const message = e.message || 'Invalid value'
          fieldErrors[field] = message
          return `• ${field}: ${message}`
        })
        errorMessage = `${errorData.message || 'Validasi gagal'}:\n${errorMessages.join('\n')}`
      } else if (errorData?.message) {
        errorMessage = errorData.message
      } else if (error.message) {
        errorMessage = error.message
      }

      toast.error('Gagal menyimpan hubungan OPD-Pelayanan')
      setErrors({ submit: errorMessage, ...fieldErrors })
    },
  })

  // Handle select change
  const handleChange = (e: React.ChangeEvent<HTMLSelectElement>) => {
    const { name, value } = e.target

    setFormData((prev) => ({
      ...prev,
      [name]: value,
    }))

    // Clear error for this field
    if (errors[name]) {
      setErrors((prev) => {
        const newErrors = { ...prev }
        delete newErrors[name]
        return newErrors
      })
    }
  }

  // Validate form
  const validateForm = (): boolean => {
    const newErrors: Record<string, string> = {}

    if (!formData.opdKode) {
      newErrors.opdKode = 'OPD wajib dipilih'
    }

    if (!formData.jenisRetribusiKode) {
      newErrors.jenisRetribusiKode = 'Jenis Retribusi wajib dipilih'
    }

    setErrors(newErrors)
    return Object.keys(newErrors).length === 0
  }

  // Handle submit
  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()

    // Clear previous errors
    setErrors({})

    // Client-side validation
    if (!validateForm()) {
      const form = e.currentTarget
      requestAnimationFrame(() => form.querySelector<HTMLElement>('[aria-invalid=true]')?.focus())
      return
    }

    // Find selected jenis retribusi to get the nama
    const selectedJenisRetribusi = jenisRetribusiList?.data.find(
      (jr) => jr.kode === formData.jenisRetribusiKode
    )

    if (!selectedJenisRetribusi) {
      setErrors({ jenisRetribusiKode: 'Jenis Retribusi tidak valid' })
      return
    }

    // Prepare data for backend (backend expects kodeOpd and namaJenisRetribusi)
    const dataToSubmit: OPDPelayananCreateData = {
      kodeOpd: formData.opdKode,
      namaJenisRetribusi: selectedJenisRetribusi.nama,
    }

    createMutation.mutate(dataToSubmit)
  }

  const isLoading = createMutation.isPending
  const isPageLoading = isLoadingOPD || isLoadingJenisRetribusi

  if (opdFailed || typeFailed)
    return (
      <div className="work-stack">
        <Link className="sd-btn" to="/dashboard/settings?tab=opd-pelayanan">
          Kembali ke relasi
        </Link>
        <Feedback
          kind="error"
          retry={() => {
            retryOpd()
            retryType()
          }}
        >
          Pilihan gagal dimuat.
        </Feedback>
      </div>
    )
  if (isPageLoading) return <Feedback kind="loading">Memuat formulir…</Feedback>
  return (
    <div className="work-editor">
      <div>
        {/* Header */}
        <div className="mb-6">
          <Link to="/dashboard/settings?tab=opd-pelayanan" className="sd-btn quiet mb-4">
            <ArrowLeft className="h-4 w-4" />
            Kembali ke relasi
          </Link>
          <div className="flex items-center gap-3">
            <div className="hidden">
              <Link2 className="h-6 w-6 text-primary-600" />
            </div>
            <div>
              <h1 className="text-2xl font-bold text-inherit">Tambah relasi</h1>
              <p className="mt-1 text-sm text-gray-600">
                Hubungkan OPD dengan Jenis Retribusi yang dilayani
              </p>
            </div>
          </div>
        </div>

        {/* Error Alert */}
        {errors.submit && (
          <div role="alert" className="mb-6 rounded-lg bg-red-50 border border-red-200 p-4">
            <div className="flex items-start gap-3">
              <AlertCircle className="h-5 w-5 text-red-600 flex-shrink-0 mt-0.5" />
              <div className="flex-1">
                <h3 className="text-sm font-medium text-red-800">Gagal menyimpan data</h3>
                <p className="mt-1 text-sm text-red-700 whitespace-pre-line">{errors.submit}</p>

                {/* Show validation errors if any */}
                {Object.keys(errors).filter((k) => k !== 'submit').length > 0 && (
                  <ul className="mt-2 list-disc list-inside text-sm text-red-700 space-y-1">
                    {Object.entries(errors)
                      .filter(([key]) => key !== 'submit')
                      .map(([key, message]) => (
                        <li key={key}>
                          <strong className="capitalize">{key}:</strong> {message}
                        </li>
                      ))}
                  </ul>
                )}
              </div>
            </div>
          </div>
        )}

        {/* Form */}
        <form onSubmit={handleSubmit} className="work-sheet">
          <div className="space-y-5">
            {/* OPD */}
            <div>
              <label htmlFor="opdKode" className="block text-sm font-medium text-gray-700">
                OPD <span className="text-red-700">*</span>
              </label>
              <Field label="Cari OPD">
                <input
                  type="search"
                  placeholder="Kode atau nama"
                  value={opdFilter}
                  onChange={(e) => setOpdFilter(e.target.value)}
                />
              </Field>
              <select
                id="opdKode"
                aria-invalid={!!errors.opdKode}
                aria-describedby={errors.opdKode ? 'err-opdKode' : undefined}
                name="opdKode"
                value={formData.opdKode}
                onChange={handleChange}
                disabled={isLoadingOPD}
                className={`mt-1 block w-full rounded-lg border ${
                  errors.opdKode ? 'border-red-300' : 'border-gray-300'
                } px-3 py-2 text-sm focus:border-primary-500 focus:outline-none focus:ring-1 focus:ring-primary-500 disabled:bg-gray-100 disabled:cursor-not-allowed`}
              >
                <option value="">{isLoadingOPD ? 'Memuat data OPD...' : 'Pilih OPD'}</option>
                {opdList?.data && opdList.data.length > 0
                  ? opdList.data
                      .filter(
                        (x) =>
                          x.kode === formData.opdKode ||
                          `${x.kode} ${x.nama}`.toLowerCase().includes(opdFilter.toLowerCase())
                      )
                      .map((opd) => (
                        <option key={opd.kode} value={opd.kode}>
                          {opd.kode} - {opd.nama}
                        </option>
                      ))
                  : !isLoadingOPD && (
                      <option value="" disabled>
                        Tidak ada data OPD
                      </option>
                    )}
              </select>
              {errors.opdKode && (
                <p id="err-opdKode" className="mt-1 text-sm text-red-700">
                  {errors.opdKode}
                </p>
              )}
              {!isLoadingOPD && opdList?.data && opdList.data.length === 0 && (
                <p className="mt-1 text-sm text-amber-600">
                  Belum ada data OPD. Silakan tambahkan data OPD terlebih dahulu.
                </p>
              )}
            </div>

            {/* Jenis Retribusi */}
            <div>
              <label
                htmlFor="jenisRetribusiKode"
                className="block text-sm font-medium text-gray-700"
              >
                Jenis Retribusi <span className="text-red-700">*</span>
              </label>
              <Field label="Cari jenis">
                <input
                  type="search"
                  placeholder="Kode atau nama"
                  value={typeFilter}
                  onChange={(e) => setTypeFilter(e.target.value)}
                />
              </Field>
              <select
                id="jenisRetribusiKode"
                aria-invalid={!!errors.jenisRetribusiKode}
                aria-describedby={errors.jenisRetribusiKode ? 'err-jenisRetribusiKode' : undefined}
                name="jenisRetribusiKode"
                value={formData.jenisRetribusiKode}
                onChange={handleChange}
                disabled={isLoadingJenisRetribusi}
                className={`mt-1 block w-full rounded-lg border ${
                  errors.jenisRetribusiKode ? 'border-red-300' : 'border-gray-300'
                } px-3 py-2 text-sm focus:border-primary-500 focus:outline-none focus:ring-1 focus:ring-primary-500 disabled:bg-gray-100 disabled:cursor-not-allowed`}
              >
                <option value="">
                  {isLoadingJenisRetribusi
                    ? 'Memuat data Jenis Retribusi...'
                    : 'Pilih Jenis Retribusi'}
                </option>
                {jenisRetribusiList?.data && jenisRetribusiList.data.length > 0
                  ? jenisRetribusiList.data
                      .filter(
                        (x) =>
                          x.kode === formData.jenisRetribusiKode ||
                          `${x.kode} ${x.nama}`.toLowerCase().includes(typeFilter.toLowerCase())
                      )
                      .map((jenis) => (
                        <option key={jenis.kode} value={jenis.kode}>
                          {jenis.kode} - {jenis.nama}
                        </option>
                      ))
                  : !isLoadingJenisRetribusi && (
                      <option value="" disabled>
                        Tidak ada data Jenis Retribusi
                      </option>
                    )}
              </select>
              {errors.jenisRetribusiKode && (
                <p id="err-jenisRetribusiKode" className="mt-1 text-sm text-red-700">
                  {errors.jenisRetribusiKode}
                </p>
              )}
              {!isLoadingJenisRetribusi &&
                jenisRetribusiList?.data &&
                jenisRetribusiList.data.length === 0 && (
                  <p className="mt-1 text-sm text-amber-600">
                    Belum ada data Jenis Retribusi. Silakan tambahkan data Jenis Retribusi terlebih
                    dahulu.
                  </p>
                )}
            </div>

            {/* Info */}
            <div className="rounded-lg bg-blue-50 border border-blue-200 p-4">
              <div className="flex items-start gap-3">
                <AlertCircle className="h-5 w-5 text-blue-600 flex-shrink-0 mt-0.5" />
                <div className="flex-1">
                  <h3 className="text-sm font-medium text-blue-800">Informasi</h3>
                  <p className="mt-1 text-sm text-blue-700">
                    Hubungan ini menandakan bahwa OPD yang dipilih melayani jenis retribusi
                    tertentu. Pastikan kombinasi OPD dan Jenis Retribusi belum ada sebelumnya.
                  </p>
                </div>
              </div>
            </div>
          </div>

          {formData.opdKode && formData.jenisRetribusiKode && (
            <p className="work-caption" role="status">
              Pasangan terpilih · {opdList?.data.find((r) => r.kode === formData.opdKode)?.nama} dan{' '}
              {jenisRetribusiList?.data.find((r) => r.kode === formData.jenisRetribusiKode)?.nama}
            </p>
          )}
          {/* Form Actions */}
          <div className="sd-group border-t mt-5 pt-4">
            <Link to="/dashboard/settings?tab=opd-pelayanan" className="sd-btn">
              Batal
            </Link>
            <button type="submit" disabled={isLoading} className="sd-btn primary">
              {isLoading ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Menyimpan...
                </>
              ) : (
                <>
                  <Save className="h-4 w-4" />
                  Simpan
                </>
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}
