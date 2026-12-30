import { Download, Images, Trash2 } from 'lucide-react'
import { listGallery, removeFromGallery } from '../../lib/estudio'
import { download, fileSlug } from '../../lib/arte'
import { useApp, useLoad } from '../../lib/store'
import { Empty, Loading } from '../../components/ui'

export default function Galeria() {
  const { toast, confirm } = useApp()
  const { data, loading, error, reload } = useLoad(listGallery, [])
  if (loading) return <Loading />
  if (error) return <div className="alert bad">{error}</div>
  if (!data.length) return <div className="card"><Empty icon={Images} title="Nenhuma foto ainda" text="No Mockup, clique em “Salvar na galeria”." /></div>
  return <div className="gal big">{data.map((g) => (
    <figure key={g.path} className="card"><img src={g.url} alt={g.name} loading="lazy" />
      <figcaption className="row gap-4"><span className="grow small">{g.name}</span>
        <button className="btn sm icon" aria-label="Baixar" onClick={async () => { try { download(await (await fetch(g.url)).blob(), `${fileSlug(g.name)}.${g.path.split('.').pop()}`) } catch { toast('Não consegui baixar', 'bad') } }}><Download size={14} /></button>
        <button className="btn sm icon danger" aria-label="Apagar" onClick={async () => { if (!await confirm({ message: 'Apagar esta foto? Ela some também dos catálogos e produtos que a usam.', danger: true, ok: 'Apagar' })) return; try { await removeFromGallery(g.path); reload() } catch (e) { toast(e.message, 'bad') } }}><Trash2 size={14} /></button></figcaption>
    </figure>))}</div>
}
