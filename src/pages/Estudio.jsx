import { lazy, Suspense, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { BookOpen, Box, Coffee, Flame, Images } from 'lucide-react'
import { Loading, Tabs } from '../components/ui'

const Mockup = lazy(() => import('./estudio/Mockup'))
const Fatiador = lazy(() => import('./estudio/Fatiador'))
const Laser = lazy(() => import('./estudio/Laser'))
const Galeria = lazy(() => import('./estudio/Galeria'))
const Catalogos = lazy(() => import('./estudio/Catalogos'))
const TABS = [
  { value: 'mockup', label: 'Mockup', icon: Coffee }, { value: '3d', label: 'Impressão 3D', icon: Box }, { value: 'laser', label: 'Laser', icon: Flame },
  { value: 'galeria', label: 'Galeria', icon: Images }, { value: 'catalogo', label: 'Catálogo', icon: BookOpen },
]

export default function Estudio() {
  const [sp, setSp] = useSearchParams()
  const tab = TABS.some((t) => t.value === sp.get('aba')) ? sp.get('aba') : 'mockup'
  const go = (v) => setSp({ aba: v }, { replace: true })
  const [art, setArt] = useState(null)
  const [seen, setSeen] = useState([tab])
  if (!seen.includes(tab)) setSeen([...seen, tab])
  // Mockup, 3D e Laser ficam abertos ao trocar de aba, para não perder o trabalho
  const keep = (v, el) => seen.includes(v) && <div key={v} hidden={tab !== v}><Suspense fallback={<Loading />}>{el}</Suspense></div>
  return (
    <>
      <div className="page-head"><div><h1>Estúdio</h1><p>Mostre a peça pronta, prepare a produção e monte o catálogo.</p></div></div>
      <Tabs tabs={TABS} value={tab} onChange={go} />
      {keep('mockup', <Mockup onLaser={(a) => { setArt({ ...a, k: Date.now() }); go('laser') }} />)}
      {keep('3d', <Fatiador active={tab === '3d'} />)}
      {keep('laser', <Laser key={art?.k || 0} incoming={art} />)}
      <Suspense fallback={<Loading />}>{tab === 'galeria' && <Galeria />}{tab === 'catalogo' && <Catalogos />}</Suspense>
    </>
  )
}
