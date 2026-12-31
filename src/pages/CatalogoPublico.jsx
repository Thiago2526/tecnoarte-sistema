import { useEffect, useState } from 'react'
import { useParams } from 'react-router-dom'
import { fetchCatalog, fetchCatalogStock } from '../lib/estudio'
import CatalogView from '../components/CatalogView'
import { Empty, Loading } from '../components/ui'

/** Página aberta para clientes (sem login): /#/c/nome-do-catalogo */
export default function CatalogoPublico() {
  const { slug } = useParams()
  const [c, setC] = useState(undefined)
  useEffect(() => { fetchCatalog(slug).then((d) => { setC(d); if (d) document.title = `${d.title} · TecnoArte` }).catch(() => setC(null)) }, [slug])
  // estoque de agora: ao abrir e quando o cliente volta para a página
  const [stock, setStock] = useState({})
  useEffect(() => {
    const load = () => document.visibilityState === 'visible' && fetchCatalogStock(slug).then(setStock).catch(() => {})
    load(); document.addEventListener('visibilitychange', load); return () => document.removeEventListener('visibilitychange', load)
  }, [slug])
  if (c === undefined) return <Loading text="Abrindo o catálogo…" />
  if (!c) return <Empty title="Catálogo não encontrado" text="O link pode ter mudado. Peça o link novo para a TecnoArte." />
  return <CatalogView key={slug} c={{ ...c, items: (c.items || []).map((i) => stock[i.id] == null ? i : { ...i, stock: stock[i.id] }) }} cartKey={slug} />
}
