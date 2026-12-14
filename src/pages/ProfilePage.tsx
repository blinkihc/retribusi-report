import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useEffect, useState } from 'react'
import { Button, Field, Layer, Notice } from '../components/sisretda'
import { Heading } from '../components/sisretda/Workspace'
import { apiClient } from '../lib/api/client'
import { getOPDList } from '../lib/api/opd'
import { useAuth } from '../lib/auth/useAuth'
import { AVATARS, getAvatarById } from '../lib/avatars'
import { businessZone } from '../lib/business-time'

interface UpdateProfileData {
  fullName?: string
  email?: string
  avatar?: string
}

interface ChangePasswordData {
  currentPassword: string
  newPassword: string
  confirmPassword: string
}

export default function ProfilePage() {
  const { user } = useAuth()
  const queryClient = useQueryClient()

  // Form states
  const [isEditingProfile, setIsEditingProfile] = useState(false)
  const [isChangingPassword, setIsChangingPassword] = useState(false)
  const [showAvatarModal, setShowAvatarModal] = useState(false)

  const [saved, setSaved] = useState<typeof user>(null)
  const [profileData, setProfileData] = useState({
    fullName: user?.fullName || '',
    email: user?.email || '',
    avatar: user?.avatar || 'avatar-1',
  })

  const [passwordData, setPasswordData] = useState<ChangePasswordData>({
    currentPassword: '',
    newPassword: '',
    confirmPassword: '',
  })

  // Sync profileData with user data when user changes
  useEffect(() => {
    if (user) {
      setProfileData({
        fullName: user.fullName || '',
        email: user.email || '',
        avatar: user.avatar || 'avatar-1',
      })
    }
  }, [user])

  const [alertDialog, setAlertDialog] = useState({
    open: false,
    title: '',
    description: '',
    type: 'success' as 'success' | 'error',
  })

  // Fetch OPD info if user is operator
  const { data: opdList } = useQuery({
    queryKey: ['opd-list-all'],
    queryFn: () => getOPDList({ limit: 1000 }),
    enabled: user?.role === 'operator' && !!user?.opdId,
  })

  const userOPD = opdList?.data.find((opd) => opd.id === user?.opdId)

  // Update profile mutation
  const updateProfileMutation = useMutation({
    mutationFn: async (data: UpdateProfileData) => {
      const response = await apiClient.put('/api/auth/profile', data)
      return response.data
    },
    onSuccess: (response) => {
      queryClient.invalidateQueries({ queryKey: ['auth-user'] })
      setIsEditingProfile(false)
      setAlertDialog({
        open: true,
        title: 'Berhasil',
        description: 'Profil berhasil diperbarui',
        type: 'success',
      })
      // Update localStorage with response data
      if (response.data) {
        setSaved(response.data)
        localStorage.setItem('auth_user', JSON.stringify(response.data))
        // Dispatch custom event to notify other components
        window.dispatchEvent(new Event('userUpdated'))
      }
    },
    onError: (error: any) => {
      setAlertDialog({
        open: true,
        title: 'Gagal',
        description: error.response?.data?.message || 'Gagal memperbarui profil',
        type: 'error',
      })
    },
  })

  // Change password mutation
  const changePasswordMutation = useMutation({
    mutationFn: async (data: ChangePasswordData) => {
      const response = await apiClient.post('/api/auth/change-password', {
        currentPassword: data.currentPassword,
        newPassword: data.newPassword,
      })
      return response.data
    },
    onSuccess: () => {
      setIsChangingPassword(false)
      setPasswordData({
        currentPassword: '',
        newPassword: '',
        confirmPassword: '',
      })
      setAlertDialog({
        open: true,
        title: 'Berhasil',
        description: 'Kata sandi berhasil diubah',
        type: 'success',
      })
    },
    onError: (error: any) => {
      setAlertDialog({
        open: true,
        title: 'Gagal',
        description: error.response?.data?.message || 'Gagal mengubah kata sandi',
        type: 'error',
      })
    },
  })

  const handleUpdateProfile = () => {
    updateProfileMutation.mutate(profileData)
  }

  const handleChangePassword = () => {
    // Validation
    if (
      !passwordData.currentPassword ||
      !passwordData.newPassword ||
      !passwordData.confirmPassword
    ) {
      setAlertDialog({
        open: true,
        title: 'Validasi gagal',
        description: 'Semua kolom kata sandi harus diisi',
        type: 'error',
      })
      return
    }

    if (passwordData.newPassword.length < 6) {
      setAlertDialog({
        open: true,
        title: 'Validasi gagal',
        description: 'Kata sandi baru minimal 6 karakter',
        type: 'error',
      })
      return
    }

    if (passwordData.newPassword !== passwordData.confirmPassword) {
      setAlertDialog({
        open: true,
        title: 'Validasi gagal',
        description: 'Kata sandi baru dan konfirmasi tidak sama',
        type: 'error',
      })
      return
    }

    changePasswordMutation.mutate(passwordData)
  }

  const account = saved ?? user
  const close = () => setAlertDialog({ ...alertDialog, open: false })
  const cancelProfile = () => {
    setProfileData({
      fullName: account?.fullName || '',
      email: account?.email || '',
      avatar: account?.avatar || 'avatar-1',
    })
    setIsEditingProfile(false)
  }
  const pending = updateProfileMutation.isPending
  return (
    <div className="work-stack">
      <Heading
        title="Profil saya"
        note={
          account?.role === 'admin'
            ? 'Administrator'
            : `Operator · ${userOPD?.nama || `OPD ${account?.opdId ?? 'belum ditetapkan'}`}`
        }
      />
      <div className="work-columns">
        <section className="work-sheet work-stack">
          <div className="sd-row">
            <h2>Informasi akun</h2>
            {!isEditingProfile && (
              <Button onClick={() => setIsEditingProfile(true)}>Edit profil</Button>
            )}
          </div>
          <div className="sd-row">
            <img
              className="rounded-full"
              src={getAvatarById(profileData.avatar).imageUrl}
              width={72}
              height={72}
              alt="Avatar profil"
            />
            <Button tone="quiet" disabled={pending} onClick={() => setShowAvatarModal(true)}>
              Ubah avatar
            </Button>
          </div>
          {isEditingProfile ? (
            <form
              className="work-stack"
              onSubmit={(e) => {
                e.preventDefault()
                handleUpdateProfile()
              }}
            >
              <Field label="Nama lengkap">
                <input
                  value={profileData.fullName}
                  onChange={(e) => setProfileData({ ...profileData, fullName: e.target.value })}
                />
              </Field>
              <Field label="Email">
                <input
                  type="email"
                  value={profileData.email}
                  onChange={(e) => setProfileData({ ...profileData, email: e.target.value })}
                />
              </Field>
              <div className="sd-group">
                <Button disabled={pending} onClick={cancelProfile}>
                  Batal
                </Button>
                <Button disabled={pending} type="submit" tone="primary">
                  Simpan profil
                </Button>
              </div>
            </form>
          ) : (
            <dl className="work-info">
              {[
                ['Nama lengkap', account?.fullName],
                ['Nama pengguna', account?.username],
                ['Email', account?.email],
                [
                  'Terakhir masuk',
                  account?.lastLogin
                    ? new Date(account.lastLogin).toLocaleString('id-ID', {
                        timeZone: businessZone,
                      })
                    : 'Belum pernah',
                ],
              ].map(([label, value]) => (
                <div key={label}>
                  <dt>{label}</dt>
                  <dd>{value || 'Belum diisi'}</dd>
                </div>
              ))}
            </dl>
          )}
        </section>
        <section className="work-sheet work-stack">
          <h2>Keamanan akun</h2>
          {isChangingPassword ? (
            <form
              className="work-stack"
              onSubmit={(e) => {
                e.preventDefault()
                handleChangePassword()
              }}
            >
              {(['currentPassword', 'newPassword', 'confirmPassword'] as const).map((field, i) => (
                <Field
                  key={field}
                  label={['Kata sandi saat ini', 'Kata sandi baru', 'Ulangi kata sandi baru'][i]}
                >
                  <input
                    required
                    minLength={i ? 6 : undefined}
                    type="password"
                    autoComplete={i ? 'new-password' : 'current-password'}
                    value={passwordData[field]}
                    onChange={(e) => setPasswordData({ ...passwordData, [field]: e.target.value })}
                  />
                </Field>
              ))}
              <small>Gunakan minimal 6 karakter untuk kata sandi baru.</small>
              <div className="sd-group">
                <Button
                  disabled={changePasswordMutation.isPending}
                  onClick={() => {
                    setPasswordData({ currentPassword: '', newPassword: '', confirmPassword: '' })
                    setIsChangingPassword(false)
                  }}
                >
                  Batal
                </Button>
                <Button disabled={changePasswordMutation.isPending} type="submit" tone="primary">
                  Simpan kata sandi
                </Button>
              </div>
            </form>
          ) : (
            <div>
              <Button onClick={() => setIsChangingPassword(true)}>Ubah kata sandi</Button>
            </div>
          )}
        </section>
      </div>
      <Layer
        open={showAvatarModal}
        onDismiss={() => setShowAvatarModal(false)}
        title="Pilih avatar"
      >
        <div className="work-avatars">
          {AVATARS.map((a) => (
            <button
              type="button"
              key={a.id}
              aria-pressed={a.id === profileData.avatar}
              onClick={() => {
                setProfileData({ ...profileData, avatar: a.id })
                setShowAvatarModal(false)
                setIsEditingProfile(true)
              }}
            >
              <img src={a.imageUrl} alt={`Avatar ${a.id}`} />
            </button>
          ))}
        </div>
      </Layer>
      <Layer title={alertDialog.title} open={alertDialog.open} onDismiss={close}>
        <Notice error={alertDialog.type === 'error'}>{alertDialog.description}</Notice>
        <Button onClick={close}>Tutup pesan</Button>
      </Layer>
    </div>
  )
}
