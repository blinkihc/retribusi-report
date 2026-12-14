import { useSearchParams } from 'react-router-dom'
import GeneralSettings from '../components/GeneralSettings'
import { Heading, Choices } from '../components/sisretda/Workspace'
import JenisRetribusiListPage from './JenisRetribusiListPage'
import OPDListPage from './OPDListPage'
import OPDPelayananListPage from './OPDPelayananListPage'

const tabs = [
  { id: 'opd', label: 'OPD', screen: OPDListPage },
  { id: 'jenis-retribusi', label: 'Jenis', screen: JenisRetribusiListPage },
  { id: 'opd-pelayanan', label: 'Relasi', screen: OPDPelayananListPage },
  { id: 'general', label: 'Umum', screen: GeneralSettings },
]
export default function SettingsPage() {
  const [params, setParams] = useSearchParams()
  const { screen: Screen, id } = tabs.find((t) => t.id === params.get('tab')) ?? tabs[0]
  return (
    <div className="work-stack">
      <Heading title="Pengaturan" />
      <Choices
        label="Bagian pengaturan"
        options={tabs}
        value={id}
        select={(tab) => setParams({ tab })}
      />
      <Screen />
    </div>
  )
}
