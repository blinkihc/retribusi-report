/**
 * Jenis Retribusi Selector - 3 Tier Dropdown
 *
 * Tier 1: Kategori (Umum, Jasa Usaha, Perizinan Tertentu)
 * Tier 2: Pelayanan (filtered by kategori & OPD)
 * Tier 3: Jenis Retribusi (filtered by pelayanan)
 *

 *
 * Last Updated: 2025-11-23
 */

import { useQuery } from '@tanstack/react-query'

import { useEffect, useState } from 'react'
import { getOPDPelayananList } from '../../lib/api/opd-pelayanan'

interface JenisRetribusiSelectorProps {
  opdId: number
  opdKode?: string
  initialCategory?: string
  initialService?: string
  onTierChange?: (category: string, service: string) => void
  selectedJenisId: number
  onJenisChange: (jenisId: number) => void
  errors?: {
    kategori?: string
    pelayanan?: string
    jenisRetribusiId?: string
  }
}

export default function JenisRetribusiSelector({
  opdKode,
  initialCategory = '',
  initialService = '',
  onTierChange,
  selectedJenisId,
  onJenisChange,
  errors,
}: JenisRetribusiSelectorProps) {
  const [selectedKategori, setSelectedKategori] = useState(initialCategory)
  const [selectedPelayanan, setSelectedPelayanan] = useState(initialService)

  // Fetch ALL jenis retribusi assigned to this OPD
  const {
    data: opdJenisRetribusiList,
    isError,
    refetch,
  } = useQuery({
    queryKey: ['opd-jenis-retribusi', opdKode],
    queryFn: () =>
      getOPDPelayananList({
        opdKode,
        limit: 1000,
      }),
    enabled: !!opdKode,
  })

  // Get unique kategori for Tier 1 (only kategori assigned to this OPD)
  const uniqueKategori = Array.from(
    new Set(
      opdJenisRetribusiList?.data.map((item) => item.kategori).filter((k): k is string => !!k) || []
    )
  )

  // Filter by selected kategori for Tier 2
  const filteredByKategori = opdJenisRetribusiList?.data.filter(
    (item) => !selectedKategori || item.kategori === selectedKategori
  )

  // Get unique deskripsi for Tier 2 (Jenis Pelayanan)
  const uniquePelayanan = Array.from(
    new Set(filteredByKategori?.map((item) => item.deskripsi).filter(Boolean) || [])
  )

  // Filter jenis retribusi by selected pelayanan (Tier 3: nama)
  const filteredJenisRetribusi = filteredByKategori?.filter(
    (item) => !selectedPelayanan || item.deskripsi === selectedPelayanan
  )

  // Populate dropdowns when selectedJenisId is provided (edit mode)
  useEffect(() => {
    if (selectedJenisId && opdJenisRetribusiList?.data) {
      // Find the selected jenis retribusi
      const selectedItem = opdJenisRetribusiList.data.find(
        (item) => item.jenisRetribusiId === selectedJenisId
      )

      if (selectedItem) {
        // Populate kategori and pelayanan from the selected item
        setSelectedKategori(selectedItem.kategori || '')
        setSelectedPelayanan(selectedItem.deskripsi || '')
      }
    }
  }, [selectedJenisId, opdJenisRetribusiList])

  const handleKategoriChange = (kategori: string) => {
    setSelectedKategori(kategori)
    setSelectedPelayanan('')
    onTierChange?.(kategori, '')
    onJenisChange(0)
  }

  const handlePelayananChange = (pelayanan: string) => {
    setSelectedPelayanan(pelayanan)
    onTierChange?.(selectedKategori, pelayanan)
    onJenisChange(0)
  }

  const message = errors?.jenisRetribusiId || errors?.kategori || errors?.pelayanan
  return (
    <>
      {isError && (
        <p role="alert">
          Pilihan gagal dimuat.{' '}
          <button type="button" className="sd-btn quiet" onClick={() => refetch()}>
            Coba lagi
          </button>
        </p>
      )}
      <label className="sd-field">
        Kategori retribusi
        <select
          id="kategori"
          value={selectedKategori}
          disabled={!opdKode}
          required
          aria-invalid={!!message && !selectedKategori}
          onChange={(e) => handleKategoriChange(e.target.value)}
        >
          <option value="">{opdKode ? 'Pilih kategori' : 'Pilih OPD dahulu'}</option>
          {uniqueKategori.map((k) => (
            <option key={k} value={k}>
              {k}
            </option>
          ))}
        </select>
      </label>
      <label className="sd-field">
        Jenis pelayanan
        <select
          id="pelayanan"
          value={selectedPelayanan}
          disabled={!selectedKategori}
          required
          aria-invalid={!!message && !!selectedKategori && !selectedPelayanan}
          onChange={(e) => handlePelayananChange(e.target.value)}
        >
          <option value="">{selectedKategori ? 'Pilih pelayanan' : 'Pilih kategori dahulu'}</option>
          {uniquePelayanan.map((item) => (
            <option key={item} value={item}>
              {item}
            </option>
          ))}
        </select>
      </label>
      <label className="sd-field">
        Jenis retribusi
        <select
          id="jenis"
          value={selectedJenisId || 0}
          disabled={!selectedPelayanan}
          required
          aria-invalid={!!message && !!selectedPelayanan}
          onChange={(e) => onJenisChange(Number(e.target.value))}
        >
          <option value={0}>
            {selectedPelayanan ? 'Pilih jenis retribusi' : 'Pilih pelayanan dahulu'}
          </option>
          {filteredJenisRetribusi?.map((item) => (
            <option key={item.id} value={item.jenisRetribusiId || 0}>
              {item.jenisRetribusiNama}
            </option>
          ))}
        </select>
      </label>
      {message && <p role="alert">{message}</p>}
    </>
  )
}
