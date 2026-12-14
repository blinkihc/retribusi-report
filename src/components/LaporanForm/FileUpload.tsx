import { FileText, Upload, X } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { Button } from '../sisretda'

interface FileUploadProps {
  file: File | null
  onFileChange: (file: File | null) => void
  error?: string
  onError: (message: string) => void
  invalidFile: boolean
  progress?: number
  existing: boolean
}

export default function FileUpload({
  file,
  onFileChange,
  error,
  onError,
  invalidFile,
  progress,
  existing,
}: FileUploadProps) {
  const [preview, setPreview] = useState('')
  const picker = useRef<HTMLInputElement>(null)
  useEffect(() => {
    if (!file?.type.startsWith('image/')) {
      setPreview('')
      return
    }
    const url = URL.createObjectURL(file)
    setPreview(url)
    return () => URL.revokeObjectURL(url)
  }, [file])
  function choose(e: React.ChangeEvent<HTMLInputElement>) {
    const next = e.target.files?.[0]
    if (!next) return
    e.target.value = ''
    if (!['image/jpeg', 'image/jpg', 'image/png', 'application/pdf'].includes(next.type)) {
      onError('Pilih berkas JPG, PNG, atau PDF.')
      return
    }
    if (next.size > 5 * 1024 * 1024) {
      onError('Ukuran berkas melebihi 5 MB.')
      return
    }
    onError('')
    onFileChange(next)
  }
  return (
    <>
      {!file ? (
        <label className="lw-upload">
          <Upload />
          {existing ? 'Ganti bukti' : 'Pilih berkas'}
          <small>JPG, PNG, atau PDF hingga 5 MB</small>
          <input
            ref={picker}
            type="file"
            id="file-upload"
            accept=".jpg,.jpeg,.png,.pdf"
            aria-invalid={!!error}
            onChange={choose}
          />
        </label>
      ) : (
        <div className="lw-file">
          {preview ? <img src={preview} alt="Pratinjau bukti" /> : <FileText />}
          <span>
            {file.name}
            <small>
              {(file.size / 1024).toLocaleString('id-ID', { maximumFractionDigits: 1 })} KB
            </small>
          </span>
          <Button
            tone="quiet"
            aria-label="Lepas berkas"
            onClick={() => {
              onFileChange(null)
              requestAnimationFrame(() => picker.current?.focus())
            }}
          >
            <X />
          </Button>
          {!!progress && progress < 100 && (
            <progress value={progress} max={100} aria-label="Mengunggah bukti" />
          )}
        </div>
      )}
      {error && (
        <p role="alert">
          {error}{' '}
          {invalidFile && (
            <button
              type="button"
              className="sd-btn quiet"
              onClick={() => {
                onError('')
                picker.current?.focus()
              }}
            >
              Tutup
            </button>
          )}
        </p>
      )}
    </>
  )
}
